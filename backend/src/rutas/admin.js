// Panel del administrador: registra las entregas de material (pesa y asigna los
// Eco-Puntos), revisa campañas, confirma asistencias, entrega canjes y ajusta puntos.
// Todo requiere sesión de admin.
const express = require("express");
const { consulta, transaccion } = require("../db");
const {
  async_, error400, error404, error409, texto, hoyISO, esFechaISO,
  calcularPuntos, kgTexto, codigoReciclador,
} = require("../utilidades");

const router = express.Router();

// ---------- Resumen ----------

// GET /api/admin/resumen
router.get("/resumen", async_(async (req, res) => {
  const hoy = hoyISO();
  const [[numeros], ultimas] = await Promise.all([
    consulta(`
      SELECT
        (SELECT COUNT(*) FROM entregas WHERE fecha = ?)                      AS entregasHoy,
        (SELECT COALESCE(SUM(kg), 0) FROM entregas WHERE fecha = ?)          AS kgHoy,
        (SELECT COUNT(*) FROM campanias WHERE estado = 'En revisión')        AS propuestasPendientes,
        (SELECT COUNT(*) FROM canjes WHERE estado = 'Por recoger')           AS canjesPorEntregar,
        (SELECT COUNT(*) FROM usuarios WHERE tipo = 'usuario')               AS usuarios,
        (SELECT COALESCE(SUM(kg), 0) FROM entregas)                          AS kgTotal,
        (SELECT COALESCE(SUM(puntos), 0) FROM movimientos WHERE puntos > 0)  AS puntosOtorgados`, [hoy, hoy]),
    consulta(`
      SELECT e.fecha, e.kg, e.puntos, m.nombre AS material, u.nombre AS usuario
      FROM entregas e
      JOIN materiales m ON m.id = e.material_id
      JOIN usuarios u ON u.id = e.usuario_id
      ORDER BY e.creada_en DESC, e.id DESC LIMIT 5`),
  ]);
  res.json({ ...numeros, ultimas });
}));

// ---------- Entregas ----------
// El usuario lleva su material; el administrador lo pesa y registra la entrega aquí.

// GET /api/admin/entregas/opciones: lo que necesita el formulario de registrar entrega.
router.get("/entregas/opciones", async_(async (req, res) => {
  const [usuarios, materiales, puntos, relacion, campanias] = await Promise.all([
    consulta("SELECT id, nombre, correo FROM usuarios WHERE tipo = 'usuario' ORDER BY nombre"),
    consulta("SELECT id, nombre, puntos_kg AS puntos FROM materiales ORDER BY puntos_kg DESC"),
    consulta("SELECT id, nombre FROM puntos_acopio ORDER BY nombre"),
    consulta("SELECT punto_id, material_id FROM acopio_materiales"),
    // Campañas de reciclaje que ya se realizaron o son hoy (ahí también se recibe material).
    consulta(`
      SELECT id, titulo, fecha, puntos_extra AS extra FROM campanias
      WHERE estado = 'Aprobada' AND tipo = 'Reciclaje' AND fecha <= ?
      ORDER BY fecha DESC LIMIT 10`, [hoyISO()]),
  ]);

  res.json({
    hoy: hoyISO(),
    usuarios: usuarios.map((u) => ({ ...u, codigo: codigoReciclador(u.id) })),
    materiales,
    puntos: puntos.map((p) => ({ ...p, materiales: relacion.filter((r) => r.punto_id === p.id).map((r) => r.material_id) })),
    campanias,
  });
}));

