// =====================================================================
// COMUNICACIÓN CON EL SERVIDOR Y UTILIDADES COMPARTIDAS
// ---------------------------------------------------------------------
// Lo usan el área privada (pages/app) y el panel del administrador
// (pages/admin). Todo vive dentro del objeto AV.
// =====================================================================

const AV = {};

// ---------- Comunicación con el servidor ----------

// Hace una petición a la API. Si el servidor responde con error, lanza un Error
// con el mensaje del servidor (y error.campo si se refiere a un campo del formulario).
// cuerpo puede ser un objeto (se manda como JSON) o un FormData (para subir archivos).
AV.api = async function (metodo, url, cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (cuerpo instanceof FormData) {
    opciones.body = cuerpo;
  } else if (cuerpo !== undefined) {
    opciones.headers["Content-Type"] = "application/json";
    opciones.body = JSON.stringify(cuerpo);
  }

  let respuesta;
  try {
    respuesta = await fetch(url, opciones);
  } catch (e) {
    throw new Error("No hay conexión con el servidor.");
  }

  const datos = await respuesta.json().catch(() => ({}));

  if (respuesta.status === 401) {
    location.href = "/frontend/pages/auth/login.html";
    return AV.esperarPorSiempre();   // la página se va al login: no hay nada más que hacer
  }
  if (!respuesta.ok) {
    const error = new Error(datos.error || "Ocurrió un error. Intenta de nuevo.");
    error.campo = datos.campo;
    error.datos = datos;
    throw error;
  }
  return datos;
};

// Promesa que nunca termina: se usa al redirigir a otra página para que
// el código que esperaba los datos simplemente no siga.
AV.esperarPorSiempre = () => new Promise(() => {});

AV.cerrarSesion = async function () {
  try { await AV.api("POST", "/api/auth/logout"); } catch (e) {}
  location.href = "/";
};

// Muestra los errores del servidor debajo del campo correspondiente (si lo hay)
// o en un aviso flotante. Se usa en los formularios.
AV.mostrarErrorServidor = function (formulario, error) {
  const campo = error.campo && formulario.elements[error.campo];
  const mensaje = error.campo && formulario.querySelector("#error-" + error.campo);
  if (campo && mensaje) {
    mensaje.textContent = error.message;
    if (campo.classList) campo.classList.add("campo--invalido");
    if (campo.focus) campo.focus();
  } else {
    mostrarAviso(error.message, "error");
  }
};

// ---------- Utilidades de formato ----------

AV.numero = (n) => Number(n).toLocaleString("es-MX", { maximumFractionDigits: 1 });

// "2026-11-14" -> "14 nov 2026" (se arma a mano para que no cambie por la zona horaria)
AV.fecha = function (iso) {
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const [a, m, d] = iso.split("-").map(Number);
  return d + " " + meses[m - 1] + " " + a;
};

AV.hoyISO = function () {
  const hoy = new Date();
  return hoy.getFullYear() + "-" + String(hoy.getMonth() + 1).padStart(2, "0") + "-" + String(hoy.getDate()).padStart(2, "0");
};

AV.iniciales = (nombre) => nombre.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

// Escapa texto antes de meterlo en HTML (lo que escribe el usuario nunca se inserta tal cual).
AV.esc = (texto) => String(texto)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// URL del mapa de OpenStreetMap con un marcador (no necesita API key).
AV.urlMapa = function (lat, lon, zoom = 0.008) {
  const bbox = [lon - zoom, lat - zoom * 0.6, lon + zoom, lat + zoom * 0.6].join(",");
  return "https://www.openstreetmap.org/export/embed.html?bbox=" + bbox + "&layer=mapnik&marker=" + lat + "," + lon;
};

// ---------- Utilidades compartidas de las páginas ----------

// Menú lateral plegable (usuario y administrador). Plegado solo muestra los íconos.
// Se recuerda la elección en este navegador (localStorage).
AV.activarMenuPlegable = function () {
  const CLAVE = "algoritmo-verde:menu-plegado";
  const boton = document.querySelector("#plegar-menu");

  // La clase va en <html> porque el script del <head> la pone antes de que exista <body>.
  function aplicar(plegado) {
    document.documentElement.classList.toggle("menu-plegado", plegado);
    boton.setAttribute("aria-expanded", String(!plegado));
    boton.setAttribute("aria-label", plegado ? "Desplegar menú" : "Plegar menú");
    boton.title = plegado ? "Desplegar menú" : "Plegar menú";
    boton.innerHTML = `<i class="fa-solid ${plegado ? "fa-angles-right" : "fa-angles-left"}" aria-hidden="true"></i>`;
  }

  let guardado = false;
  try { guardado = localStorage.getItem(CLAVE) === "1"; } catch (e) {}
  aplicar(guardado);

  boton.addEventListener("click", () => {
    const plegado = !document.documentElement.classList.contains("menu-plegado");
    document.documentElement.classList.add("menu-animado");   // solo se anima al dar clic
    aplicar(plegado);
    try { localStorage.setItem(CLAVE, plegado ? "1" : "0"); } catch (e) {}
  });
};

// Etiqueta de color para un estado ("Aprobada", "En revisión", ...).
// ---------- Catálogos de la base de datos ----------
// Roles, ocupaciones, carreras, tipos de campaña y categorías de ideas viven en tablas;
// los formularios llenan sus listas con ellos (GET /api/catalogos, se pide una sola vez).
let catalogosPedidos = null;
AV.catalogos = () => (catalogosPedidos ||= AV.api("GET", "/api/catalogos"));

// Llena un <select> con pares [valor, texto]. Conserva la opción de aviso ("Elige…") si la hay.
AV.llenarSelect = function (select, opciones) {
  const aviso = select.querySelector('option[value=""]');
  select.innerHTML = (aviso ? aviso.outerHTML : "") +
    opciones.map(([valor, texto]) => `<option value="${AV.esc(valor)}">${AV.esc(texto)}</option>`).join("");
};

AV.etiquetaEstado = function (estado) {
  const clases = {
    "Entregado": "estado--ok", "Aprobada": "estado--ok", "Inscrito": "estado--ok", "Participaste": "estado--ok", "Asistió": "estado--ok",
    "Activa": "estado--ok", "Activo": "estado--ok",
    "En revisión": "estado--revision", "Por recoger": "estado--revision",
    "Rechazada": "estado--error", "Anulada": "estado--error", "De baja": "estado--error",
    "Inactiva": "estado--neutro", "Inactivo": "estado--neutro",
    "Finalizada": "estado--neutro",
  };
  return `<span class="estado ${clases[estado] || "estado--neutro"}">${AV.esc(estado)}</span>`;
};
