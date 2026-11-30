// Protegen las rutas según quién inició sesión (los datos viven en req.session.usuario).

// Área privada del usuario: un administrador no tiene billetera ni entregas propias.
function requiereUsuario(req, res, next) {
  if (!req.session.usuario) return res.status(401).json({ error: "Inicia sesión para continuar." });
  if (req.session.usuario.tipo !== "usuario") return res.status(403).json({ error: "Esta sección es para usuarios.", tipo: req.session.usuario.tipo });
  next();
}

function requiereAdmin(req, res, next) {
  if (!req.session.usuario) return res.status(401).json({ error: "Inicia sesión para continuar." });
  if (req.session.usuario.tipo !== "admin") return res.status(403).json({ error: "Solo el administrador puede hacer esto.", tipo: req.session.usuario.tipo });
  next();
}

module.exports = { requiereUsuario, requiereAdmin };
