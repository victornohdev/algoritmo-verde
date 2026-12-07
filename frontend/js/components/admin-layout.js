// Menú lateral del panel (mismo diseño que el del usuario) para dos roles:
//   admin -> alumno encargado del acopio: ve la sección "Acopio".
//   super -> coordinación: ve "Acopio" y "Coordinación".
// Antes de dibujar nada revisa la sesión; si no corresponde, manda a donde debe ir.
// Las páginas de pages/super/ llevan <body data-rol="super"> y solo las ve el superusuario.
// Cada página espera con:  ADMIN.listo.then(() => { ... });

// Las rutas empiezan con "../admin/" o "../super/" para que sirvan desde las dos carpetas.
const MENU_PANEL = [
  { seccion: "Acopio", roles: ["admin", "super"], enlaces: [
    { pagina: "admin-inicio",    href: "../admin/inicio.html",    icono: "fa-gauge",           texto: "Resumen de acopio" },
    { pagina: "admin-entregas",  href: "../admin/entregas.html",  icono: "fa-scale-balanced",  texto: "Registrar entregas" },
    { pagina: "admin-canjes",    href: "../admin/canjes.html",    icono: "fa-gift",            texto: "Entregar canjes" },
    { pagina: "admin-campanias", href: "../admin/campanias.html", icono: "fa-clipboard-check", texto: "Asistencia" },
  ] },
  { seccion: "Coordinación", roles: ["super"], enlaces: [
    { pagina: "super-inicio",    href: "../super/inicio.html",    icono: "fa-chart-line",      texto: "Resumen general" },
    { pagina: "super-cuentas",   href: "../super/cuentas.html",   icono: "fa-users-gear",      texto: "Cuentas" },
    { pagina: "super-catalogo",  href: "../super/catalogo.html",  icono: "fa-store",           texto: "Catálogo" },
    { pagina: "super-acopio",    href: "../super/acopio.html",    icono: "fa-map-location-dot", texto: "Puntos de acopio" },
    { pagina: "super-campanias", href: "../super/campanias.html", icono: "fa-calendar-days",   texto: "Campañas" },
    { pagina: "super-foro",      href: "../super/foro.html",      icono: "fa-comments",        texto: "Foro" },
    { pagina: "super-bitacora",  href: "../super/bitacora.html",  icono: "fa-clock-rotate-left", texto: "Bitácora" },
  ] },
];

const NOMBRE_ROL = { admin: "Administrador de acopio", super: "Superusuario" };

const ADMIN = {};

function dibujarMenuAdmin(usuario) {
  const actual = document.body.dataset.pagina;
  const enlace = (item) => `
    <li>
      <a class="sidebar__enlace${item.pagina === actual ? " activo" : ""}" href="${item.href}" title="${item.texto}"${item.pagina === actual ? ' aria-current="page"' : ""}>
        <i class="fa-solid ${item.icono}" aria-hidden="true"></i> <span class="sidebar__texto">${item.texto}</span>
      </a>
    </li>`;

  const secciones = MENU_PANEL
    .filter((s) => s.roles.includes(usuario.tipo))
    .map((s) => `<span class="sidebar__seccion">${s.seccion}</span><ul class="sidebar__menu">${s.enlaces.map(enlace).join("")}</ul>`)
    .join("");

  const inicio = usuario.tipo === "super" ? "../super/inicio.html" : "../admin/inicio.html";

  document.querySelector("#sidebar").innerHTML = `
    <div class="sidebar__cabecera">
      <a class="sidebar__marca" href="${inicio}" aria-label="Algoritmo Verde, ir al inicio del panel">
        <span class="logo-hoja sidebar__logo" aria-hidden="true"></span>
        <span class="sidebar__nombre">Algoritmo<b>Verde</b></span>
      </a>
      <button class="sidebar__plegar" type="button" id="plegar-menu" aria-controls="sidebar"></button>
    </div>

    <nav aria-label="Panel de ${NOMBRE_ROL[usuario.tipo]}" class="sidebar__nav">
      ${secciones}
    </nav>

    <div class="sidebar__pie">
      <div class="sidebar__usuario">
        <span class="avatar">${AV.esc(AV.iniciales(usuario.nombre))}</span>
        <span>
          <strong>${AV.esc(usuario.nombre)}</strong>
          <small>${NOMBRE_ROL[usuario.tipo]}</small>
        </span>
      </div>
      <button class="sidebar__salir" type="button" id="cerrar-sesion"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> <span class="sidebar__texto">Cerrar sesión</span></button>
    </div>`;

  document.querySelector("#cerrar-sesion").addEventListener("click", AV.cerrarSesion);
  AV.activarMenuPlegable();
}

ADMIN.listo = AV.api("GET", "/api/auth/sesion").then(({ usuario, destino }) => {
  if (!usuario) {
    location.href = "/frontend/pages/auth/login.html";
    return AV.esperarPorSiempre();
  }
  // Un usuario normal se va a su área; un admin que abre una página de coordinación, a su panel.
  const soloSuper = document.body.dataset.rol === "super";
  if (!["admin", "super"].includes(usuario.tipo) || (soloSuper && usuario.tipo !== "super")) {
    location.href = destino;
    return AV.esperarPorSiempre();
  }
  ADMIN.usuario = usuario;
  ADMIN.esSuper = usuario.tipo === "super";
  dibujarMenuAdmin(usuario);
});

// Abre una ventana (<dialog>) borrando los mensajes de error que tuviera de la vez anterior.
ADMIN.abrirModal = function (modal) {
  modal.querySelectorAll(".campo__error").forEach((e) => (e.textContent = ""));
  modal.querySelectorAll(".campo--invalido").forEach((c) => c.classList.remove("campo--invalido"));
  modal.showModal();
};

// Pide confirmación con una ventana propia (sin alert/confirm del navegador).
// Uso: if (await ADMIN.confirmar("¿Dar de baja a Ana?", "Ya no podrá entrar.", "Dar de baja")) { ... }
ADMIN.confirmar = function (titulo, texto, textoBoton = "Confirmar", peligro = true) {
  let modal = document.querySelector("#modal-confirmar");
  if (!modal) {
    modal = document.createElement("dialog");
    modal.className = "modal";
    modal.id = "modal-confirmar";
    modal.innerHTML = `
      <form method="dialog">
        <h2 id="confirmar-titulo"></h2>
        <p id="confirmar-texto"></p>
        <div class="modal__acciones">
          <button class="btn btn--secundario" value="cancelar">Cancelar</button>
          <button class="btn" value="si" id="confirmar-si"></button>
        </div>
      </form>`;
    document.body.append(modal);
  }
  modal.querySelector("#confirmar-titulo").textContent = titulo;
  modal.querySelector("#confirmar-texto").textContent = texto;
  const si = modal.querySelector("#confirmar-si");
  si.textContent = textoBoton;
  si.className = "btn " + (peligro ? "btn--peligro" : "btn--primario");
  modal.returnValue = "";
  modal.showModal();
  return new Promise((resolver) => modal.addEventListener("close", () => resolver(modal.returnValue === "si"), { once: true }));
};

// Los botones con data-cerrar cierran la ventana en la que están.
document.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-cerrar]");
  if (boton) boton.closest("dialog").close();
});
