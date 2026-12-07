// Mis entregas: código de reciclador, valores por material e historial.
// Las entregas las registra el administrador cuando pesa el material; aquí solo se consultan.

// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  const entregas = AV.leer("entregas");
  const validas = AV.entregasValidas();
  let filtro = "todos";

  document.querySelector("#codigo-reciclador").textContent = AV.leer("usuario").codigo;

  // ---------- Valores por material ----------
  document.querySelector("#tabla-valores").innerHTML = Object.values(AV.MATERIALES).map((m) => `
    <li>
      <span class="icono-redondo"><i class="fa-solid ${m.icono}"></i></span>
      <span class="lista-filas__texto"><strong>${AV.esc(m.nombre)}</strong></span>
      <span class="recompensa__puntos">${m.puntos} pts/kg</span>
    </li>`).join("");

  // ---------- Números ----------
  document.querySelector("#total-entregas").textContent = AV.numero(validas.length);
  document.querySelector("#total-kg").textContent = AV.numero(AV.kgReciclados());
  document.querySelector("#total-puntos").textContent = AV.numero(validas.reduce((t, e) => t + e.puntos, 0));

  // ---------- Filtros por material (solo los que ha entregado) ----------
  const materialesUsados = [...new Set(entregas.map((e) => e.material))];
  const filtros = document.querySelector("#filtros-entregas");
  filtros.innerHTML = `<button class="filtro activo" type="button" data-filtro="todos">Todos</button>` +
    materialesUsados.map((m) => `<button class="filtro" type="button" data-filtro="${m}">${AV.esc(AV.MATERIALES[m].nombre)}</button>`).join("");

  filtros.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-filtro]");
    if (!boton) return;
    filtro = boton.dataset.filtro;
    filtros.querySelectorAll(".filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    dibujarHistorial();
  });

  // ---------- Historial ----------
  function dibujarHistorial() {
    const lista = entregas
      .filter((e) => filtro === "todos" || e.material === filtro)
      .sort((a, b) => b.fecha.localeCompare(a.fecha));

    document.querySelector("#historial").innerHTML = lista.map((e) => `
      <tr class="${e.anulada ? "fila-anulada" : ""}">
        <td>${AV.fecha(e.fecha)}</td>
        <td>${AV.esc(AV.MATERIALES[e.material].nombre)}
          ${e.anulada ? `<div>${AV.etiquetaEstado("Anulada")} <span class="nota">${AV.esc(e.motivo || "")}</span></div>` : ""}</td>
        <td class="numero">${AV.numero(e.kg)}</td>
        <td>${AV.esc(AV.nombreLugar(e))}</td>
        <td class="numero ${e.anulada ? "" : "puntos-mas"}">${e.anulada ? "0" : "+" + AV.numero(e.puntos)}</td>
      </tr>`).join("") ||
      `<tr><td colspan="5" class="vacio">Aún no tienes entregas. Lleva tu material a un <a class="card__enlace" href="acopio.html">punto de acopio</a>.</td></tr>`;
  }

  dibujarHistorial();

});
