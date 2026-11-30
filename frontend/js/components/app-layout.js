// Menú lateral del área privada.
// Se dibuja con JavaScript para no repetir el mismo HTML en cada página.
// Cada página indica cuál es con <body data-pagina="...">, y ese enlace se marca como activo.

const MENU = [
  { pagina: "inicio",    href: "inicio.html",    icono: "fa-house",             texto: "Inicio" },
  { pagina: "entregas",  href: "entregas.html",  icono: "fa-recycle",           texto: "Mis entregas" },
  { pagina: "acopio",    href: "acopio.html",    icono: "fa-map-location-dot",  texto: "Puntos de acopio" },
  { pagina: "guia",      href: "guia.html",      icono: "fa-book-open",         texto: "Guía de reciclaje" },
  { pagina: "campanias", href: "campanias.html", icono: "fa-calendar-days",     texto: "Campañas" },
  { pagina: "foro",      href: "foro.html",      icono: "fa-lightbulb",         texto: "Foro de ideas" },
  { pagina: "billetera", href: "billetera.html", icono: "fa-wallet",            texto: "Eco-Puntos" },
  { pagina: "perfil",    href: "perfil.html",    icono: "fa-user",              texto: "Mi perfil" },
];

function dibujarMenu() {
  const sidebar = document.querySelector("#sidebar");
  const actual = document.body.dataset.pagina;
  const usuario = AV.leer("usuario");

  const enlaces = MENU.map((item) => `
    <li>
      <a class="sidebar__enlace${item.pagina === actual ? " activo" : ""}" href="${item.href}" title="${item.texto}"${item.pagina === actual ? ' aria-current="page"' : ""}>
        <i class="fa-solid ${item.icono}" aria-hidden="true"></i> <span class="sidebar__texto">${item.texto}</span>
      </a>
    </li>`).join("");

  sidebar.innerHTML = `
    <div class="sidebar__cabecera">
      <a class="sidebar__marca" href="inicio.html" aria-label="Algoritmo Verde, ir al inicio">
        <span class="logo-hoja sidebar__logo" aria-hidden="true"></span>
        <span class="sidebar__nombre">Algoritmo<b>Verde</b></span>
      </a>
      <button class="sidebar__plegar" type="button" id="plegar-menu" aria-controls="sidebar"></button>
    </div>

    <nav aria-label="Área privada">
      <ul class="sidebar__menu">${enlaces}</ul>
    </nav>

    <div class="sidebar__pie">
      <a class="sidebar__usuario" href="perfil.html">
        <span class="avatar">${AV.esc(AV.iniciales(usuario.nombre))}</span>
        <span>
          <strong>${AV.esc(usuario.nombre)}</strong>
          <small><span data-saldo></span> Eco-Puntos</small>
        </span>
      </a>
      <button class="sidebar__salir" type="button" id="cerrar-sesion"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> <span class="sidebar__texto">Cerrar sesión</span></button>
    </div>`;

  document.querySelector("#cerrar-sesion").addEventListener("click", AV.cerrarSesion);
  AV.activarMenuPlegable();
}

// Escribe el saldo actual en todos los elementos con data-saldo.
function actualizarSaldo() {
  const saldo = AV.numero(AV.saldo());
  document.querySelectorAll("[data-saldo]").forEach((el) => (el.textContent = saldo));
}

AV.listo
  .then(() => {
    dibujarMenu();
    actualizarSaldo();
  })
  .catch((error) => {
    // Sin datos la página no puede dibujarse: se avisa en lugar de dejarla en blanco.
    document.querySelector("#contenido").innerHTML =
      `<div class="app-contenido"><p class="card vacio">${AV.esc(error.message)} Recarga la página para intentar de nuevo.</p></div>`;
  });
