// Superusuario (coordinación): resumen general, cuentas, catálogo de recompensas,
// valores de los materiales, puntos de acopio, campañas, moderación del foro y bitácora.
// Todo requiere sesión de superusuario (ver server.js). Cada cambio queda en la bitácora.
//
// Regla general: las cosas que ya tienen historial (cuentas, recompensas, puntos de
// acopio) se DESACTIVAN en lugar de borrarse, para no perder entregas ni canjes.
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const { consulta, transaccion } = require("../db");
const { registrarAccion } = require("../bitacora");
const {
  async_, error400, error404, error409, texto, hoyISO, esFechaISO,
  validarNombre, normalizarTelefono, validarCorreo, codigoReciclador, numeroTexto,
} = require("../utilidades");
const catalogos = require("../catalogos");

const router = express.Router();
const yo = (req) => req.session.usuario.id;
const CARPETA_ILUSTRACIONES = path.join(__dirname, "..", "..", "..", "frontend", "assets", "images", "recompensas");

// ======================================================================
// RESUMEN
// ======================================================================

// GET /api/super/resumen
router.get("/resumen", async_(async (req, res) => {
  const [[numeros], actividad, acciones] = await Promise.all([
    consulta(`
      SELECT
        (SELECT COUNT(*) FROM v_usuarios WHERE rol = 'usuario' AND activo = 1) AS usuarios,
        (SELECT COUNT(*) FROM v_usuarios WHERE rol = 'admin' AND activo = 1)   AS administradores,
        (SELECT COUNT(*) FROM usuarios WHERE activo = 0)                       AS cuentasDeBaja,
        (SELECT COUNT(*) FROM v_entregas WHERE anulada = 0)                    AS entregas,
        (SELECT COALESCE(SUM(kg), 0) FROM v_entregas WHERE anulada = 0)        AS kg,
        (SELECT COUNT(*) FROM anulaciones)                                     AS anuladas,
        (SELECT COALESCE(SUM(puntos), 0) FROM movimientos WHERE puntos > 0)    AS puntosOtorgados,
        (SELECT COUNT(*) FROM campanias WHERE estado = 'En revisión')          AS propuestasPendientes,
        (SELECT COUNT(*) FROM canjes WHERE estado = 'Por recoger')             AS canjesPorEntregar`),
    // Actividad de cada persona que registra entregas (para detectar abusos o errores).
    consulta(`
      SELECT u.id, u.nombre, u.rol, u.activo,
             COUNT(CASE WHEN e.anulada = 0 THEN 1 END)                   AS entregas,
             COALESCE(SUM(CASE WHEN e.anulada = 0 THEN e.kg END), 0)     AS kg,
             COALESCE(SUM(CASE WHEN e.anulada = 0 THEN e.puntos END), 0) AS puntos,
             COUNT(CASE WHEN e.anulada = 1 THEN 1 END)                   AS anuladas,
             MAX(DATE(e.creada_en))                                      AS ultima
      FROM v_usuarios u LEFT JOIN v_entregas e ON e.registrada_por = u.id
      WHERE u.rol IN ('admin', 'super')
      GROUP BY u.id
      ORDER BY entregas DESC, u.nombre`),
    consulta(`
      SELECT b.creado_en AS fecha, b.accion, b.detalle, COALESCE(u.nombre, '—') AS quien
      FROM bitacora b LEFT JOIN usuarios u ON u.id = b.usuario_id
      ORDER BY b.creado_en DESC, b.id DESC LIMIT 8`),
  ]);
  res.json({ ...numeros, actividad, acciones });
}));

// ======================================================================
// CUENTAS
// ======================================================================

// GET /api/super/cuentas
router.get("/cuentas", async_(async (req, res) => {
  const filas = await consulta(`
    SELECT u.id, u.nombre, u.correo, u.telefono, u.rol, u.ocupacion, u.activo, COALESCE(u.carrera, '') AS carrera,
           DATE(u.creado_en) AS desde, s.saldo,
           COALESCE((SELECT SUM(kg) FROM v_entregas e WHERE e.usuario_id = u.id AND e.anulada = 0), 0) AS kg,
           (SELECT COUNT(*) FROM v_entregas e WHERE e.usuario_id = u.id AND e.anulada = 0) AS entregas
    FROM v_usuarios u
    JOIN v_saldos s ON s.usuario_id = u.id
    ORDER BY FIELD(u.rol, 'super', 'admin', 'usuario'), u.nombre`);
  res.json(filas.map((u) => ({ ...u, activo: Boolean(u.activo), codigo: codigoReciclador(u.id), esYo: u.id === yo(req) })));
}));

