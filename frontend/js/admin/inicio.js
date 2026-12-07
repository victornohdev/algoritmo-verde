// Resumen de acopio: lo de hoy y lo pendiente (canjes por entregar, asistencias por confirmar).

ADMIN.listo.then(async () => {
  let r;
  try {
    r = await AV.api("GET", "/api/admin/resumen");
  } catch (error) {
    mostrarAviso(error.message, "error");
    return;
  }

  document.querySelector("#n-entregas-hoy").textContent = AV.numero(r.entregasHoy);
  document.querySelector("#n-kg-hoy").textContent = AV.numero(r.kgHoy);
  document.querySelector("#n-mias-hoy").textContent = AV.numero(r.misEntregasHoy);
  document.querySelector("#n-canjes").textContent = AV.numero(r.canjesPorEntregar);
  document.querySelector("#n-asistencias").textContent = AV.numero(r.asistenciasPorConfirmar);

  document.querySelector("#ultimas").innerHTML = r.ultimas.map((e) => `
    <tr class="${e.anulada ? "fila-anulada" : ""}">
      <td>${AV.fecha(e.fecha)}</td>
      <td>${AV.esc(e.usuario)}</td>
      <td>${AV.esc(e.material)}${e.anulada ? " " + AV.etiquetaEstado("Anulada") : ""}</td>
      <td class="numero">${AV.numero(e.kg)}</td>
      <td class="numero ${e.anulada ? "" : "puntos-mas"}">${e.anulada ? "0" : "+" + AV.numero(e.puntos)}</td>
    </tr>`).join("") || `<tr><td colspan="5" class="vacio">Aún no hay entregas registradas.</td></tr>`;
});
