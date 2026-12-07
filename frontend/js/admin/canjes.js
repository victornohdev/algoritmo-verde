// Canjes: recompensas que los usuarios canjearon y falta entregarles.

ADMIN.listo.then(() => {

  let filtro = "Por recoger";

  async function cargar() {
    let canjes = [];
    try {
      canjes = await AV.api("GET", "/api/admin/canjes?estado=" + encodeURIComponent(filtro));
    } catch (error) {
      mostrarAviso(error.message, "error");
    }

    document.querySelector("#titulo-canjes").textContent = filtro === "Por recoger" ? "Por entregar" : "Entregados";
    document.querySelector("#lista-canjes").innerHTML = canjes.map((k) => `
      <tr>
        <td>${AV.fecha(k.fecha)}</td>
        <td><i class="fa-solid ${k.icono}" aria-hidden="true"></i> ${AV.esc(k.recompensa)}</td>
        <td><strong>${AV.esc(k.usuario)}</strong><div class="nota">${k.codigo}</div></td>
        <td><div>${AV.esc(k.correo)}</div><div class="nota">${AV.esc(k.telefono)}</div></td>
        <td class="numero">${AV.numero(k.puntos)}</td>
        <td>${k.estado === "Por recoger"
          ? `<button class="btn btn--primario btn--sm" type="button" data-entregar="${k.id}">Marcar entregado</button>`
          : AV.etiquetaEstado("Entregado") + (k.entregadoEn ? `<div class="nota">${AV.fecha(k.entregadoEn)}</div>` : "")}</td>
      </tr>`).join("") || `<tr><td colspan="6" class="vacio">${filtro === "Por recoger" ? "No hay canjes pendientes de entregar." : "Aún no se ha entregado ningún canje."}</td></tr>`;
  }

  document.querySelector("#filtros-canjes").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-filtro]");
    if (!boton) return;
    filtro = boton.dataset.filtro;
    document.querySelectorAll("#filtros-canjes .filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    cargar();
  });

  document.querySelector("#lista-canjes").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-entregar]");
    if (!boton) return;
    boton.disabled = true;
    try {
      await AV.api("POST", `/api/admin/canjes/${boton.dataset.entregar}/entregar`);
      mostrarAviso("Canje marcado como entregado.");
      cargar();
    } catch (error) {
      boton.disabled = false;
      mostrarAviso(error.message, "error");
    }
  });

  cargar();
});
