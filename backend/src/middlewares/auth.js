// Protegen las rutas según quién inició sesión (los datos viven en req.session.usuario).
//
// Roles (tabla roles, columna usuarios.rol_id):
//   usuario -> recicla y canjea (área privada: frontend/pages/app)
//   admin   -> alumno encargado del acopio: registra entregas y entrega canjes
//              (frontend/pages/admin). Es solo administrador: no recicla con esa cuenta.
//   super   -> coordinación: todo lo del admin + cuentas, catálogo, campañas,
//              foro y bitácora (frontend/pages/super).
const { consulta } = require("../db");

// En cada petición se vuelve a leer el rol y si la cuenta sigue activa. Así, si la
// coordinación da de baja una cuenta o le cambia el rol, aplica de inmediato aunque
// la persona tenga la sesión abierta.
async function cargarSesion(req, res, next) {
  const sesion = req.session.usuario;
  if (!sesion) return next();

  try {
    const [u] = await consulta(
      "SELECT u.nombre, r.clave AS rol, u.activo FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ?",
      [sesion.id]);
    if (!u || !u.activo) {
      return req.session.destroy(() => {
        res.clearCookie("av.sid");
        res.status(401).json({ error: "Tu cuenta fue dada de baja. Contacta a la coordinación." });
      });
    }
    sesion.nombre = u.nombre;
    sesion.rol = u.rol;
    next();
  } catch (error) {
    next(error);
  }
}

function permitir(roles, mensaje) {
  return (req, res, next) => {
    const u = req.session.usuario;
    if (!u) return res.status(401).json({ error: "Inicia sesión para continuar." });
    if (!roles.includes(u.rol)) return res.status(403).json({ error: mensaje, rol: u.rol });
    next();
  };
}

// Área privada (reciclar, canjear...): solo usuarios.
const requiereUsuario = permitir(["usuario"], "Esta sección es para usuarios.");
// Panel de acopio: administradores y superusuario.
const requiereAdmin = permitir(["admin", "super"], "Solo el personal de acopio puede hacer esto.");
// Gestión general: solo el superusuario.
const requiereSuper = permitir(["super"], "Solo la coordinación (superusuario) puede hacer esto.");

module.exports = { cargarSesion, requiereUsuario, requiereAdmin, requiereSuper };
