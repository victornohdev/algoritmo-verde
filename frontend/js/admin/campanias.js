// Asistencia a campañas: el encargado confirma quién asistió y así recibe sus puntos.
// (Crear, editar, aprobar o eliminar campañas lo hace la coordinación en super/campanias.)

ADMIN.listo.then(() => {

  let datos = { campanias: [] };

  async function cargar() {
    try {
      datos = await AV.api("GET", "/api/admin/campanias");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujar();
  }

  function dibujar() {
    document.querySelector("#lista-asistencia").innerHTML = datos.campanias.map((c) => {
      const pendientes = c.asistentes.filter((a) => !a.asistio).length;
      return `
        <div class="asistencia">
          <h3>${AV.esc(c.titulo)}</h3>
          <small>${AV.fecha(c.fecha)} · ${AV.esc(c.tipo)} · ${AV.esc(c.lugar)} · +${c.extra} pts por participar · ${pendientes ? `${pendientes} por confirmar` : "todo confirmado"}</small>
          <ul class="lista-filas">
            ${c.asistentes.map((a) => `
              <li>
                <span class="avatar">${AV.esc(AV.iniciales(a.nombre))}</span>
                <span class="lista-filas__texto"><strong>${AV.esc(a.nombre)}</strong></span>
                ${a.asistio
                  ? AV.etiquetaEstado("Asistió")
                  : `<button class="btn btn--primario btn--sm" type="button" data-campania="${c.id}" data-usuario="${a.usuarioId}">Confirmar asistencia</button>`}
              </li>`).join("")}
          </ul>
        </div>`;
    }).join("") || `<p class="vacio">No hay campañas pasadas con participantes por confirmar.</p>`;
  }

  document.querySelector("#lista-asistencia").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-usuario]");
    if (!boton) return;
    boton.disabled = true;
    try {
      const r = await AV.api("POST", `/api/admin/campanias/${boton.dataset.campania}/asistencia`, { usuario: Number(boton.dataset.usuario) });
      mostrarAviso(`Asistencia confirmada: +${AV.numero(r.puntos)} Eco-Puntos.`);
      cargar();
    } catch (error) {
      boton.disabled = false;
      mostrarAviso(error.message, "error");
    }
  });

  cargar();
});
