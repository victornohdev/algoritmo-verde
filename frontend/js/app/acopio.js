// Puntos de acopio: lista filtrable por material y mapa del punto elegido.
// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  let materialFiltro = "todos";
  let puntoElegido = AV.PUNTOS_ACOPIO[0].id;

  // ---------- Filtros ----------
  const filtros = document.querySelector("#filtros-material");
  filtros.innerHTML = `<button class="filtro activo" type="button" data-material="todos">Todos</button>` +
    Object.entries(AV.MATERIALES).map(([clave, m]) =>
      `<button class="filtro" type="button" data-material="${clave}"><i class="fa-solid ${m.icono}"></i> ${m.nombre}</button>`).join("");

  filtros.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-material]");
    if (!boton) return;
    materialFiltro = boton.dataset.material;
    filtros.querySelectorAll(".filtro").forEach((b) => b.classList.toggle("activo", b === boton));

    // Si el punto elegido ya no aparece, se elige el primero de la nueva lista.
    const visibles = puntosVisibles();
    if (visibles.length && !visibles.some((p) => p.id === puntoElegido)) puntoElegido = visibles[0].id;
    dibujarLista();
    dibujarDetalle();
  });

  function puntosVisibles() {
    return AV.PUNTOS_ACOPIO.filter((p) => materialFiltro === "todos" || p.materiales.includes(materialFiltro));
  }

  function etiquetasMateriales(punto) {
    return punto.materiales.map((m) => `<span class="etiqueta">${AV.MATERIALES[m].nombre}</span>`).join("");
  }

  // ---------- Lista ----------
  function dibujarLista() {
    const visibles = puntosVisibles();
    document.querySelector("#conteo-puntos").textContent =
      visibles.length + (visibles.length === 1 ? " punto encontrado" : " puntos encontrados");

    document.querySelector("#lista-acopio").innerHTML = visibles.map((p) => `
      <li>
        <button class="punto-acopio${p.id === puntoElegido ? " activo" : ""}" type="button" data-punto="${p.id}">
          <strong>${AV.esc(p.nombre)}</strong>
          <small><i class="fa-solid fa-location-dot"></i> ${AV.esc(p.direccion)}</small>
          <small><i class="fa-solid fa-clock"></i> ${AV.esc(p.horario)}</small>
          <span class="punto-acopio__materiales">${etiquetasMateriales(p)}</span>
        </button>
      </li>`).join("") || `<li class="vacio">Ningún punto recibe ese material por ahora.</li>`;
  }

  document.querySelector("#lista-acopio").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-punto]");
    if (!boton) return;
    puntoElegido = boton.dataset.punto;
    dibujarLista();
    dibujarDetalle();
  });

  // ---------- Detalle y mapa ----------
  function dibujarDetalle() {
    const detalle = document.querySelector("#detalle-punto");
    const punto = puntosVisibles().find((p) => p.id === puntoElegido);
    detalle.hidden = !punto;
    if (!punto) return;

    document.querySelector("#mapa").src = AV.urlMapa(punto.lat, punto.lon);
    document.querySelector("#detalle-nombre").textContent = punto.nombre;
    document.querySelector("#detalle-direccion").textContent = punto.direccion;
    document.querySelector("#detalle-horario").textContent = punto.horario;
    document.querySelector("#detalle-materiales").innerHTML = etiquetasMateriales(punto);
    document.querySelector("#detalle-como-llegar").href =
      `https://www.google.com/maps/dir/?api=1&destination=${punto.lat},${punto.lon}`;
  }

  dibujarLista();
  dibujarDetalle();

});
