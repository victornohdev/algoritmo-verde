// Panel de acopio (administrador = alumno encargado; el superusuario también entra aquí).
// El administrador es solo administrador: no tiene billetera ni recicla con su cuenta.
// registra entregas de material, anula sus errores de captura, confirma asistencias
// y entrega canjes. Lo demás (cuentas, catálogo, campañas, ajustes) está en rutas/super.js.
const express = require("express");
const { consulta, transaccion } = require("../db");
const { registrarAccion } = require("../bitacora");
const {
  async_, error400, error404, error409, texto, hoyISO, esFechaISO,
  calcularPuntos, kgTexto, codigoReciclador, numeroTexto,
} = require("../utilidades");

const router = express.Router();

const esSuper = (req) => req.session.usuario.rol === "super";

// ---------- Resumen ----------

// GET /api/admin/resumen
router.get("/resumen", async_(async (req, res) => {
  const hoy = hoyISO();
  const yo = req.session.usuario.id;
  const [[numeros], ultimas] = await Promise.all([
    consulta(`
      SELECT
        (SELECT COUNT(*) FROM v_entregas WHERE fecha = ? AND anulada = 0)                       AS entregasHoy,
        (SELECT COALESCE(SUM(kg), 0) FROM v_entregas WHERE fecha = ? AND anulada = 0)           AS kgHoy,
        (SELECT COUNT(*) FROM v_entregas WHERE registrada_por = ? AND DATE(creada_en) = ? AND anulada = 0) AS misEntregasHoy,
        (SELECT COUNT(*) FROM canjes WHERE estado = 'Por recoger')                            AS canjesPorEntregar,
        (SELECT COUNT(*) FROM inscripciones i
          JOIN campanias c      ON c.id = i.campania_id
          JOIN tipos_campania t ON t.id = c.tipo_id
          WHERE i.asistio = 0 AND c.estado = 'Aprobada' AND t.nombre <> 'Reciclaje' AND c.fecha <= ?) AS asistenciasPorConfirmar`,
      [hoy, hoy, yo, hoy, hoy]),
    consulta(`
      SELECT e.fecha, e.kg, e.puntos, e.anulada, m.nombre AS material, u.nombre AS usuario
      FROM v_entregas e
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
    // Solo usuarios activos (los administradores no reciclan con su cuenta).
    consulta("SELECT id, nombre, correo FROM v_usuarios WHERE rol = 'usuario' AND activo = 1 ORDER BY nombre"),
    consulta("SELECT id, nombre, puntos_kg AS puntos FROM materiales ORDER BY puntos_kg DESC"),
    consulta("SELECT id, nombre FROM puntos_acopio WHERE activo = 1 ORDER BY nombre"),
    consulta("SELECT punto_id, material_id FROM acopio_materiales"),
    // Campañas de reciclaje que ya se realizaron o son hoy (ahí también se recibe material).
    consulta(`
      SELECT c.id, c.titulo, c.fecha, c.puntos_extra AS extra
      FROM campanias c JOIN tipos_campania t ON t.id = c.tipo_id
      WHERE c.estado = 'Aprobada' AND t.nombre = 'Reciclaje' AND c.fecha <= ?
      ORDER BY c.fecha DESC LIMIT 10`, [hoyISO()]),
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
    SELECT e.id, e.fecha, e.kg, e.puntos, e.anulada, e.motivo_anulacion AS motivo,
           e.registrada_por AS registradaPor, DATE(e.creada_en) AS registradaEl,
           m.nombre AS material, COALESCE(p.nombre, c.titulo, '—') AS lugar,
           u.id AS usuarioId, u.nombre AS usuario,
           COALESCE(a.nombre, '—') AS registro
    FROM v_entregas e
    JOIN materiales m ON m.id = e.material_id
    JOIN usuarios u ON u.id = e.usuario_id
    LEFT JOIN puntos_acopio p ON p.id = e.punto_id
    LEFT JOIN campanias c ON c.id = e.campania_id
    LEFT JOIN usuarios a ON a.id = e.registrada_por
    ${filtro}
    ORDER BY e.fecha DESC, e.id DESC
    LIMIT 200`, parametros);

  const hoy = hoyISO();
  const yo = req.session.usuario.id;
  res.json(filas.map((e) => ({
    ...e,
    anulada: Boolean(e.anulada),
    codigo: codigoReciclador(e.usuarioId),
    // El admin solo anula lo que él registró ese mismo día; el superusuario, cualquiera.
    puedeAnular: !e.anulada && (esSuper(req) || (e.registradaPor === yo && e.registradaEl === hoy)),
  })));
}));

// POST /api/admin/entregas  { usuario, material, kg, lugar, fecha }
// lugar = id del punto de acopio ("tecnm") o "campania:2" para una campaña de reciclaje.
// Los puntos se calculan aquí y se acreditan en la billetera en la misma operación.
router.post("/entregas", async_(async (req, res) => {
  const yo = req.session.usuario.id;
  const usuarioId = Number(req.body.usuario);
  const materialId = texto(req.body.material);
  const kg = Math.round(parseFloat(req.body.kg) * 10) / 10;
  const lugar = texto(req.body.lugar);
  const fecha = texto(req.body.fecha);

  const [usuario] = await consulta(
    "SELECT id, nombre FROM v_usuarios WHERE id = ? AND rol = 'usuario' AND activo = 1", [usuarioId]);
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
      `SELECT c.id, c.titulo, t.nombre AS tipo, c.fecha, c.puntos_extra
       FROM campanias c JOIN tipos_campania t ON t.id = c.tipo_id
       WHERE c.id = ? AND c.estado = 'Aprobada' AND t.nombre = 'Reciclaje'`,
      [Number(lugar.split(":")[1]) || 0]);
    if (!campania) throw error400("Elige dónde se recibió.", "lugar");
    if (fecha !== campania.fecha) throw error400(`La campaña fue el ${campania.fecha}; usa esa fecha.`, "fecha");
  } else {
    const [punto] = await consulta("SELECT id FROM puntos_acopio WHERE id = ? AND activo = 1", [lugar]);
    if (!punto) throw error400("Elige dónde se recibió.", "lugar");
    const [recibe] = await consulta("SELECT 1 AS si FROM acopio_materiales WHERE punto_id = ? AND material_id = ?", [lugar, materialId]);
    if (!recibe) throw error400("Este punto no recibe ese material.", "lugar");
    puntoId = lugar;
  }

  const puntos = calcularPuntos(material.puntos_kg, kg, campania);
  const concepto = `Entrega · ${material.nombre} ${kgTexto(kg)} kg` + (campania ? ` (${campania.titulo})` : "");

  await transaccion(async (con) => {
    await con.execute(
      `INSERT INTO entregas (usuario_id, material_id, kg, punto_id, campania_id, fecha, puntos, registrada_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [usuarioId, materialId, kg, puntoId, campania ? campania.id : null, fecha, puntos, yo]);
    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'entrega')",
      [usuarioId, fecha, concepto, puntos]);
    await registrarAccion(yo, "Entrega registrada",
      `${usuario.nombre} (${codigoReciclador(usuarioId)}) · ${material.nombre} ${kgTexto(kg)} kg · +${numeroTexto(puntos)} pts`, con);
  });

  res.status(201).json({ ok: true, puntos, kg, usuario: usuario.nombre });
}));

// POST /api/admin/entregas/:id/anular  { motivo }
// Para errores de captura: guarda la anulación (tabla anulaciones) y descuenta sus puntos.
// La entrega no se borra: queda en el historial, marcada como anulada.
// El admin solo puede anular lo que él registró hoy; el superusuario, cualquier entrega.
router.post("/entregas/:id/anular", async_(async (req, res) => {
  const yo = req.session.usuario.id;
  const motivo = texto(req.body.motivo);
  if (motivo.length < 5 || motivo.length > 200) throw error400("Explica el motivo (mínimo 5 caracteres).", "motivo");

  const resultado = await transaccion(async (con) => {
    const [[e]] = await con.execute(`
      SELECT e.id, e.usuario_id, e.kg, e.puntos, e.registrada_por, DATE(e.creada_en) AS registradaEl,
             (a.entrega_id IS NOT NULL) AS anulada, m.nombre AS material, u.nombre AS usuario
      FROM entregas e
      JOIN materiales m ON m.id = e.material_id
      JOIN usuarios u ON u.id = e.usuario_id
      LEFT JOIN anulaciones a ON a.entrega_id = e.id
      WHERE e.id = ? FOR UPDATE`, [Number(req.params.id)]);
    if (!e) throw error404("La entrega no existe.");
    if (e.anulada) throw error409("Esta entrega ya está anulada.");
    if (!esSuper(req) && !(e.registrada_por === yo && e.registradaEl === hoyISO())) {
      throw error400("Solo puedes anular entregas que registraste hoy. Pide a la coordinación que la anule.");
    }

    // Si la persona ya gastó esos puntos, el saldo quedaría negativo.
    await con.execute("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [e.usuario_id]);
    const [[{ saldo }]] = await con.execute("SELECT COALESCE(SUM(puntos), 0) AS saldo FROM movimientos WHERE usuario_id = ?", [e.usuario_id]);
    if (saldo < e.puntos) {
      throw error400(`${e.usuario} ya gastó parte de esos puntos (saldo: ${numeroTexto(saldo)}); no se puede anular sin dejar el saldo negativo.`);
    }

    await con.execute(
      "INSERT INTO anulaciones (entrega_id, motivo, anulada_por) VALUES (?, ?, ?)",
      [e.id, motivo, yo]);
    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'anulacion')",
      [e.usuario_id, hoyISO(), `Anulación · ${e.material} ${kgTexto(e.kg)} kg (${motivo})`, -e.puntos]);
    await registrarAccion(yo, "Entrega anulada",
      `${e.usuario} (${codigoReciclador(e.usuario_id)}) · ${e.material} ${kgTexto(e.kg)} kg · -${numeroTexto(e.puntos)} pts · ${motivo}`, con);
    return { puntos: e.puntos, usuario: e.usuario };
  });

  res.json({ ok: true, ...resultado });
}));

// ---------- Asistencia a campañas ----------

// GET /api/admin/campanias: campañas pasadas que dan puntos por participar, con sus inscritos.
// (En las de reciclaje los puntos llegan con cada entrega, así que no se confirma asistencia.)
router.get("/campanias", async_(async (req, res) => {
  const hoy = hoyISO();
  const campanias = await consulta(`
    SELECT c.id, c.titulo, t.nombre AS tipo, c.fecha, c.lugar, c.puntos_extra AS extra
    FROM campanias c JOIN tipos_campania t ON t.id = c.tipo_id
    WHERE c.estado = 'Aprobada' AND t.nombre <> 'Reciclaje' AND c.fecha <= ?
    ORDER BY c.fecha DESC`, [hoy]);
  const inscritos = await consulta(`
    SELECT i.campania_id AS campania, i.usuario_id AS usuarioId, u.nombre, i.asistio
    FROM inscripciones i JOIN usuarios u ON u.id = i.usuario_id
    ORDER BY u.nombre`);

  res.json({
    hoy,
    campanias: campanias.map((c) => ({
      ...c,
      asistentes: inscritos.filter((p) => p.campania === c.id).map((p) => ({ usuarioId: p.usuarioId, nombre: p.nombre, asistio: Boolean(p.asistio) })),
    })).filter((c) => c.asistentes.length),
  });
}));

// POST /api/admin/campanias/:id/asistencia  { usuario }  -> da los puntos de participación
router.post("/campanias/:id/asistencia", async_(async (req, res) => {
  const campaniaId = Number(req.params.id);
  const usuarioId = Number(req.body.usuario);
  const yo = req.session.usuario.id;

  const puntos = await transaccion(async (con) => {
    const [[c]] = await con.execute(
      `SELECT c.titulo, t.nombre AS tipo, c.fecha, c.puntos_extra
       FROM campanias c JOIN tipos_campania t ON t.id = c.tipo_id
       WHERE c.id = ? AND c.estado = 'Aprobada'`, [campaniaId]);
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
    const [[u]] = await con.execute("SELECT nombre FROM usuarios WHERE id = ?", [usuarioId]);
    await registrarAccion(yo, "Asistencia confirmada", `${u.nombre} (${codigoReciclador(usuarioId)}) · ${c.titulo} · +${c.puntos_extra} pts`, con);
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
           r.nombre AS recompensa, r.icono, u.id AS usuarioId, u.nombre AS usuario, u.correo, u.telefono
    FROM canjes k
    JOIN recompensas r ON r.id = k.recompensa_id
    JOIN usuarios u ON u.id = k.usuario_id
    WHERE k.estado = ?
    ORDER BY k.fecha ${estado === "Entregado" ? "DESC" : "ASC"}, k.id`, [estado]);
  res.json(filas.map((k) => ({ ...k, codigo: codigoReciclador(k.usuarioId) })));
}));

// POST /api/admin/canjes/:id/entregar
router.post("/canjes/:id/entregar", async_(async (req, res) => {
  const id = Number(req.params.id);
  const [k] = await consulta(`
    SELECT u.nombre, r.nombre AS recompensa, k.usuario_id FROM canjes k
    JOIN usuarios u ON u.id = k.usuario_id JOIN recompensas r ON r.id = k.recompensa_id
    WHERE k.id = ? AND k.estado = 'Por recoger'`, [id]);
  if (!k) throw error409("Este canje no existe o ya fue entregado.");

  await consulta("UPDATE canjes SET estado = 'Entregado', entregado_en = NOW() WHERE id = ? AND estado = 'Por recoger'", [id]);
  await registrarAccion(req.session.usuario.id, "Canje entregado", `${k.recompensa} a ${k.nombre} (${codigoReciclador(k.usuario_id)})`);
  res.json({ ok: true });
}));

module.exports = router;