// GET /api/admin/entregas?buscar=texto  (últimas 200; buscar filtra por usuario, correo o código)
router.get("/entregas", async_(async (req, res) => {
  const buscar = texto(req.query.buscar);
  const filtro = buscar ? "WHERE u.nombre LIKE ? OR u.correo LIKE ? OR e.usuario_id = ?" : "";
  const idDeCodigo = Number(buscar.replace(/^AV-?/i, "")) || 0;
  const parametros = buscar ? [`%${buscar}%`, `%${buscar}%`, idDeCodigo] : [];

  const filas = await consulta(`
    SELECT e.id, e.fecha, e.kg, e.puntos, m.nombre AS material,
           COALESCE(p.nombre, c.titulo, '—') AS lugar,
           u.id AS usuarioId, u.nombre AS usuario,
           COALESCE(a.nombre, '—') AS registro
    FROM entregas e
    JOIN materiales m ON m.id = e.material_id
    JOIN usuarios u ON u.id = e.usuario_id
    LEFT JOIN puntos_acopio p ON p.id = e.punto_id
    LEFT JOIN campanias c ON c.id = e.campania_id
    LEFT JOIN usuarios a ON a.id = e.registrada_por
    ${filtro}
    ORDER BY e.fecha DESC, e.id DESC
    LIMIT 200`, parametros);

  res.json(filas.map((e) => ({ ...e, codigo: codigoReciclador(e.usuarioId) })));
}));

