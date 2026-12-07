// Bitácora: guarda quién hizo cada acción importante (la revisa el superusuario).
const { consulta } = require("./db");

// registrarAccion(idDeQuienLoHizo, "Entrega registrada", "Ana (AV-00002) · PET 3 kg · +30 pts")
// Si se pasa "con" (conexión de una transacción), se guarda dentro de esa misma operación.
async function registrarAccion(usuarioId, accion, detalle, con) {
  const sql = "INSERT INTO bitacora (usuario_id, accion, detalle) VALUES (?, ?, ?)";
  const parametros = [usuarioId, accion, String(detalle).slice(0, 255)];
  if (con) await con.execute(sql, parametros);
  else await consulta(sql, parametros);
}

module.exports = { registrarAccion };
