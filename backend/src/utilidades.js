// Funciones compartidas por las rutas: validaciones, errores y fechas.

// Error con código HTTP y, opcionalmente, el campo del formulario al que se refiere.
// El manejador de errores de server.js lo convierte en { error, campo }.
class ErrorApi extends Error {
  constructor(estado, mensaje, campo = null) {
    super(mensaje);
    this.estado = estado;
    this.campo = campo;
  }
}

const error400 = (mensaje, campo) => new ErrorApi(400, mensaje, campo);
const error404 = (mensaje = "No se encontró.") => new ErrorApi(404, mensaje);
const error409 = (mensaje, campo) => new ErrorApi(409, mensaje, campo);

// Envuelve una ruta async para que sus errores lleguen al manejador de errores.
const async_ = (ruta) => (req, res, next) => Promise.resolve(ruta(req, res, next)).catch(next);

// Fecha local de hoy en formato "AAAA-MM-DD".
function hoyISO() {
  const hoy = new Date();
  return hoy.getFullYear() + "-" + String(hoy.getMonth() + 1).padStart(2, "0") + "-" + String(hoy.getDate()).padStart(2, "0");
}

const esFechaISO = (valor) => /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(valor));
const texto = (valor) => (typeof valor === "string" ? valor.trim() : "");

// ---------- Mismas reglas que el JavaScript del navegador ----------
// El navegador valida para avisar rápido; el servidor valida porque lo del navegador se puede saltar.

const ROLES = ["estudiante", "docente", "personal", "externo"];

function validarNombre(nombre) {
  if (nombre.length < 3 || nombre.length > 100) throw error400("El nombre debe tener entre 3 y 100 caracteres.", "nombre");
}

// El teléfono se guarda pegado, solo los 10 dígitos: "9983053071".
// Si llega con espacios o guiones se quitan; cualquier otra cosa es error.
function normalizarTelefono(telefono) {
  const limpio = telefono.replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(limpio)) throw error400("El teléfono debe tener 10 dígitos, sin espacios.", "telefono");
  return limpio;
}

function validarCorreo(correo) {
  if (correo.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw error400("Escribe un correo válido.", "correo");
}

// Puntos de una entrega: (puntos del material + extra de la campaña de reciclaje) × kg.
function calcularPuntos(puntosMaterial, kg, campania) {
  const extra = campania && campania.tipo === "Reciclaje" ? campania.puntos_extra : 0;
  return Math.round((puntosMaterial + extra) * kg);
}

// 12.0 -> "12", 3.5 -> "3.5"
const kgTexto = (kg) => String(Number(kg));

// 1240 -> "1,240" (para textos de la bitácora)
const numeroTexto = (n) => Number(n).toLocaleString("es-MX");

// Código de reciclador que el usuario muestra al entregar su material: id 2 -> "AV-00002".
const codigoReciclador = (id) => "AV-" + String(id).padStart(5, "0");

module.exports = {
  ErrorApi, error400, error404, error409, async_,
  hoyISO, esFechaISO, texto,
  ROLES, validarNombre, normalizarTelefono, validarCorreo,
  calcularPuntos, kgTexto, codigoReciclador, numeroTexto,
};