// Cuenta que se puede modificar desde el navegador: existe, no es superusuario y no es la propia.
// Ajustar puntos solo aplica a usuarios (el administrador no tiene billetera).
async function cuentaModificable(req, id) {
  const [u] = await consulta("SELECT id, nombre, rol, activo FROM v_usuarios WHERE id = ?", [id]);
  if (!u) throw error404("La cuenta no existe.");
  if (u.id === yo(req)) throw error400("No puedes modificar tu propia cuenta desde aquí.");
  if (u.rol === "super") throw error400("Las cuentas de superusuario solo se modifican desde la base de datos.");
  return u;
}

// POST /api/super/cuentas  { nombre, telefono, correo, ocupacion, rol, password }   rol = "usuario" | "admin"
router.post("/cuentas", async_(async (req, res) => {
  const nombre = texto(req.body.nombre);
  let telefono = texto(req.body.telefono);
  const correo = texto(req.body.correo).toLowerCase();
  const ocupacion = texto(req.body.ocupacion);
  const rol = texto(req.body.rol);
  const password = typeof req.body.password === "string" ? req.body.password : "";

  validarNombre(nombre);
  telefono = normalizarTelefono(telefono);
  validarCorreo(correo);
  const ocupacionId = await catalogos.idDe("ocupacion", ocupacion, "ocupacion", "Elige una opción.");
  // Desde el navegador solo se crean usuarios y administradores (nunca superusuarios).
  if (!["usuario", "admin"].includes(rol)) throw error400("Elige el rol de la cuenta.", "rol");
  const rolId = await catalogos.idDe("rol", rol, "rol", "Elige el rol de la cuenta.");
  if (password.length < 6) throw error400("La contraseña debe tener al menos 6 caracteres.", "password");

  const existe = await consulta("SELECT id FROM usuarios WHERE correo = ?", [correo]);
  if (existe.length) throw error409("Ya hay una cuenta con este correo.", "correo");

  const hash = await bcrypt.hash(password, 10);
  const id = await transaccion(async (con) => {
    const [r] = await con.execute(
      "INSERT INTO usuarios (nombre, correo, telefono, password_hash, rol_id, ocupacion_id) VALUES (?, ?, ?, ?, ?, ?)",
      [nombre, correo, telefono, hash, rolId, ocupacionId]);
    // Solo los usuarios tienen billetera; el administrador no recibe bono.
    if (rol === "usuario") {
      await con.execute(
        "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, 'Bono de bienvenida', 100, 'bono')",
        [r.insertId, hoyISO()]);
    }
    await registrarAccion(yo(req), "Cuenta creada",
      `${nombre} (${codigoReciclador(r.insertId)}) como ${rol === "admin" ? "administrador" : "usuario"}`, con);
    return r.insertId;
  });
  res.status(201).json({ ok: true, id, codigo: codigoReciclador(id) });
}));

// PUT /api/super/cuentas/:id/rol  { rol: "usuario" | "admin" }
router.put("/cuentas/:id/rol", async_(async (req, res) => {
  const rol = texto(req.body.rol);
  if (!["usuario", "admin"].includes(rol)) throw error400("Rol no válido.");
  const rolId = await catalogos.idDe("rol", rol, "rol", "Rol no válido.");
  const u = await cuentaModificable(req, Number(req.params.id));
  if (u.rol === rol) throw error409("La cuenta ya tiene ese rol.");

  await consulta("UPDATE usuarios SET rol_id = ? WHERE id = ?", [rolId, u.id]);
  await registrarAccion(yo(req), rol === "admin" ? "Nombrado administrador" : "Quitado de administrador",
    `${u.nombre} (${codigoReciclador(u.id)})`);
  res.json({ ok: true });
}));

// PUT /api/super/cuentas/:id/activo  { activo: true | false }
router.put("/cuentas/:id/activo", async_(async (req, res) => {
  const activo = req.body.activo === true || req.body.activo === "true";
  const u = await cuentaModificable(req, Number(req.params.id));
  if (Boolean(u.activo) === activo) throw error409(activo ? "La cuenta ya está activa." : "La cuenta ya está dada de baja.");

  await consulta("UPDATE usuarios SET activo = ? WHERE id = ?", [activo ? 1 : 0, u.id]);
  await registrarAccion(yo(req), activo ? "Cuenta reactivada" : "Cuenta dada de baja", `${u.nombre} (${codigoReciclador(u.id)})`);
  res.json({ ok: true });
}));

