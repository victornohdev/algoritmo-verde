// Acciones del usuario en el área privada: campañas, foro, canjes y perfil.
// Todas requieren sesión de usuario (ver server.js).
// Las entregas de material NO las registra el usuario: las registra el administrador
// cuando pesa el material (ver rutas/admin.js).
const express = require("express");
const { consulta, transaccion } = require("../db");
const {
  async_, error400, error404, error409, texto, hoyISO, esFechaISO,
  validarNombre, normalizarTelefono, validarCorreo,
} = require("../utilidades");
const catalogos = require("../catalogos");

const router = express.Router();

// ---------- Campañas ----------

// POST /api/campanias/:id/inscripcion
router.post("/campanias/:id/inscripcion", async_(async (req, res) => {
  const usuarioId = req.session.usuario.id;
  const campaniaId = Number(req.params.id);

  await transaccion(async (con) => {
    // FOR UPDATE: si dos personas se inscriben al mismo tiempo, no se rebasa el cupo.
    const [[c]] = await con.execute("SELECT id, fecha, cupo FROM campanias WHERE id = ? AND estado = 'Aprobada' FOR UPDATE", [campaniaId]);
    if (!c) throw error404("La campaña no existe.");
    if (c.fecha < hoyISO()) throw error400("Esta campaña ya pasó.");

    const [[ya]] = await con.execute("SELECT 1 AS si FROM inscripciones WHERE usuario_id = ? AND campania_id = ?", [usuarioId, campaniaId]);
    if (ya) throw error409("Ya estás inscrito en esta campaña.");

    const [[{ total }]] = await con.execute("SELECT COUNT(*) AS total FROM inscripciones WHERE campania_id = ?", [campaniaId]);
    if (c.cupo !== null && total >= c.cupo) throw error409("La campaña ya no tiene cupo.");

    await con.execute("INSERT INTO inscripciones (usuario_id, campania_id) VALUES (?, ?)", [usuarioId, campaniaId]);
  });

  res.status(201).json({ ok: true });
}));

// DELETE /api/campanias/:id/inscripcion
router.delete("/campanias/:id/inscripcion", async_(async (req, res) => {
  const [c] = await consulta("SELECT fecha FROM campanias WHERE id = ?", [Number(req.params.id)]);
  if (!c) throw error404("La campaña no existe.");
  if (c.fecha < hoyISO()) throw error400("No puedes cancelar una campaña que ya pasó.");

  await consulta("DELETE FROM inscripciones WHERE usuario_id = ? AND campania_id = ?", [req.session.usuario.id, Number(req.params.id)]);
  res.json({ ok: true });
}));

// POST /api/campanias  (propuesta: queda "En revisión" hasta que el administrador la apruebe)
router.post("/campanias", async_(async (req, res) => {
  const titulo = texto(req.body.titulo);
  const tipo = texto(req.body.tipo);
  const fecha = texto(req.body.fecha);
  const lugar = texto(req.body.lugar);
  const descripcion = texto(req.body.descripcion);

  if (titulo.length < 5 || titulo.length > 80) throw error400("El nombre debe tener entre 5 y 80 caracteres.", "titulo");
  const tipoId = await catalogos.idDe("tipoCampania", tipo, "tipo", "Elige el tipo de campaña.");
  if (!esFechaISO(fecha) || fecha <= hoyISO()) throw error400("La fecha debe ser a partir de mañana.", "fecha");
  if (lugar.length < 3 || lugar.length > 100) throw error400("Escribe dónde será.", "lugar");
  if (descripcion.length < 20 || descripcion.length > 400) throw error400("La descripción debe tener entre 20 y 400 caracteres.", "descripcion");

  await consulta(
    "INSERT INTO campanias (titulo, tipo_id, fecha, lugar, descripcion, propuesta_por) VALUES (?, ?, ?, ?, ?, ?)",
    [titulo, tipoId, fecha, lugar, descripcion, req.session.usuario.id]);
  res.status(201).json({ ok: true });
}));

// ---------- Foro ----------

// POST /api/ideas
router.post("/ideas", async_(async (req, res) => {
  const titulo = texto(req.body.titulo);
  const categoria = texto(req.body.categoria);
  const descripcion = texto(req.body.descripcion);

  if (titulo.length < 10 || titulo.length > 100) throw error400("El título debe tener entre 10 y 100 caracteres.", "titulo");
  const categoriaId = await catalogos.idDe("categoriaIdea", categoria, "categoria", "Elige una categoría.");
  if (descripcion.length < 30 || descripcion.length > 600) throw error400("La descripción debe tener entre 30 y 600 caracteres.", "descripcion");

  const r = await consulta(
    "INSERT INTO ideas (usuario_id, categoria_id, titulo, descripcion) VALUES (?, ?, ?, ?)",
    [req.session.usuario.id, categoriaId, titulo, descripcion]);
  res.status(201).json({ ok: true, id: r.insertId });
}));

