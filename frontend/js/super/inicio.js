// Resumen general (superusuario): cuentas, reciclaje, pendientes, actividad de quienes
// registran entregas y últimas acciones de la bitácora.

ADMIN.listo.then(async () => {
  let r;
  try {
    r = await AV.api("GET", "/api/super/resumen");
  } catch (error) {
    mostrarAviso(error.message, "error");
    return;
  }

  const poner = (id, valor) => (document.querySelector("#" + id).textContent = AV.numero(valor));
  poner("n-usuarios", r.usuarios);
  poner("n-admins", r.administradores);
  poner("n-baja", r.cuentasDeBaja);
  poner("n-entregas", r.entregas);
  poner("n-kg", r.kg);
  poner("n-puntos", r.puntosOtorgados);
  poner("n-propuestas", r.propuestasPendientes);
  poner("n-canjes", r.canjesPorEntregar);
  poner("n-anuladas", r.anuladas);

  const ROL = { admin: "Administrador", super: "Superusuario" };
  document.querySelector("#actividad").innerHTML = r.actividad.map((a) => `
    <tr>
      <td><strong>${AV.esc(a.nombre)}</strong> <span class="estado estado--neutro">${ROL[a.tipo]}</span>${a.activo ? "" : " " + AV.etiquetaEstado("De baja")}</td>
      <td class="numero">${AV.numero(a.entregas)}</td>
      <td class="numero">${AV.numero(a.kg)}</td>
      <td class="numero">${AV.numero(a.puntos)}</td>
      <td class="numero">${a.anuladas ? `<strong>${a.anuladas}</strong>` : "0"}</td>
      <td>${a.ultima ? AV.fecha(a.ultima) : `<span class="nota">Sin entregas</span>`}</td>
    </tr>`).join("") || `<tr><td colspan="6" class="vacio">Aún no hay administradores.</td></tr>`;

  document.querySelector("#acciones").innerHTML = r.acciones.map((b) => `
    <li>
      <span class="icono-redondo"><i class="fa-solid fa-clock-rotate-left"></i></span>
      <span class="lista-filas__texto">
        <strong>${AV.esc(b.accion)}</strong>
        <small>${AV.esc(b.detalle)} · ${AV.esc(b.quien)} · ${AV.fecha(b.fecha.slice(0, 10))}</small>
      </span>
    </li>`).join("") || `<li class="vacio">Aún no hay acciones registradas.</li>`;
});
