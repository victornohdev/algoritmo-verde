// Bitácora (superusuario): quién hizo qué y cuándo. Busca por persona, acción o detalle.

ADMIN.listo.then(() => {

  const ROL = { admin: "Admin", super: "Coordinación", usuario: "Usuario" };
  const buscar = document.querySelector("#buscar");
  let espera;

  async function cargar() {
    let filas = [];
    try {
      filas = await AV.api("GET", "/api/super/bitacora?buscar=" + encodeURIComponent(buscar.value.trim()));
    } catch (error) {
      mostrarAviso(error.message, "error");
    }

    document.querySelector("#conteo-bitacora").textContent = `· ${filas.length}${filas.length === 300 ? " (las más recientes)" : ""}`;
    document.querySelector("#lista-bitacora").innerHTML = filas.map((b) => `
      <tr>
        <td>${AV.fecha(b.fecha)}<div class="nota">${b.hora} h</div></td>
        <td><strong>${AV.esc(b.quien)}</strong>${b.tipo ? `<div class="nota">${ROL[b.tipo] || ""}</div>` : ""}</td>
        <td>${AV.esc(b.accion)}</td>
        <td>${AV.esc(b.detalle)}</td>
      </tr>`).join("") || `<tr><td colspan="4" class="vacio">No hay acciones${buscar.value ? " que coincidan" : ""}.</td></tr>`;
  }

  // Espera a que se deje de escribir para no pedir al servidor en cada tecla.
  buscar.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(cargar, 300);
  });

  cargar();
});
