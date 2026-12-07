// Moderación del foro (superusuario): eliminar ideas o comentarios inapropiados.

ADMIN.listo.then(() => {

  let ideas = [];

  async function cargar() {
    try {
      ideas = await AV.api("GET", "/api/super/foro");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujar();
  }

  function dibujar() {
    document.querySelector("#lista-ideas").innerHTML = ideas.map((idea) => `
      <article class="card idea">
        <div class="idea__cabecera">
          <div class="idea__cuerpo">
            <span class="etiqueta">${AV.esc(idea.categoria)}</span>
            <h3>${AV.esc(idea.titulo)}</h3>
            <p>${AV.esc(idea.descripcion)}</p>
            <div class="idea__meta">
              <span><i class="fa-solid fa-user"></i> ${AV.esc(idea.autor)}</span>
              <span><i class="fa-solid fa-calendar-days"></i> ${AV.fecha(idea.fecha)}</span>
              <span><i class="fa-solid fa-thumbs-up"></i> ${AV.numero(idea.votos)} votos</span>
              <span><i class="fa-solid fa-comment"></i> ${idea.comentarios.length} comentario${idea.comentarios.length === 1 ? "" : "s"}</span>
            </div>
          </div>
          <button class="btn btn--peligro btn--sm" type="button" data-idea="${idea.id}">Eliminar idea</button>
        </div>
        ${idea.comentarios.length ? `<div>${idea.comentarios.map((c) => `
          <div class="moderar-comentario">
            <div>
              <strong>${AV.esc(c.autor)}</strong> <small class="nota">${AV.fecha(c.fecha)}</small>
              <p>${AV.esc(c.texto)}</p>
            </div>
            <button class="btn btn--secundario btn--sm" type="button" data-comentario="${c.id}">Eliminar</button>
          </div>`).join("")}</div>` : ""}
      </article>`).join("") || `<p class="card vacio">El foro no tiene ideas.</p>`;
  }

  document.querySelector("#lista-ideas").addEventListener("click", async (evento) => {
    const botonIdea = evento.target.closest("[data-idea]");
    const botonComentario = evento.target.closest("[data-comentario]");

    if (botonIdea) {
      const idea = ideas.find((i) => i.id === Number(botonIdea.dataset.idea));
      if (!(await ADMIN.confirmar("¿Eliminar esta idea?", `“${idea.titulo}” de ${idea.autor} se borrará junto con sus ${idea.votos} votos y ${idea.comentarios.length} comentarios.`, "Eliminar idea"))) return;
      eliminar(`/api/super/ideas/${idea.id}`, "Idea eliminada.");
    }
    if (botonComentario) {
      if (!(await ADMIN.confirmar("¿Eliminar este comentario?", "Se borrará del foro.", "Eliminar"))) return;
      eliminar(`/api/super/comentarios/${botonComentario.dataset.comentario}`, "Comentario eliminado.");
    }
  });

  async function eliminar(url, aviso) {
    try {
      await AV.api("DELETE", url);
      mostrarAviso(aviso);
      cargar();
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
  }

  cargar();
});
