// GET /api/estado: todo lo que necesita el área privada del usuario en una sola petición.
// La forma de la respuesta es la que esperan las páginas (frontend/js/app/datos.js).
const express = require("express");
const { consulta } = require("../db");
const { async_, hoyISO, codigoReciclador } = require("../utilidades");

const router = express.Router();

// ---------- Catálogos (iguales para todos) ----------

async function materiales() {
  const filas = await consulta("SELECT id, nombre, puntos_kg, icono FROM materiales ORDER BY puntos_kg DESC");
  const resultado = {};
  for (const m of filas) resultado[m.id] = { nombre: m.nombre, puntos: m.puntos_kg, icono: m.icono };
  return resultado;
}

async function puntosAcopio() {
  const puntos = await consulta("SELECT id, nombre, direccion, horario, lat, lon FROM puntos_acopio WHERE activo = 1 ORDER BY nombre");
  const relacion = await consulta("SELECT punto_id, material_id FROM acopio_materiales");
  return puntos.map((p) => ({
    ...p,
    materiales: relacion.filter((r) => r.punto_id === p.id).map((r) => r.material_id),
  }));
}

async function categorias() {
  return consulta("SELECT id, nombre, icono FROM categorias ORDER BY orden, nombre");
}

async function recompensas() {
  return consulta(`
    SELECT id, categoria_id AS categoria, nombre, descripcion, puntos, icono, imagen
    FROM recompensas WHERE activa = 1 ORDER BY puntos, nombre`);
}

// Campañas aprobadas, con cuántos inscritos tienen y si el usuario está inscrito.
async function campanias(usuarioId) {
  const filas = await consulta(`
    SELECT c.id, c.titulo, t.nombre AS tipo, c.fecha, DATE_FORMAT(c.hora, '%k:%i') AS hora, c.lugar, c.descripcion,
           c.cupo, c.puntos_extra AS extra,
           COALESCE(u.nombre, 'Coordinación Algoritmo Verde') AS organiza,
           (SELECT COUNT(*) FROM inscripciones i WHERE i.campania_id = c.id) AS inscritos,
           EXISTS (SELECT 1 FROM inscripciones i WHERE i.campania_id = c.id AND i.usuario_id = ?) AS inscrito
    FROM campanias c
    JOIN tipos_campania t ON t.id = c.tipo_id
    LEFT JOIN usuarios u ON u.id = c.propuesta_por
    WHERE c.estado = 'Aprobada'
    ORDER BY c.fecha`, [usuarioId]);
  return filas.map((c) => ({ ...c, inscrito: Boolean(c.inscrito) }));
}

// Ranking del mes: puntos ganados por entregas y campañas desde el día 1 del mes actual.
async function ranking(usuarioId) {
  const inicioMes = hoyISO().slice(0, 8) + "01";
  const filas = await consulta(`
    SELECT u.id, u.nombre, COALESCE(u.carrera, '') AS carrera,
           COALESCE(SUM(CASE WHEN m.tipo IN ('entrega', 'campania', 'anulacion') AND m.fecha >= ? THEN m.puntos END), 0) AS puntos
    FROM v_usuarios u
    LEFT JOIN movimientos m ON m.usuario_id = u.id
    WHERE u.rol = 'usuario' AND u.activo = 1
    GROUP BY u.id
    ORDER BY puntos DESC, u.nombre`, [inicioMes]);

  return filas.map((r, i) => ({
    nombre: r.nombre, carrera: r.carrera, puntos: r.puntos,
    posicion: i + 1, esUsuario: r.id === usuarioId,
  }));
}

// ---------- Datos del usuario ----------

async function usuario(id) {
  const [u] = await consulta(
    `SELECT nombre, correo, telefono, rol, ocupacion, ocupacion_nombre AS ocupacionNombre, carrera_id AS carreraId, COALESCE(carrera, '') AS carrera,
            DATE(creado_en) AS miembroDesde
     FROM v_usuarios WHERE id = ?`, [id]);
  return { ...u, codigo: codigoReciclador(id) };
}

async function entregas(id) {
  return consulta(`
    SELECT id, fecha, material_id AS material, kg, COALESCE(punto_id, '') AS lugar,
           COALESCE(campania_id, '') AS campania, puntos,
           anulada, motivo_anulacion AS motivo
    FROM v_entregas WHERE usuario_id = ? ORDER BY fecha DESC, id DESC`, [id]);
}

async function movimientos(id) {
  return consulta("SELECT fecha, concepto, puntos, tipo FROM movimientos WHERE usuario_id = ? ORDER BY fecha, id", [id]);
}

async function propuestas(id) {
  return consulta(`
    SELECT c.titulo, t.nombre AS tipo, c.fecha, c.lugar, c.descripcion, DATE(c.creada_en) AS enviada,
           c.estado, c.motivo_rechazo AS motivo
    FROM campanias c JOIN tipos_campania t ON t.id = c.tipo_id
    WHERE c.propuesta_por = ? ORDER BY c.creada_en DESC`, [id]);
}

async function canjes(id) {
  return consulta("SELECT fecha, recompensa_id AS recompensa, puntos, estado FROM canjes WHERE usuario_id = ? ORDER BY fecha DESC, id DESC", [id]);
}

// Ideas del foro con su total de votos y sus comentarios.
async function ideas() {
  const lista = await consulta(`
    SELECT i.id, i.titulo, ci.nombre AS categoria, i.descripcion, DATE(i.creada_en) AS fecha, u.nombre AS autor, i.usuario_id,
           (SELECT COUNT(*) FROM votos v WHERE v.idea_id = i.id) AS votos
    FROM ideas i
    JOIN usuarios u         ON u.id = i.usuario_id
    JOIN categorias_idea ci ON ci.id = i.categoria_id
    ORDER BY i.creada_en DESC`);
  const comentarios = await consulta(`
    SELECT c.idea_id, u.nombre AS autor, DATE(c.creado_en) AS fecha, c.texto
    FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id
    ORDER BY c.creado_en, c.id`);

  return lista.map((idea) => ({
    ...idea,
    comentarios: comentarios.filter((c) => c.idea_id === idea.id).map(({ idea_id, ...c }) => c),
  }));
}

router.get("/", async_(async (req, res) => {
  const id = req.session.usuario.id;

  const [
    datosUsuario, mats, acopio, cats, recomp, camps, rank,
    listaEntregas, listaMovimientos, listaPropuestas, listaCanjes, listaIdeas, votos,
  ] = await Promise.all([
    usuario(id), materiales(), puntosAcopio(), categorias(), recompensas(), campanias(id), ranking(id),
    entregas(id), movimientos(id), propuestas(id), canjes(id), ideas(),
    consulta("SELECT idea_id FROM votos WHERE usuario_id = ?", [id]),
  ]);

  res.json({
    usuario: datosUsuario,
    materiales: mats,
    puntosAcopio: acopio,
    categorias: cats,
    recompensas: recomp,
    campanias: camps,
    ranking: rank,
    entregas: listaEntregas,
    movimientos: listaMovimientos,
    inscripciones: camps.filter((c) => c.inscrito).map((c) => c.id),
    propuestas: listaPropuestas,
    canjes: listaCanjes,
    ideas: listaIdeas.map(({ usuario_id, ...idea }) => idea),
    votos: votos.map((v) => v.idea_id),
    ideasPropias: listaIdeas.filter((i) => i.usuario_id === id).map((i) => i.id),
  });
}));

module.exports = router;
