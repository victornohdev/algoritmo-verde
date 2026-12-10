// Foro de ideas: publicar, votar y comentar.
// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  let ordenIdeas = "votos";
  let categoriaFiltro = "";
  const comentariosAbiertos = new Set();

  // ---------- Listas de categorías (tabla categorias_idea de la base de datos) ----------
  const selectFiltro = document.querySelector("#filtro-categoria");
  const selectCategoria = document.querySelector("#categoria");
  AV.catalogos()
    .then(({ categoriasIdea }) => categoriasIdea.forEach((c) => {
      selectFiltro.add(new Option(c, c));
      selectCategoria.add(new Option(c, c));
    }))
    .catch((error) => mostrarAviso(error.message, "error"));

  // idea.votos ya es el total que calcula el servidor (incluye el voto del usuario).
  function totalVotos(idea) {
    return idea.votos;
  }

  // ---------- Lista de ideas ----------
  function dibujarIdeas() {
    const votos = AV.leer("votos");
    const propias = AV.leer("ideasPropias");
    let ideas = AV.leer("ideas");

    if (categoriaFiltro) ideas = ideas.filter((i) => i.categoria === categoriaFiltro);
    if (ordenIdeas === "mias") ideas = ideas.filter((i) => propias.includes(i.id));

    ideas.sort((a, b) => ordenIdeas === "votos"
      ? totalVotos(b) - totalVotos(a)
      : b.fecha.localeCompare(a.fecha));

    document.querySelector("#lista-ideas").innerHTML = ideas.map((idea) => {
      const votado = votos.includes(idea.id);
      const abierto = comentariosAbiertos.has(idea.id);
      return `
        <article class="card idea">
          <div class="idea__cabecera">
            <button class="voto${votado ? " votado" : ""}" type="button" data-votar="${idea.id}" aria-pressed="${votado}" aria-label="${votado ? "Quitar mi voto" : "Votar"}">
              <i class="fa-solid fa-thumbs-up" aria-hidden="true"></i>
              <span>${AV.numero(totalVotos(idea))}</span>
              <small>${votado ? "Votaste" : "Votar"}</small>
            </button>
            <div class="idea__cuerpo">
              <span class="etiqueta">${AV.esc(idea.categoria)}</span>
              <h3>${AV.esc(idea.titulo)}</h3>
              <p>${AV.esc(idea.descripcion)}</p>
              <div class="idea__meta">
                <span><i class="fa-solid fa-user"></i> ${AV.esc(idea.autor)}</span>
                <span><i class="fa-solid fa-calendar-days"></i> ${AV.fecha(idea.fecha)}</span>
                <button type="button" data-comentarios="${idea.id}" aria-expanded="${abierto}">
                  <i class="fa-solid fa-comment"></i> ${idea.comentarios.length} comentario${idea.comentarios.length === 1 ? "" : "s"}
                </button>
              </div>
            </div>
          </div>
          ${abierto ? dibujarComentarios(idea) : ""}
        </article>`;
    }).join("") || `<p class="card vacio">No hay ideas que coincidan con el filtro.</p>`;

    dibujarIdeaDelMes();
  }

  function dibujarComentarios(idea) {
    const lista = idea.comentarios.map((c) => `
      <div class="comentario">
        <span class="avatar">${AV.esc(AV.iniciales(c.autor))}</span>
        <div>
          <strong>${AV.esc(c.autor)}</strong><small>${AV.fecha(c.fecha)}</small>
          <p>${AV.esc(c.texto)}</p>
        </div>
      </div>`).join("");

    return `
      <div class="comentarios">
        ${lista || `<p class="vacio">Sé la primera persona en comentar.</p>`}
        <form class="comentar" data-idea="${idea.id}" novalidate>
          <div class="campo">
            <div class="campo__control campo__control--sin-icono">
              <input type="text" name="texto" maxlength="300" placeholder="Escribe un comentario" aria-label="Comentario" aria-describedby="error-comentario-${idea.id}">
            </div>
            <small class="campo__error" id="error-comentario-${idea.id}" aria-live="polite"></small>
          </div>
          <button class="btn btn--primario btn--sm" type="submit">Comentar</button>
        </form>
      </div>`;
  }

  function dibujarIdeaDelMes() {
    const mejor = [...AV.leer("ideas")].sort((a, b) => totalVotos(b) - totalVotos(a))[0];
    document.querySelector("#idea-del-mes").innerHTML = mejor ? `
      <h3>${AV.esc(mejor.titulo)}</h3>
      <p>De ${AV.esc(mejor.autor)} · <strong>${AV.numero(totalVotos(mejor))} votos</strong></p>` : "";
  }

  // ---------- Filtros ----------
  document.querySelector("#orden-ideas").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-orden]");
    if (!boton) return;
    ordenIdeas = boton.dataset.orden;
    document.querySelectorAll("#orden-ideas .filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    dibujarIdeas();
  });

  selectFiltro.addEventListener("change", () => {
    categoriaFiltro = selectFiltro.value;
    dibujarIdeas();
  });

  // ---------- Votar y abrir comentarios ----------
  document.querySelector("#lista-ideas").addEventListener("click", (evento) => {
    const votar = evento.target.closest("[data-votar]");
    const abrir = evento.target.closest("[data-comentarios]");

    if (votar) {
      votar.disabled = true;
      AV.api("POST", `/api/ideas/${votar.dataset.votar}/voto`)
        .then(() => AV.recargar())
        .then(dibujarIdeas)
        .catch((error) => {
          votar.disabled = false;
          mostrarAviso(error.message, "error");
        });
    }

    if (abrir) {
      const id = Number(abrir.dataset.comentarios);
      comentariosAbiertos.has(id) ? comentariosAbiertos.delete(id) : comentariosAbiertos.add(id);
      dibujarIdeas();
      if (comentariosAbiertos.has(id)) document.querySelector(`form[data-idea="${id}"] input`).focus();
    }
  });

  // ---------- Comentar ----------
  document.querySelector("#lista-ideas").addEventListener("submit", async (evento) => {
    const form = evento.target.closest(".comentar");
    if (!form) return;
    evento.preventDefault();

    const campo = form.texto;
    const texto = campo.value.trim();
    const error = form.querySelector(".campo__error");
    const mensaje = texto === "" ? "Escribe tu comentario." : texto.length < 3 ? "El comentario es muy corto." : "";

    error.textContent = mensaje;
    campo.classList.toggle("campo--invalido", mensaje !== "");
    if (mensaje) {
      campo.focus();
      return;
    }

    try {
      await AV.api("POST", `/api/ideas/${form.dataset.idea}/comentarios`, { texto });
      await AV.recargar();
      dibujarIdeas();
      mostrarAviso("Comentario publicado.");
    } catch (errorServidor) {
      mostrarAviso(errorServidor.message, "error");
    }
  });

  // ---------- Publicar una idea ----------
  const formularioIdea = document.querySelector("#formulario-idea");

  const limpiarIdea = activarValidacion(formularioIdea, {
    titulo(valor) {
      valor = valor.trim();
      if (valor === "") return "Escribe un título.";
      if (valor.length < 10) return "El título debe tener al menos 10 caracteres.";
      return "";
    },
    categoria(valor) {
      return valor === "" ? "Elige una categoría." : "";
    },
    descripcion(valor) {
      valor = valor.trim();
      if (valor === "") return "Describe tu idea.";
      if (valor.length < 30) return `Agrega más detalle (mínimo 30 caracteres, llevas ${valor.length}).`;
      return "";
    },
  }, async (datos) => {
    const boton = formularioIdea.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", "/api/ideas", datos);
      await AV.recargar();
    } catch (error) {
      AV.mostrarErrorServidor(formularioIdea, error);
      return;
    } finally {
      boton.disabled = false;
    }

    limpiarIdea();
    // Se muestra en "Más recientes" para que la persona vea su idea arriba.
    ordenIdeas = "recientes";
    document.querySelectorAll("#orden-ideas .filtro").forEach((b) => b.classList.toggle("activo", b.dataset.orden === "recientes"));
    dibujarIdeas();
    mostrarAviso("¡Tu idea ya está publicada!");
  });

  dibujarIdeas();

});