// POST /api/ideas/:id/voto  (si ya votó, quita el voto)
router.post("/ideas/:id/voto", async_(async (req, res) => {
  const ideaId = Number(req.params.id);
  const usuarioId = req.session.usuario.id;

  const [idea] = await consulta("SELECT id FROM ideas WHERE id = ?", [ideaId]);
  if (!idea) throw error404("La idea no existe.");

  const quitado = await consulta("DELETE FROM votos WHERE usuario_id = ? AND idea_id = ?", [usuarioId, ideaId]);
  if (quitado.affectedRows === 0) {
    await consulta("INSERT INTO votos (usuario_id, idea_id) VALUES (?, ?)", [usuarioId, ideaId]);
  }
  res.json({ ok: true, votado: quitado.affectedRows === 0 });
}));

// POST /api/ideas/:id/comentarios
router.post("/ideas/:id/comentarios", async_(async (req, res) => {
  const ideaId = Number(req.params.id);
  const comentario = texto(req.body.texto);

  if (comentario.length < 3 || comentario.length > 300) throw error400("El comentario debe tener entre 3 y 300 caracteres.", "texto");
  const [idea] = await consulta("SELECT id FROM ideas WHERE id = ?", [ideaId]);
  if (!idea) throw error404("La idea no existe.");

  await consulta("INSERT INTO comentarios (idea_id, usuario_id, texto) VALUES (?, ?, ?)", [ideaId, req.session.usuario.id, comentario]);
  res.status(201).json({ ok: true });
}));

// ---------- Canjes ----------

// POST /api/canjes  { recompensa }
router.post("/canjes", async_(async (req, res) => {
  const usuarioId = req.session.usuario.id;

  const recompensa = await transaccion(async (con) => {
    const [[r]] = await con.execute("SELECT id, nombre, puntos FROM recompensas WHERE id = ? AND activa = 1", [Number(req.body.recompensa)]);
    if (!r) throw error404("La recompensa no existe.");

    // Se bloquea al usuario para que dos canjes al mismo tiempo no dejen el saldo negativo.
    // (El saldo se suma aquí mismo, dentro de la transacción, después del bloqueo.)
    await con.execute("SELECT id FROM usuarios WHERE id = ? FOR UPDATE", [usuarioId]);
    const [[{ saldo }]] = await con.execute("SELECT COALESCE(SUM(puntos), 0) AS saldo FROM movimientos WHERE usuario_id = ?", [usuarioId]);
    if (saldo < r.puntos) throw error400("No te alcanzan los Eco-Puntos.");

    const hoy = hoyISO();
    await con.execute("INSERT INTO canjes (usuario_id, recompensa_id, puntos, fecha) VALUES (?, ?, ?, ?)", [usuarioId, r.id, r.puntos, hoy]);
    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, ?, ?, 'canje')",
      [usuarioId, hoy, "Canje · " + r.nombre, -r.puntos]);
    return r;
  });

  res.status(201).json({ ok: true, recompensa: recompensa.nombre });
}));

// ---------- Perfil ----------

// PUT /api/perfil  { nombre, telefono, correo, carrera }   carrera = id del catálogo o "" (ninguna)
router.put("/perfil", async_(async (req, res) => {
  const id = req.session.usuario.id;
  const nombre = texto(req.body.nombre);
  let telefono = texto(req.body.telefono);
  const correo = texto(req.body.correo).toLowerCase();
  const carrera = String(req.body.carrera ?? "").trim();

  validarNombre(nombre);
  telefono = normalizarTelefono(telefono);
  validarCorreo(correo);
  const carreraId = carrera === "" ? null : await catalogos.idDe("carrera", Number(carrera), "carrera", "Elige una carrera de la lista.");

  const otro = await consulta("SELECT id FROM usuarios WHERE correo = ? AND id <> ?", [correo, id]);
  if (otro.length) throw error409("Ya hay otra cuenta con este correo.", "correo");

  await consulta("UPDATE usuarios SET nombre = ?, telefono = ?, correo = ?, carrera_id = ? WHERE id = ?", [nombre, telefono, correo, carreraId, id]);
  req.session.usuario.nombre = nombre;
  res.json({ ok: true });
}));

module.exports = router;