// POST /api/admin/entregas  { usuario, material, kg, lugar, fecha }
// lugar = id del punto de acopio ("tecnm") o "campania:2" para una campaña de reciclaje.
// Los puntos se calculan aquí y se acreditan en la billetera en la misma operación.
router.post("/entregas", async_(async (req, res) => {
  const usuarioId = Number(req.body.usuario);
  const materialId = texto(req.body.material);
  const kg = Math.round(parseFloat(req.body.kg) * 10) / 10;
  const lugar = texto(req.body.lugar);
  const fecha = texto(req.body.fecha);

  const [usuario] = await consulta("SELECT id, nombre FROM usuarios WHERE id = ? AND tipo = 'usuario'", [usuarioId]);
  if (!usuario) throw error400("Elige a la persona que entregó el material.", "usuario");
  const [material] = await consulta("SELECT id, nombre, puntos_kg FROM materiales WHERE id = ?", [materialId]);
  if (!material) throw error400("Elige el material.", "material");
  if (!(kg >= 0.1)) throw error400("El peso mínimo es 0.1 kg.", "kg");
  if (kg > 500) throw error400("El peso máximo por entrega es 500 kg.", "kg");
  if (!esFechaISO(fecha)) throw error400("Elige la fecha.", "fecha");
  if (fecha > hoyISO()) throw error400("La fecha no puede ser futura.", "fecha");

  let puntoId = null;
  let campania = null;
  if (lugar.startsWith("campania:")) {
    [campania] = await consulta(
      "SELECT id, titulo, tipo, fecha, puntos_extra FROM campanias WHERE id = ? AND estado = 'Aprobada' AND tipo = 'Reciclaje'",
      [Number(lugar.split(":")[1]) || 0]);
    if (!campania) throw error400("Elige dónde se recibió.", "lugar");
    if (fecha !== campania.fecha) throw error400(`La campaña fue el ${campania.fecha}; usa esa fecha.`, "fecha");
  } else {
    const [recibe] = await consulta("SELECT 1 AS si FROM acopio_materiales WHERE punto_id = ? AND material_id = ?", [lugar, materialId]);
    if (!recibe) {
      const [existe] = await consulta("SELECT 1 AS si FROM puntos_acopio WHERE id = ?", [lugar]);
      throw error400(existe ? "Este punto no recibe ese material." : "Elige dónde se recibió.", "lugar");
    }
    puntoId = lugar;
  }

  const puntos = calcularPuntos(material.puntos_kg, kg, campania);
  const concepto = `Entrega · ${material.nombre} ${kgTexto(kg)} kg` + (campania ? ` (${campania.titulo})` : "");

  await transaccion(async (con) => {
    await con.execute(
      `INSERT INTO entregas (usuario_id, material_id, kg, punto_id, campania_id, fecha, puntos, registrada_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [usuarioId, materialId, kg, puntoId, campania ? campania.id : null, fecha, puntos, req.session.usuario.id]);
    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'entrega')",
      [usuarioId, fecha, concepto, puntos]);
  });

  res.status(201).json({ ok: true, puntos, kg, usuario: usuario.nombre });
}));

// ---------- Campañas ----------

// GET /api/admin/campanias
router.get("/campanias", async_(async (req, res) => {
  const campanias = await consulta(`
    SELECT c.id, c.titulo, c.tipo, c.fecha, DATE_FORMAT(c.hora, '%H:%i') AS hora, c.lugar, c.descripcion,
           c.cupo, c.puntos_extra AS extra, c.estado, c.motivo_rechazo AS motivo,
           COALESCE(u.nombre, 'Coordinación Algoritmo Verde') AS organiza,
           (SELECT COUNT(*) FROM inscripciones i WHERE i.campania_id = c.id) AS inscritos
    FROM campanias c LEFT JOIN usuarios u ON u.id = c.propuesta_por
    ORDER BY c.fecha DESC`);

  // Inscritos de campañas pasadas que dan puntos por participar (no las de reciclaje,
  // en esas los puntos llegan con cada entrega).
  const porConfirmar = await consulta(`
    SELECT i.campania_id AS campania, i.usuario_id AS usuarioId, u.nombre, i.asistio
    FROM inscripciones i
    JOIN campanias c ON c.id = i.campania_id
    JOIN usuarios u ON u.id = i.usuario_id
    WHERE c.estado = 'Aprobada' AND c.tipo <> 'Reciclaje' AND c.fecha <= ?
    ORDER BY u.nombre`, [hoyISO()]);

  res.json({
    hoy: hoyISO(),
    campanias: campanias.map((c) => ({
      ...c,
      asistentes: porConfirmar.filter((p) => p.campania === c.id).map((p) => ({ usuarioId: p.usuarioId, nombre: p.nombre, asistio: Boolean(p.asistio) })),
    })),
  });
}));

// POST /api/admin/campanias/:id/aprobar  { hora, cupo, extra }
async function guardarCampaniaAprobada(req, id) {
  const hora = texto(req.body.hora);
  const cupo = req.body.cupo === "" || req.body.cupo === undefined ? null : Number(req.body.cupo);
  const extra = Number(req.body.extra);

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw error400("Escribe la hora (HH:MM).", "hora");
  if (cupo !== null && !(Number.isInteger(cupo) && cupo >= 1 && cupo <= 1000)) throw error400("El cupo debe ser entre 1 y 1000, o dejarse vacío.", "cupo");
  if (!(Number.isInteger(extra) && extra >= 0 && extra <= 500)) throw error400("Los puntos extra deben ser entre 0 y 500.", "extra");

  const r = await consulta(
    "UPDATE campanias SET estado = 'Aprobada', hora = ?, cupo = ?, puntos_extra = ?, motivo_rechazo = NULL WHERE id = ? AND estado = 'En revisión'",
    [hora, cupo, extra, id]);
  if (r.affectedRows === 0) throw error409("Esta propuesta no existe o ya fue revisada.");
}

router.post("/campanias/:id/aprobar", async_(async (req, res) => {
  await guardarCampaniaAprobada(req, Number(req.params.id));
  res.json({ ok: true });
}));

// POST /api/admin/campanias/:id/rechazar  { motivo }
router.post("/campanias/:id/rechazar", async_(async (req, res) => {
  const motivo = texto(req.body.motivo);
  if (motivo.length < 5 || motivo.length > 255) throw error400("Explica el motivo (mínimo 5 caracteres).", "motivo");

  const r = await consulta(
    "UPDATE campanias SET estado = 'Rechazada', motivo_rechazo = ? WHERE id = ? AND estado = 'En revisión'",
    [motivo, Number(req.params.id)]);
  if (r.affectedRows === 0) throw error409("Esta propuesta no existe o ya fue revisada.");
  res.json({ ok: true });
}));

// POST /api/admin/campanias/:id/asistencia  { usuario }  -> da los puntos de participación
router.post("/campanias/:id/asistencia", async_(async (req, res) => {
  const campaniaId = Number(req.params.id);
  const usuarioId = Number(req.body.usuario);

  const puntos = await transaccion(async (con) => {
    const [[c]] = await con.execute(
      "SELECT titulo, tipo, fecha, puntos_extra FROM campanias WHERE id = ? AND estado = 'Aprobada'", [campaniaId]);
    if (!c) throw error404("La campaña no existe.");
    if (c.tipo === "Reciclaje") throw error400("En las campañas de reciclaje los puntos llegan con cada entrega.");
    if (c.fecha > hoyISO()) throw error400("La campaña todavía no se realiza.");

    // Solo cambia si no estaba confirmada: así no se dan puntos dos veces.
    const [r] = await con.execute(
      "UPDATE inscripciones SET asistio = 1 WHERE campania_id = ? AND usuario_id = ? AND asistio = 0", [campaniaId, usuarioId]);
    if (r.affectedRows === 0) throw error409("Esa persona no está inscrita o ya tiene la asistencia confirmada.");

    if (c.puntos_extra > 0) {
      await con.execute(
        "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'campania')",
        [usuarioId, c.fecha, "Campaña · " + c.titulo, c.puntos_extra]);
    }
    return c.puntos_extra;
  });

  res.json({ ok: true, puntos });
}));

// ---------- Canjes ----------

// GET /api/admin/canjes?estado=Por recoger|Entregado
router.get("/canjes", async_(async (req, res) => {
  const estado = texto(req.query.estado) === "Entregado" ? "Entregado" : "Por recoger";
  const filas = await consulta(`
    SELECT k.id, k.fecha, k.puntos, k.estado, DATE(k.entregado_en) AS entregadoEn,
           r.nombre AS recompensa, r.icono, u.nombre AS usuario, u.correo, u.telefono
    FROM canjes k
    JOIN recompensas r ON r.id = k.recompensa_id
    JOIN usuarios u ON u.id = k.usuario_id
    WHERE k.estado = ?
    ORDER BY k.fecha ${estado === "Entregado" ? "DESC" : "ASC"}, k.id`, [estado]);
  res.json(filas);
}));

// POST /api/admin/canjes/:id/entregar
router.post("/canjes/:id/entregar", async_(async (req, res) => {
  const r = await consulta(
    "UPDATE canjes SET estado = 'Entregado', entregado_en = NOW() WHERE id = ? AND estado = 'Por recoger'", [Number(req.params.id)]);
  if (r.affectedRows === 0) throw error409("Este canje no existe o ya fue entregado.");
  res.json({ ok: true });
}));

// ---------- Usuarios y ajustes de puntos ----------

// GET /api/admin/usuarios
router.get("/usuarios", async_(async (req, res) => {
  const filas = await consulta(`
    SELECT u.id, u.nombre, u.correo, u.telefono, u.rol, COALESCE(u.carrera, '') AS carrera, DATE(u.creado_en) AS desde,
           COALESCE((SELECT SUM(puntos) FROM movimientos m WHERE m.usuario_id = u.id), 0) AS saldo,
           COALESCE((SELECT SUM(kg) FROM entregas e WHERE e.usuario_id = u.id), 0) AS kg,
           (SELECT COUNT(*) FROM entregas e WHERE e.usuario_id = u.id) AS entregas
    FROM usuarios u
    WHERE u.tipo = 'usuario'
    ORDER BY u.nombre`);
  res.json(filas.map((u) => ({ ...u, codigo: codigoReciclador(u.id) })));
}));

// POST /api/admin/usuarios/:id/ajuste  { puntos, concepto }  (positivo suma, negativo resta)
router.post("/usuarios/:id/ajuste", async_(async (req, res) => {
  const usuarioId = Number(req.params.id);
  const puntos = Number(req.body.puntos);
  const concepto = texto(req.body.concepto);

  if (!Number.isInteger(puntos) || puntos === 0 || Math.abs(puntos) > 5000) throw error400("Escribe una cantidad entera entre -5000 y 5000 (sin 0).", "puntos");
  if (concepto.length < 5 || concepto.length > 150) throw error400("Explica el motivo del ajuste (mínimo 5 caracteres).", "concepto");

  await transaccion(async (con) => {
    const [[u]] = await con.execute("SELECT id FROM usuarios WHERE id = ? AND tipo = 'usuario' FOR UPDATE", [usuarioId]);
    if (!u) throw error404("El usuario no existe.");

    const [[{ saldo }]] = await con.execute("SELECT COALESCE(SUM(puntos), 0) AS saldo FROM movimientos WHERE usuario_id = ?", [usuarioId]);
    if (saldo + puntos < 0) throw error400(`El saldo no puede quedar negativo (tiene ${saldo}).`, "puntos");

    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'ajuste')",
      [usuarioId, hoyISO(), "Ajuste · " + concepto, puntos]);
  });

  res.json({ ok: true });
}));

module.exports = router;