// PUT /api/super/cuentas/:id/password  { password }  (para quien olvidó su contraseña)
router.put("/cuentas/:id/password", async_(async (req, res) => {
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (password.length < 6) throw error400("La contraseña debe tener al menos 6 caracteres.", "password");
  const u = await cuentaModificable(req, Number(req.params.id));

  await consulta("UPDATE usuarios SET password_hash = ? WHERE id = ?", [await bcrypt.hash(password, 10), u.id]);
  await registrarAccion(yo(req), "Contraseña restablecida", `${u.nombre} (${codigoReciclador(u.id)})`);
  res.json({ ok: true });
}));

// POST /api/super/cuentas/:id/ajuste  { puntos, concepto }  (positivo suma, negativo resta)
router.post("/cuentas/:id/ajuste", async_(async (req, res) => {
  const puntos = Number(req.body.puntos);
  const concepto = texto(req.body.concepto);
  if (!Number.isInteger(puntos) || puntos === 0 || Math.abs(puntos) > 5000) throw error400("Escribe una cantidad entera entre -5000 y 5000 (sin 0).", "puntos");
  if (concepto.length < 5 || concepto.length > 150) throw error400("Explica el motivo del ajuste (mínimo 5 caracteres).", "concepto");
  const u = await cuentaModificable(req, Number(req.params.id));
  if (u.rol !== "usuario") throw error400("Solo los usuarios tienen Eco-Puntos.");

  await transaccion(async (con) => {
    await con.execute("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [u.id]);
    const [[{ saldo }]] = await con.execute("SELECT COALESCE(SUM(puntos), 0) AS saldo FROM movimientos WHERE usuario_id = ?", [u.id]);
    if (saldo + puntos < 0) throw error400(`El saldo no puede quedar negativo (tiene ${saldo}).`, "puntos");

    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'ajuste')",
      [u.id, hoyISO(), "Ajuste · " + concepto, puntos]);
    await registrarAccion(yo(req), "Ajuste de puntos",
      `${u.nombre} (${codigoReciclador(u.id)}) · ${puntos > 0 ? "+" : ""}${numeroTexto(puntos)} pts · ${concepto}`, con);
  });
  res.json({ ok: true });
}));

// ======================================================================
// CATÁLOGO: recompensas y valores de los materiales
// ======================================================================

function ilustracionesDisponibles() {
  try {
    return fs.readdirSync(CARPETA_ILUSTRACIONES).filter((f) => /\.(svg|png|jpe?g|webp)$/i.test(f)).sort();
  } catch (e) {
    return [];
  }
}

// ---------- Subir imágenes de producto ----------
// Solo PNG, JPG o WebP de hasta 2 MB. (SVG no: puede llevar código dentro.)
// Se guardan junto a las ilustraciones, así aparecen en la lista del catálogo.
const TIPOS_IMAGEN = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };

// "Coca Cola 600ml.PNG" -> "coca-cola-600ml"
const nombreSeguro = (texto_) => texto_.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "producto";

