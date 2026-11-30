// Resumen del administrador: entregas de hoy, pendientes e impacto de la comunidad.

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
  document.querySelector("#n-propuestas").textContent = AV.numero(r.propuestasPendientes);
  document.querySelector("#n-canjes").textContent = AV.numero(r.canjesPorEntregar);
  document.querySelector("#n-usuarios").textContent = AV.numero(r.usuarios);
  document.querySelector("#n-kg").textContent = AV.numero(r.kgTotal);
  document.querySelector("#n-puntos").textContent = AV.numero(r.puntosOtorgados);

  document.querySelector("#ultimas").innerHTML = r.ultimas.map((e) => `
    <tr>
      <td>${AV.fecha(e.fecha)}</td>
      <td>${AV.esc(e.usuario)}</td>
      <td>${AV.esc(e.material)}</td>
      <td class="numero">${AV.numero(e.kg)}</td>
      <td class="numero puntos-mas">+${AV.numero(e.puntos)}</td>
    </tr>`).join("") || `<tr><td colspan="5" class="vacio">Aún no hay entregas registradas.</td></tr>`;
});
