// Registro, inicio y cierre de sesión.
const express = require("express");
const bcrypt = require("bcryptjs");
const { consulta, transaccion } = require("../db");
const {
  async_, error400, error409, texto, hoyISO,
  validarNombre, normalizarTelefono, validarCorreo,
} = require("../utilidades");
const catalogos = require("../catalogos");

const router = express.Router();
const BONO_BIENVENIDA = 100;

// Lo que se guarda en la sesión (nunca la contraseña).
const datosSesion = (u) => ({ id: u.id, nombre: u.nombre, rol: u.rol });

// A dónde mandar a cada rol después de entrar.
const DESTINOS = {
  usuario: "/frontend/pages/app/inicio.html",
  admin: "/frontend/pages/admin/inicio.html",
  super: "/frontend/pages/super/inicio.html",
};
const destino = (rol) => DESTINOS[rol] || DESTINOS.usuario;

// POST /api/auth/registro
router.post("/registro", async_(async (req, res) => {
  const nombre = texto(req.body.nombre);
  let telefono = texto(req.body.telefono);
  const correo = texto(req.body.correo).toLowerCase();
  const ocupacion = texto(req.body.ocupacion);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const password2 = typeof req.body.password2 === "string" ? req.body.password2 : "";

  validarNombre(nombre);
  telefono = normalizarTelefono(telefono);
  validarCorreo(correo);
  const ocupacionId = await catalogos.idDe("ocupacion", ocupacion, "ocupacion", "Elige una opción.");
  if (password.length < 6) throw error400("La contraseña debe tener al menos 6 caracteres.", "password");
  if (password2 !== password) throw error400("Las contraseñas no coinciden.", "password2");
  if (!req.body.acepto) throw error400("Debes aceptar el aviso de privacidad.", "acepto");

  const existe = await consulta("SELECT id FROM usuarios WHERE correo = ?", [correo]);
  if (existe.length) throw error409("Ya hay una cuenta con este correo.", "correo");

  const hash = await bcrypt.hash(password, 10);
  const rolId = await catalogos.idDe("rol", "usuario", "rol", "Rol no válido.");

  // El usuario y su bono de bienvenida se crean juntos.
  const id = await transaccion(async (con) => {
    const [r] = await con.execute(
      "INSERT INTO usuarios (nombre, correo, telefono, password_hash, rol_id, ocupacion_id) VALUES (?, ?, ?, ?, ?, ?)",
      [nombre, correo, telefono, hash, rolId, ocupacionId]);
    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, 'Bono de bienvenida', ?, 'bono')",
      [r.insertId, hoyISO(), BONO_BIENVENIDA]);
    return r.insertId;
  });

  // Queda con la sesión iniciada.
  req.session.usuario = datosSesion({ id, nombre, rol: "usuario" });
  res.status(201).json({ ok: true, destino: destino("usuario") });
}));

// POST /api/auth/login
router.post("/login", async_(async (req, res) => {
  const correo = texto(req.body.correo).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";

  validarCorreo(correo);
  if (password === "") throw error400("Escribe tu contraseña.", "password");

  const [usuario] = await consulta(`
    SELECT u.id, u.nombre, r.clave AS rol, u.activo, u.password_hash
    FROM usuarios u JOIN roles r ON r.id = u.rol_id
    WHERE u.correo = ?`, [correo]);

  // Mismo mensaje si no existe el correo o si la contraseña está mal, para no revelar qué cuentas existen.
  if (!usuario || !(await bcrypt.compare(password, usuario.password_hash))) {
    throw error400("Correo o contraseña incorrectos.", "password");
  }
  if (!usuario.activo) throw error400("Esta cuenta está dada de baja. Contacta a la coordinación.", "password");

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "No se pudo iniciar sesión." });
    req.session.usuario = datosSesion(usuario);
    res.json({ ok: true, destino: destino(usuario.rol) });
  });
}));

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("av.sid");
    res.json({ ok: true });
  });
});

// GET /api/auth/sesion: quién está conectado (o null).
router.get("/sesion", (req, res) => {
  const u = req.session.usuario;
  res.json({ usuario: u || null, destino: u ? destino(u.rol) : null });
});

module.exports = { router, destino };
