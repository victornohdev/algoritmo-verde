// Billetera de Eco-Puntos: saldo, catálogo de canje, movimientos y canjes.
// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  let filtroMovimientos = "todos";
  let recompensaPorCanjear = null;
  const modal = document.querySelector("#modal-canje");

  // ---------- Resumen ----------
  function dibujarResumen() {
    const movimientos = AV.leer("movimientos");
    const ganados = movimientos.filter((m) => m.puntos > 0).reduce((t, m) => t + m.puntos, 0);
    const canjeados = movimientos.filter((m) => m.puntos < 0).reduce((t, m) => t - m.puntos, 0);
    const porRecoger = AV.leer("canjes").filter((c) => c.estado === "Por recoger").length;

    document.querySelector("#total-ganados").textContent = AV.numero(ganados);
    document.querySelector("#total-canjeados").textContent = AV.numero(canjeados);
    document.querySelector("#total-por-recoger").textContent = AV.numero(porRecoger);
    actualizarSaldo();
  }

  // ---------- Catálogo (con filtro por categoría) ----------
  let categoriaFiltro = 0;   // 0 = todas
  const nombreCategoria = (id) => (AV.CATEGORIAS.find((c) => c.id === id) || { nombre: "" }).nombre;

  const filtrosCategorias = document.querySelector("#filtros-categorias");
  filtrosCategorias.innerHTML = `<button class="filtro activo" type="button" data-categoria="0">Todas</button>` +
    AV.CATEGORIAS.map((c) => `
      <button class="filtro" type="button" data-categoria="${c.id}">
        <i class="fa-solid ${c.icono}" aria-hidden="true"></i> ${AV.esc(c.nombre)}
      </button>`).join("");

  filtrosCategorias.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-categoria]");
    if (!boton) return;
    categoriaFiltro = Number(boton.dataset.categoria);
    filtrosCategorias.querySelectorAll(".filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    dibujarCatalogo();
  });

  function dibujarCatalogo() {
    const saldo = AV.saldo();
    const visibles = AV.RECOMPENSAS.filter((r) => !categoriaFiltro || r.categoria === categoriaFiltro);
    document.querySelector("#catalogo").innerHTML = visibles.map((r) => {
      const alcanza = saldo >= r.puntos;
      return `
        <article class="card recompensa">
          ${r.imagen
            ? `<img class="recompensa__imagen" src="../../assets/images/recompensas/${encodeURIComponent(r.imagen)}" alt="" loading="lazy">`
            : `<span class="recompensa__icono"><i class="fa-solid ${r.icono}"></i></span>`}
          <span class="recompensa__categoria">${AV.esc(nombreCategoria(r.categoria))}</span>
          <h3>${AV.esc(r.nombre)}</h3>
          <p>${AV.esc(r.descripcion)}</p>
          <div class="recompensa__pie">
            <span class="recompensa__puntos">${AV.numero(r.puntos)} pts</span>
            ${alcanza
              ? `<button class="btn btn--primario btn--sm" type="button" data-canjear="${r.id}">Canjear</button>`
              : `<span class="recompensa__falta">Te faltan ${AV.numero(r.puntos - saldo)}</span>`}
          </div>
        </article>`;
    }).join("");
  }

  document.querySelector("#catalogo").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-canjear]");
    if (!boton) return;
    recompensaPorCanjear = AV.RECOMPENSAS.find((r) => r.id === Number(boton.dataset.canjear));
    document.querySelector("#modal-canje-texto").textContent =
      `${recompensaPorCanjear.nombre} por ${AV.numero(recompensaPorCanjear.puntos)} Eco-Puntos. ` +
      `Te quedarán ${AV.numero(AV.saldo() - recompensaPorCanjear.puntos)}.`;
    modal.returnValue = ""; // si se cierra con Esc no debe contar como "confirmar"
    modal.showModal();
  });

  modal.addEventListener("close", async () => {
    if (modal.returnValue !== "confirmar" || !recompensaPorCanjear) return;
    const r = recompensaPorCanjear;
    recompensaPorCanjear = null;

    if (AV.saldo() < r.puntos) {
      mostrarAviso("No te alcanzan los Eco-Puntos.", "error");
      return;
    }

    try {
      await AV.api("POST", "/api/canjes", { recompensa: r.id });
      await AV.recargar();
      dibujarTodo();
      mostrarAviso(`Canjeaste “${r.nombre}”. Recógelo en el Centro de acopio TecNM.`);
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
  });

  // ---------- Movimientos ----------
  function dibujarMovimientos() {
    const movimientos = AV.leer("movimientos")
      .filter((m) => filtroMovimientos === "todos" || (filtroMovimientos === "ganados" ? m.puntos > 0 : m.puntos < 0))
      .sort((a, b) => b.fecha.localeCompare(a.fecha));

    document.querySelector("#movimientos").innerHTML = movimientos.map((m) => `
      <tr>
        <td>${AV.fecha(m.fecha)}</td>
        <td>${AV.esc(m.concepto)}</td>
        <td class="numero ${m.puntos > 0 ? "puntos-mas" : "puntos-menos"}">${m.puntos > 0 ? "+" : "−"}${AV.numero(Math.abs(m.puntos))}</td>
      </tr>`).join("") || `<tr><td colspan="3" class="vacio">No hay movimientos.</td></tr>`;
  }

  document.querySelector("#filtros-movimientos").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-filtro]");
    if (!boton) return;
    filtroMovimientos = boton.dataset.filtro;
    document.querySelectorAll("#filtros-movimientos .filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    dibujarMovimientos();
  });

  // ---------- Canjes ----------
  function dibujarCanjes() {
    document.querySelector("#mis-canjes").innerHTML = AV.leer("canjes").map((c) => {
      // Si la recompensa ya no está en el catálogo, se muestra con datos genéricos.
      const r = AV.RECOMPENSAS.find((x) => x.id === c.recompensa) || { nombre: "Recompensa", icono: "fa-gift" };
      return `
        <li>
          <span class="recompensa__icono"><i class="fa-solid ${r.icono}"></i></span>
          <span class="lista-filas__texto">
            <strong>${AV.esc(r.nombre)}</strong>
            <small>${AV.fecha(c.fecha)} · ${AV.numero(c.puntos)} pts</small>
          </span>
          ${AV.etiquetaEstado(c.estado)}
        </li>`;
    }).join("") || `<li class="vacio">Aún no canjeas ninguna recompensa.</li>`;
  }

  function dibujarTodo() {
    dibujarResumen();
    dibujarCatalogo();
    dibujarMovimientos();
    dibujarCanjes();
  }

  dibujarTodo();

});
