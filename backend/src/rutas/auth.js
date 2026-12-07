// Registro, inicio y cierre de sesión.
const express = require("express");
const bcrypt = require("bcryptjs");
const { consulta, transaccion } = require("../db");
const {
  async_, error400, error409, texto, hoyISO,
  ROLES, validarNombre, normalizarTelefono, validarCorreo,
} = require("../utilidades");

const router = express.Router();
const BONO_BIENVENIDA = 100;

// Lo que se guarda en la sesión (nunca la contraseña).
const datosSesion = (u) => ({ id: u.id, nombre: u.nombre, tipo: u.tipo });

// A dónde mandar a cada tipo de usuario después de entrar.
const DESTINOS = {
  usuario: "/frontend/pages/app/inicio.html",
  admin: "/frontend/pages/admin/inicio.html",
  super: "/frontend/pages/super/inicio.html",
};
const destino = (tipo) => DESTINOS[tipo] || DESTINOS.usuario;

// POST /api/auth/registro
router.post("/registro", async_(async (req, res) => {
  const nombre = texto(req.body.nombre);
  let telefono = texto(req.body.telefono);
  const correo = texto(req.body.correo).toLowerCase();
  const rol = texto(req.body.rol);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const password2 = typeof req.body.password2 === "string" ? req.body.password2 : "";

  validarNombre(nombre);
  telefono = normalizarTelefono(telefono);
  validarCorreo(correo);
  if (!ROLES.includes(rol)) throw error400("Elige una opción.", "rol");
  if (password.length < 6) throw error400("La contraseña debe tener al menos 6 caracteres.", "password");
  if (password2 !== password) throw error400("Las contraseñas no coinciden.", "password2");
  if (!req.body.acepto) throw error400("Debes aceptar el aviso de privacidad.", "acepto");

  const existe = await consulta("SELECT id FROM usuarios WHERE correo = ?", [correo]);
  if (existe.length) throw error409("Ya hay una cuenta con este correo.", "correo");

  const hash = await bcrypt.hash(password, 10);

  // El usuario y su bono de bienvenida se crean juntos.
  const id = await transaccion(async (con) => {
    const [r] = await con.execute(
      "INSERT INTO usuarios (nombre, correo, telefono, rol, password_hash) VALUES (?, ?, ?, ?, ?)",
      [nombre, correo, telefono, rol, hash]);
    await con.execute(
      "INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES (?, ?, 'Bono de bienvenida', ?, 'bono')",
      [r.insertId, hoyISO(), BONO_BIENVENIDA]);
    return r.insertId;
  });

  // Queda con la sesión iniciada.
  req.session.usuario = datosSesion({ id, nombre, tipo: "usuario" });
  res.status(201).json({ ok: true, destino: destino("usuario") });
}));

// POST /api/auth/login
router.post("/login", async_(async (req, res) => {
  const correo = texto(req.body.correo).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";

  validarCorreo(correo);
  if (password === "") throw error400("Escribe tu contraseña.", "password");

  const [usuario] = await consulta("SELECT id, nombre, tipo, activo, password_hash FROM usuarios WHERE correo = ?", [correo]);

  // Mismo mensaje si no existe el correo o si la contraseña está mal, para no revelar qué cuentas existen.
  if (!usuario || !(await bcrypt.compare(password, usuario.password_hash))) {
    throw error400("Correo o contraseña incorrectos.", "password");
  }
  if (!usuario.activo) throw error400("Esta cuenta está dada de baja. Contacta a la coordinación.", "password");

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "No se pudo iniciar sesión." });
    req.session.usuario = datosSesion(usuario);
    res.json({ ok: true, destino: destino(usuario.tipo) });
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
  res.json({ usuario: u || null, destino: u ? destino(u.tipo) : null });
});

module.exports = { router, destino };
