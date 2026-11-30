// Menú lateral del panel del administrador (mismo diseño que el del usuario).
// Antes de dibujar nada revisa que haya sesión de administrador; si no, manda al login.
// Cada página espera con:  ADMIN.listo.then(() => { ... });

const MENU_ADMIN = [
  { pagina: "inicio",    href: "inicio.html",    icono: "fa-gauge",          texto: "Resumen" },
  { pagina: "entregas",  href: "entregas.html",  icono: "fa-scale-balanced", texto: "Registrar entregas" },
  { pagina: "campanias", href: "campanias.html", icono: "fa-calendar-days",  texto: "Campañas" },
  { pagina: "canjes",    href: "canjes.html",    icono: "fa-gift",           texto: "Canjes" },
  { pagina: "usuarios",  href: "usuarios.html",  icono: "fa-users",          texto: "Usuarios y puntos" },
];

const ADMIN = {};

function dibujarMenuAdmin(nombre) {
  const actual = document.body.dataset.pagina;

  const enlaces = MENU_ADMIN.map((item) => `
    <li>
      <a class="sidebar__enlace${item.pagina === actual ? " activo" : ""}" href="${item.href}" title="${item.texto}"${item.pagina === actual ? ' aria-current="page"' : ""}>
        <i class="fa-solid ${item.icono}" aria-hidden="true"></i> <span class="sidebar__texto">${item.texto}</span>
      </a>
    </li>`).join("");

  document.querySelector("#sidebar").innerHTML = `
    <div class="sidebar__cabecera">
      <a class="sidebar__marca" href="inicio.html" aria-label="Algoritmo Verde, ir al inicio">
        <span class="logo-hoja sidebar__logo" aria-hidden="true"></span>
        <span class="sidebar__nombre">Algoritmo<b>Verde</b></span>
      </a>
      <button class="sidebar__plegar" type="button" id="plegar-menu" aria-controls="sidebar"></button>
    </div>

    <nav aria-label="Panel del administrador">
      <ul class="sidebar__menu">${enlaces}</ul>
    </nav>

    <div class="sidebar__pie">
      <div class="sidebar__usuario">
        <span class="avatar">${AV.esc(AV.iniciales(nombre))}</span>
        <span>
          <strong>${AV.esc(nombre)}</strong>
          <small>Administrador</small>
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
  if (usuario.tipo !== "admin") {
    location.href = destino;   // un usuario normal se va a su área
    return AV.esperarPorSiempre();
  }
  ADMIN.usuario = usuario;
  dibujarMenuAdmin(usuario.nombre);
});

// Abre una ventana (<dialog>) borrando los mensajes de error que tuviera de la vez anterior.
// La usan las páginas para aprobar, rechazar, ajustar puntos, etc.
ADMIN.abrirModal = function (modal) {
  modal.querySelectorAll(".campo__error").forEach((e) => (e.textContent = ""));
  modal.querySelectorAll(".campo--invalido").forEach((c) => c.classList.remove("campo--invalido"));
  modal.showModal();
};

// Los botones con data-cerrar cierran la ventana en la que están.
document.addEventListener("click", (evento) => {
  const boton = evento.target.closest("[data-cerrar]");
  if (boton) boton.closest("dialog").close();
});