const subida = multer({
  storage: multer.diskStorage({
    destination: CARPETA_ILUSTRACIONES,
    // Nombre propio + 6 caracteres al azar para no sobrescribir otra imagen.
    filename: (req, archivo, cb) => cb(null,
      nombreSeguro(path.parse(archivo.originalname).name) + "-" + crypto.randomBytes(3).toString("hex") + TIPOS_IMAGEN[archivo.mimetype]),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, archivo, cb) => {
    if (TIPOS_IMAGEN[archivo.mimetype]) cb(null, true);
    else cb(error400("La imagen debe ser PNG, JPG o WebP.", "imagen"));
  },
});

// El navegador dice qué tipo de archivo es, pero se puede falsear: se revisan los
// primeros bytes para confirmar que de verdad es una imagen PNG, JPG o WebP.
function esImagenReal(ruta) {
  const b = Buffer.alloc(12);
  const fd = fs.openSync(ruta, "r");
  fs.readSync(fd, b, 0, 12, 0);
  fs.closeSync(fd);
  const png = b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG";
  const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
  return png || jpg || webp;
}

// POST /api/super/imagenes  (multipart/form-data, campo "imagen") -> { archivo }
router.post("/imagenes", (req, res, next) => {
  subida.single("imagen")(req, res, (err) => {
    if (err && err.code === "LIMIT_FILE_SIZE") return next(error400("La imagen no puede pasar de 2 MB.", "imagen"));
    if (err) return next(err);
    if (!req.file) return next(error400("Elige una imagen.", "imagen"));
    if (!esImagenReal(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return next(error400("El archivo no es una imagen válida.", "imagen"));
    }
    registrarAccion(yo(req), "Imagen subida", req.file.filename)
      .then(() => res.status(201).json({ ok: true, archivo: req.file.filename }))
      .catch(next);
  });
});

// GET /api/super/catalogo
router.get("/catalogo", async_(async (req, res) => {
  const [categorias, recompensas, materiales] = await Promise.all([
    consulta("SELECT id, nombre, icono FROM categorias ORDER BY orden"),
    consulta(`
      SELECT r.id, r.categoria_id AS categoria, r.nombre, r.descripcion, r.puntos, r.icono, r.imagen, r.activa,
             (SELECT COUNT(*) FROM canjes k WHERE k.recompensa_id = r.id) AS canjes
      FROM recompensas r ORDER BY r.activa DESC, r.categoria_id, r.puntos`),
    consulta("SELECT id, nombre, puntos_kg AS puntos, icono FROM materiales ORDER BY puntos_kg DESC"),
  ]);
  res.json({
    categorias,
    recompensas: recompensas.map((r) => ({ ...r, activa: Boolean(r.activa) })),
    materiales,
    imagenes: ilustracionesDisponibles(),
  });
}));

async function datosRecompensa(req) {
  const nombre = texto(req.body.nombre);
  const descripcion = texto(req.body.descripcion);
  const puntos = Number(req.body.puntos);
  const imagen = texto(req.body.imagen);
  const [categoria] = await consulta("SELECT id, icono FROM categorias WHERE id = ?", [Number(req.body.categoria)]);

  if (nombre.length < 3 || nombre.length > 80) throw error400("El nombre debe tener entre 3 y 80 caracteres.", "nombre");
  if (!categoria) throw error400("Elige la categoría.", "categoria");
  if (descripcion.length < 5 || descripcion.length > 200) throw error400("La descripción debe tener entre 5 y 200 caracteres.", "descripcion");
  if (!Number.isInteger(puntos) || puntos < 1 || puntos > 10000) throw error400("Los puntos deben ser un entero entre 1 y 10,000.", "puntos");
  if (imagen && !ilustracionesDisponibles().includes(imagen)) throw error400("Elige una ilustración de la lista.", "imagen");

  // El ícono se usa en listas pequeñas (canjes); se toma el de la categoría.
  return { nombre, descripcion, puntos, imagen: imagen || null, categoria: categoria.id, icono: categoria.icono };
}

// POST /api/super/recompensas
router.post("/recompensas", async_(async (req, res) => {
  const d = await datosRecompensa(req);
  const r = await consulta(
    "INSERT INTO recompensas (categoria_id, nombre, descripcion, puntos, icono, imagen) VALUES (?, ?, ?, ?, ?, ?)",
    [d.categoria, d.nombre, d.descripcion, d.puntos, d.icono, d.imagen]);
  await registrarAccion(yo(req), "Recompensa creada", `${d.nombre} · ${numeroTexto(d.puntos)} pts`);
  res.status(201).json({ ok: true, id: r.insertId });
}));

// PUT /api/super/recompensas/:id
router.put("/recompensas/:id", async_(async (req, res) => {
  const d = await datosRecompensa(req);
  const [antes] = await consulta("SELECT nombre, puntos FROM recompensas WHERE id = ?", [Number(req.params.id)]);
  if (!antes) throw error404("La recompensa no existe.");

  await consulta(
    "UPDATE recompensas SET categoria_id = ?, nombre = ?, descripcion = ?, puntos = ?, icono = ?, imagen = ? WHERE id = ?",
    [d.categoria, d.nombre, d.descripcion, d.puntos, d.icono, d.imagen, Number(req.params.id)]);
  await registrarAccion(yo(req), "Recompensa editada",
    `${d.nombre}` + (antes.puntos !== d.puntos ? ` · ${numeroTexto(antes.puntos)} → ${numeroTexto(d.puntos)} pts` : ""));
  res.json({ ok: true });
}));

// PUT /api/super/recompensas/:id/activa  { activa }
// Desactivar la quita del catálogo sin borrar los canjes que ya se hicieron.
router.put("/recompensas/:id/activa", async_(async (req, res) => {
  const activa = req.body.activa === true || req.body.activa === "true";
  const [r] = await consulta("SELECT nombre FROM recompensas WHERE id = ?", [Number(req.params.id)]);
  if (!r) throw error404("La recompensa no existe.");

  await consulta("UPDATE recompensas SET activa = ? WHERE id = ?", [activa ? 1 : 0, Number(req.params.id)]);
  await registrarAccion(yo(req), activa ? "Recompensa activada" : "Recompensa desactivada", r.nombre);
  res.json({ ok: true });
}));

// PUT /api/super/materiales/:id  { nombre, puntos }
// Cambiar los puntos por kilo solo afecta a las entregas que se registren de aquí en adelante.
router.put("/materiales/:id", async_(async (req, res) => {
  const nombre = texto(req.body.nombre);
  const puntos = Number(req.body.puntos);
  if (nombre.length < 3 || nombre.length > 60) throw error400("El nombre debe tener entre 3 y 60 caracteres.", "nombre");
  if (!Number.isInteger(puntos) || puntos < 1 || puntos > 500) throw error400("Los puntos por kilo deben ser un entero entre 1 y 500.", "puntos");

  const [m] = await consulta("SELECT nombre, puntos_kg FROM materiales WHERE id = ?", [texto(req.params.id)]);
  if (!m) throw error404("El material no existe.");

  await consulta("UPDATE materiales SET nombre = ?, puntos_kg = ? WHERE id = ?", [nombre, puntos, texto(req.params.id)]);
  await registrarAccion(yo(req), "Material editado", `${nombre} · ${m.puntos_kg} → ${puntos} pts/kg`);
  res.json({ ok: true });
}));

// ======================================================================
// PUNTOS DE ACOPIO
// ======================================================================

// GET /api/super/acopio
router.get("/acopio", async_(async (req, res) => {
  const [puntos, relacion, materiales] = await Promise.all([
    consulta(`
      SELECT p.id, p.nombre, p.direccion, p.horario, p.lat, p.lon, p.activo,
             (SELECT COUNT(*) FROM v_entregas e WHERE e.punto_id = p.id AND e.anulada = 0) AS entregas
      FROM puntos_acopio p ORDER BY p.activo DESC, p.nombre`),
    consulta("SELECT punto_id, material_id FROM acopio_materiales"),
    consulta("SELECT id, nombre FROM materiales ORDER BY puntos_kg DESC"),
  ]);
  res.json({
    materiales,
    puntos: puntos.map((p) => ({
      ...p, activo: Boolean(p.activo),
      materiales: relacion.filter((r) => r.punto_id === p.id).map((r) => r.material_id),
    })),
  });
}));

async function datosPunto(req) {
  const nombre = texto(req.body.nombre);
  const direccion = texto(req.body.direccion);
  const horario = texto(req.body.horario);
  const lat = Number(req.body.lat);
  const lon = Number(req.body.lon);
  const lista = Array.isArray(req.body.materiales) ? req.body.materiales.map(String) : [];

  if (nombre.length < 3 || nombre.length > 100) throw error400("El nombre debe tener entre 3 y 100 caracteres.", "nombre");
  if (direccion.length < 5 || direccion.length > 150) throw error400("Escribe la dirección.", "direccion");
  if (horario.length < 3 || horario.length > 80) throw error400("Escribe el horario.", "horario");
  // Rango amplio alrededor de Quintana Roo, para atrapar coordenadas escritas al revés.
  if (!(lat >= 17 && lat <= 22.5)) throw error400("La latitud debe estar entre 17 y 22.5 (Quintana Roo).", "lat");
  if (!(lon >= -90 && lon <= -86)) throw error400("La longitud debe estar entre -90 y -86 (Quintana Roo).", "lon");

  const validos = (await consulta("SELECT id FROM materiales")).map((m) => m.id);
  const materiales = [...new Set(lista)].filter((m) => validos.includes(m));
  if (!materiales.length) throw error400("Elige al menos un material que reciba.", "materiales");
  return { nombre, direccion, horario, lat, lon, materiales };
}

// "Plaza Las Américas" -> "plaza-las-americas" (id del punto de acopio)
function aIdentificador(texto_) {
  return texto_.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 16) || "punto";
}

async function guardarMateriales(con, puntoId, materiales) {
  await con.execute("DELETE FROM acopio_materiales WHERE punto_id = ?", [puntoId]);
  for (const m of materiales) {
    await con.execute("INSERT INTO acopio_materiales (punto_id, material_id) VALUES (?, ?)", [puntoId, m]);
  }
}

// POST /api/super/acopio
router.post("/acopio", async_(async (req, res) => {
  const d = await datosPunto(req);
  let id = aIdentificador(d.nombre);
  for (let n = 2; (await consulta("SELECT 1 AS si FROM puntos_acopio WHERE id = ?", [id])).length; n++) {
    id = aIdentificador(d.nombre).slice(0, 13) + "-" + n;
  }

  await transaccion(async (con) => {
    await con.execute(
      "INSERT INTO puntos_acopio (id, nombre, direccion, horario, lat, lon) VALUES (?, ?, ?, ?, ?, ?)",
      [id, d.nombre, d.direccion, d.horario, d.lat, d.lon]);
    await guardarMateriales(con, id, d.materiales);
    await registrarAccion(yo(req), "Punto de acopio creado", d.nombre, con);
  });
  res.status(201).json({ ok: true, id });
}));

// PUT /api/super/acopio/:id
router.put("/acopio/:id", async_(async (req, res) => {
  const d = await datosPunto(req);
  const id = texto(req.params.id);
  const [p] = await consulta("SELECT id FROM puntos_acopio WHERE id = ?", [id]);
  if (!p) throw error404("El punto de acopio no existe.");

  await transaccion(async (con) => {
    await con.execute(
      "UPDATE puntos_acopio SET nombre = ?, direccion = ?, horario = ?, lat = ?, lon = ? WHERE id = ?",
      [d.nombre, d.direccion, d.horario, d.lat, d.lon, id]);
    await guardarMateriales(con, id, d.materiales);
    await registrarAccion(yo(req), "Punto de acopio editado", d.nombre, con);
  });
  res.json({ ok: true });
}));

// PUT /api/super/acopio/:id/activo  { activo }
router.put("/acopio/:id/activo", async_(async (req, res) => {
  const activo = req.body.activo === true || req.body.activo === "true";
  const [p] = await consulta("SELECT nombre FROM puntos_acopio WHERE id = ?", [texto(req.params.id)]);
  if (!p) throw error404("El punto de acopio no existe.");

  await consulta("UPDATE puntos_acopio SET activo = ? WHERE id = ?", [activo ? 1 : 0, texto(req.params.id)]);
  await registrarAccion(yo(req), activo ? "Punto de acopio activado" : "Punto de acopio desactivado", p.nombre);
  res.json({ ok: true });
}));

// ======================================================================
// CAMPAÑAS
// ======================================================================

// GET /api/super/campanias
router.get("/campanias", async_(async (req, res) => {
  const filas = await consulta(`
    SELECT c.id, c.titulo, t.nombre AS tipo, c.fecha, DATE_FORMAT(c.hora, '%H:%i') AS hora, c.lugar, c.descripcion,
           c.cupo, c.puntos_extra AS extra, c.estado, c.motivo_rechazo AS motivo,
           COALESCE(u.nombre, 'Coordinación Algoritmo Verde') AS organiza,
           (SELECT COUNT(*) FROM inscripciones i WHERE i.campania_id = c.id) AS inscritos,
           (SELECT COUNT(*) FROM entregas e WHERE e.campania_id = c.id) AS entregas
    FROM campanias c
    JOIN tipos_campania t ON t.id = c.tipo_id
    LEFT JOIN usuarios u ON u.id = c.propuesta_por
    ORDER BY c.fecha DESC`);
  res.json({ hoy: hoyISO(), campanias: filas });
}));

async function datosCampania(req, { nueva }) {
  const titulo = texto(req.body.titulo);
  const tipo = texto(req.body.tipo);
  const fecha = texto(req.body.fecha);
  const hora = texto(req.body.hora);
  const lugar = texto(req.body.lugar);
  const descripcion = texto(req.body.descripcion);
  const cupo = req.body.cupo === "" || req.body.cupo === undefined || req.body.cupo === null ? null : Number(req.body.cupo);
  const extra = Number(req.body.extra);

  if (titulo.length < 5 || titulo.length > 120) throw error400("El nombre debe tener entre 5 y 120 caracteres.", "titulo");
  if (!esFechaISO(fecha)) throw error400("Elige la fecha.", "fecha");
  if (nueva && fecha < hoyISO()) throw error400("La fecha no puede ser pasada.", "fecha");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw error400("Escribe la hora.", "hora");
  if (lugar.length < 3 || lugar.length > 150) throw error400("Escribe dónde será.", "lugar");
  if (descripcion.length < 20 || descripcion.length > 600) throw error400("La descripción debe tener entre 20 y 600 caracteres.", "descripcion");
  if (cupo !== null && !(Number.isInteger(cupo) && cupo >= 1 && cupo <= 1000)) throw error400("El cupo debe ser entre 1 y 1000, o dejarse vacío.", "cupo");
  if (!(Number.isInteger(extra) && extra >= 0 && extra <= 500)) throw error400("Los puntos deben ser un entero entre 0 y 500.", "extra");
  const tipoId = await catalogos.idDe("tipoCampania", tipo, "tipo", "Elige el tipo de campaña.");
  return { titulo, tipoId, fecha, hora, lugar, descripcion, cupo, extra };
}

// POST /api/super/campanias  (la coordinación publica directamente, sin revisión)
router.post("/campanias", async_(async (req, res) => {
  const d = await datosCampania(req, { nueva: true });
  const r = await consulta(
    `INSERT INTO campanias (titulo, tipo_id, fecha, hora, lugar, descripcion, cupo, puntos_extra, estado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Aprobada')`,
    [d.titulo, d.tipoId, d.fecha, d.hora, d.lugar, d.descripcion, d.cupo, d.extra]);
  await registrarAccion(yo(req), "Campaña publicada", `${d.titulo} · ${d.fecha}`);
  res.status(201).json({ ok: true, id: r.insertId });
}));

// PUT /api/super/campanias/:id
router.put("/campanias/:id", async_(async (req, res) => {
  const d = await datosCampania(req, { nueva: false });
  const id = Number(req.params.id);
  const [c] = await consulta("SELECT (SELECT COUNT(*) FROM inscripciones WHERE campania_id = ?) AS inscritos FROM campanias WHERE id = ?", [id, id]);
  if (!c) throw error404("La campaña no existe.");
  if (d.cupo !== null && d.cupo < c.inscritos) throw error400(`Ya hay ${c.inscritos} inscritos; el cupo no puede ser menor.`, "cupo");

  await consulta(
    "UPDATE campanias SET titulo = ?, tipo_id = ?, fecha = ?, hora = ?, lugar = ?, descripcion = ?, cupo = ?, puntos_extra = ? WHERE id = ?",
    [d.titulo, d.tipoId, d.fecha, d.hora, d.lugar, d.descripcion, d.cupo, d.extra, id]);
  await registrarAccion(yo(req), "Campaña editada", `${d.titulo} · ${d.fecha}`);
  res.json({ ok: true });
}));

// DELETE /api/super/campanias/:id
// Se borran sus inscripciones (ON DELETE CASCADE). Los puntos que ya dio se quedan en las
// billeteras. Si ya se recibieron entregas en ella, no se puede borrar: son historial
// (la llave foránea entregas.campania_id es ON DELETE RESTRICT).
router.delete("/campanias/:id", async_(async (req, res) => {
  const [c] = await consulta(
    "SELECT titulo, fecha, (SELECT COUNT(*) FROM entregas WHERE campania_id = c.id) AS entregas FROM campanias c WHERE id = ?",
    [Number(req.params.id)]);
  if (!c) throw error404("La campaña no existe.");
  if (c.entregas > 0) throw error409(`No se puede eliminar: ya tiene ${c.entregas} entrega(s) de reciclaje registradas. Puedes editarla.`);

  await consulta("DELETE FROM campanias WHERE id = ?", [Number(req.params.id)]);
  await registrarAccion(yo(req), "Campaña eliminada", `${c.titulo} · ${c.fecha}`);
  res.json({ ok: true });
}));

// POST /api/super/campanias/:id/aprobar  { hora, cupo, extra }
router.post("/campanias/:id/aprobar", async_(async (req, res) => {
  const hora = texto(req.body.hora);
  const cupo = req.body.cupo === "" || req.body.cupo === undefined ? null : Number(req.body.cupo);
  const extra = Number(req.body.extra);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw error400("Escribe la hora (HH:MM).", "hora");
  if (cupo !== null && !(Number.isInteger(cupo) && cupo >= 1 && cupo <= 1000)) throw error400("El cupo debe ser entre 1 y 1000, o dejarse vacío.", "cupo");
  if (!(Number.isInteger(extra) && extra >= 0 && extra <= 500)) throw error400("Los puntos extra deben ser entre 0 y 500.", "extra");

  const id = Number(req.params.id);
  const [c] = await consulta("SELECT titulo FROM campanias WHERE id = ? AND estado = 'En revisión'", [id]);
  if (!c) throw error409("Esta propuesta no existe o ya fue revisada.");
  await consulta(
    "UPDATE campanias SET estado = 'Aprobada', hora = ?, cupo = ?, puntos_extra = ?, motivo_rechazo = NULL WHERE id = ?",
    [hora, cupo, extra, id]);
  await registrarAccion(yo(req), "Propuesta aprobada", c.titulo);
  res.json({ ok: true });
}));

// POST /api/super/campanias/:id/rechazar  { motivo }
router.post("/campanias/:id/rechazar", async_(async (req, res) => {
  const motivo = texto(req.body.motivo);
  if (motivo.length < 5 || motivo.length > 255) throw error400("Explica el motivo (mínimo 5 caracteres).", "motivo");

  const id = Number(req.params.id);
  const [c] = await consulta("SELECT titulo FROM campanias WHERE id = ? AND estado = 'En revisión'", [id]);
  if (!c) throw error409("Esta propuesta no existe o ya fue revisada.");
  await consulta("UPDATE campanias SET estado = 'Rechazada', motivo_rechazo = ? WHERE id = ?", [motivo, id]);
  await registrarAccion(yo(req), "Propuesta rechazada", `${c.titulo} · ${motivo}`);
  res.json({ ok: true });
}));

// ======================================================================
// FORO (moderación)
// ======================================================================

// GET /api/super/foro
router.get("/foro", async_(async (req, res) => {
  const [ideas, comentarios] = await Promise.all([
    consulta(`
      SELECT i.id, i.titulo, ci.nombre AS categoria, i.descripcion, DATE(i.creada_en) AS fecha, u.nombre AS autor,
             (SELECT COUNT(*) FROM votos v WHERE v.idea_id = i.id) AS votos
      FROM ideas i
      JOIN usuarios u         ON u.id = i.usuario_id
      JOIN categorias_idea ci ON ci.id = i.categoria_id
      ORDER BY i.creada_en DESC`),
    consulta(`
      SELECT c.id, c.idea_id AS idea, c.texto, DATE(c.creado_en) AS fecha, u.nombre AS autor
      FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id
      ORDER BY c.creado_en, c.id`),
  ]);
  res.json(ideas.map((i) => ({ ...i, comentarios: comentarios.filter((c) => c.idea === i.id) })));
}));

// DELETE /api/super/ideas/:id  (se borran también sus votos y comentarios)
router.delete("/ideas/:id", async_(async (req, res) => {
  const [i] = await consulta("SELECT i.titulo, u.nombre FROM ideas i JOIN usuarios u ON u.id = i.usuario_id WHERE i.id = ?", [Number(req.params.id)]);
  if (!i) throw error404("La idea no existe.");
  await consulta("DELETE FROM ideas WHERE id = ?", [Number(req.params.id)]);
  await registrarAccion(yo(req), "Idea eliminada", `“${i.titulo}” de ${i.nombre}`);
  res.json({ ok: true });
}));

// DELETE /api/super/comentarios/:id
router.delete("/comentarios/:id", async_(async (req, res) => {
  const [c] = await consulta("SELECT c.texto, u.nombre FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id WHERE c.id = ?", [Number(req.params.id)]);
  if (!c) throw error404("El comentario no existe.");
  await consulta("DELETE FROM comentarios WHERE id = ?", [Number(req.params.id)]);
  await registrarAccion(yo(req), "Comentario eliminado", `De ${c.nombre}: “${c.texto.slice(0, 120)}”`);
  res.json({ ok: true });
}));

// ======================================================================
// BITÁCORA
// ======================================================================

// GET /api/super/bitacora?buscar=texto  (últimas 300 acciones)
router.get("/bitacora", async_(async (req, res) => {
  const buscar = texto(req.query.buscar);
  const filtro = buscar ? "WHERE b.accion LIKE ? OR b.detalle LIKE ? OR u.nombre LIKE ?" : "";
  const parametros = buscar ? [`%${buscar}%`, `%${buscar}%`, `%${buscar}%`] : [];
  const filas = await consulta(`
    SELECT b.id, DATE_FORMAT(b.creado_en, '%Y-%m-%d') AS fecha, DATE_FORMAT(b.creado_en, '%H:%i') AS hora,
           b.accion, b.detalle, COALESCE(u.nombre, '—') AS quien, u.rol
    FROM bitacora b LEFT JOIN v_usuarios u ON u.id = b.usuario_id
    ${filtro}
    ORDER BY b.creado_en DESC, b.id DESC
    LIMIT 300`, parametros);
  res.json(filas);
}));

module.exports = router;
