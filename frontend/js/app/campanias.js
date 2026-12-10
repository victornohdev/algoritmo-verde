// Campañas: lista con inscripción y propuestas de campaña.
// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  const hoyCampanias = AV.hoyISO();
  let filtroCampanias = "proximas";

  // ---------- Lista de campañas ----------
  function campaniasFiltradas() {
    const inscripciones = AV.leer("inscripciones");
    return AV.CAMPANIAS.filter((c) => {
      if (filtroCampanias === "proximas") return c.fecha >= hoyCampanias;
      if (filtroCampanias === "finalizadas") return c.fecha < hoyCampanias;
      if (filtroCampanias === "mias") return inscripciones.includes(c.id);
      return true;
    }).sort((a, b) => a.fecha.localeCompare(b.fecha));
  }

  function botonCampania(c, inscrito, lleno) {
    if (c.fecha < hoyCampanias) {
      return inscrito ? AV.etiquetaEstado("Participaste") : AV.etiquetaEstado("Finalizada");
    }
    if (inscrito) {
      return `<button class="btn btn--secundario btn--sm" type="button" data-cancelar="${c.id}"><i class="fa-solid fa-check"></i> Inscrito · Cancelar</button>`;
    }
    if (lleno) return `<button class="btn btn--secundario btn--sm" type="button" disabled>Cupo lleno</button>`;
    return `<button class="btn btn--primario btn--sm" type="button" data-inscribir="${c.id}">Inscribirme</button>`;
  }

  function dibujarCampanias() {
    const inscripciones = AV.leer("inscripciones");
    const meses = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

    document.querySelector("#lista-campanias").innerHTML = campaniasFiltradas().map((c) => {
      const inscrito = inscripciones.includes(c.id);
      const total = c.inscritos; // ya incluye al usuario si está inscrito
      const [, mes, dia] = c.fecha.split("-");
      return `
        <article class="card campania${c.fecha < hoyCampanias ? " finalizada" : ""}">
          <div class="campania__cabecera">
            <div class="evento__fecha"><strong>${dia}</strong><span>${meses[Number(mes) - 1]}</span></div>
            <div>
              <span class="etiqueta">${AV.esc(c.tipo)}</span>
              <h3>${AV.esc(c.titulo)}</h3>
            </div>
          </div>
          <p class="campania__descripcion">${AV.esc(c.descripcion)}</p>
          <div class="campania__meta">
            <span><i class="fa-solid fa-clock"></i> ${AV.fecha(c.fecha)} · ${c.hora} h</span>
            <span><i class="fa-solid fa-location-dot"></i> ${AV.esc(c.lugar)}</span>
            <span><i class="fa-solid fa-user"></i> Organiza ${AV.esc(c.organiza)}</span>
            <span><i class="fa-solid fa-coins"></i> ${c.tipo === "Reciclaje" ? `+${c.extra} pts por kg entregado` : `+${c.extra} Eco-Puntos por participar`}</span>
          </div>
          <div class="campania__pie">
            <span class="campania__cupo">${total}${c.cupo !== null ? " / " + c.cupo : ""} inscritos</span>
            ${botonCampania(c, inscrito, c.cupo !== null && total >= c.cupo)}
          </div>
        </article>`;
    }).join("") || `<p class="vacio">No hay campañas en esta categoría.</p>`;
  }

  document.querySelector("#filtros-campanias").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-filtro]");
    if (!boton) return;
    filtroCampanias = boton.dataset.filtro;
    document.querySelectorAll("#filtros-campanias .filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    dibujarCampanias();
  });

  document.querySelector("#lista-campanias").addEventListener("click", async (evento) => {
    const inscribir = evento.target.closest("[data-inscribir]");
    const cancelar = evento.target.closest("[data-cancelar]");
    const boton = inscribir || cancelar;
    if (!boton) return;

    const id = Number(boton.dataset.inscribir || boton.dataset.cancelar);
    const c = AV.CAMPANIAS.find((x) => x.id === id);
    boton.disabled = true;
    try {
      await AV.api(inscribir ? "POST" : "DELETE", `/api/campanias/${id}/inscripcion`);
      await AV.recargar();
      dibujarCampanias();
      mostrarAviso(inscribir ? `Te inscribiste a “${c.titulo}”.` : "Cancelaste tu inscripción.");
    } catch (error) {
      boton.disabled = false;
      mostrarAviso(error.message, "error");
    }
  });

  // ---------- Proponer una campaña ----------
  const formularioPropuesta = document.querySelector("#formulario-propuesta");

  // Los tipos de campaña salen de la tabla tipos_campania de la base de datos.
  AV.catalogos()
    .then(({ tiposCampania }) => AV.llenarSelect(formularioPropuesta.tipo, tiposCampania.map((t) => [t, t])))
    .catch((error) => mostrarAviso(error.message, "error"));
  formularioPropuesta.fecha.min = hoyCampanias;

  const limpiarPropuesta = activarValidacion(formularioPropuesta, {
    titulo(valor) {
      valor = valor.trim();
      if (valor === "") return "Escribe el nombre de la campaña.";
      if (valor.length < 5) return "El nombre debe tener al menos 5 caracteres.";
      return "";
    },
    tipo(valor) {
      return valor === "" ? "Elige el tipo de campaña." : "";
    },
    fecha(valor) {
      if (valor === "") return "Elige una fecha.";
      if (valor <= hoyCampanias) return "La fecha debe ser a partir de mañana.";
      return "";
    },
    lugar(valor) {
      return valor.trim().length < 3 ? "Escribe dónde será." : "";
    },
    descripcion(valor) {
      valor = valor.trim();
      if (valor === "") return "Describe la campaña.";
      if (valor.length < 20) return `Agrega más detalle (mínimo 20 caracteres, llevas ${valor.length}).`;
      return "";
    },
  }, async (datos) => {
    const boton = formularioPropuesta.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", "/api/campanias", datos);
      await AV.recargar();
      limpiarPropuesta();
      dibujarPropuestas();
      mostrarAviso("Propuesta enviada a revisión.");
    } catch (error) {
      AV.mostrarErrorServidor(formularioPropuesta, error);
    } finally {
      boton.disabled = false;
    }
  });

  function dibujarPropuestas() {
    document.querySelector("#mis-propuestas").innerHTML = AV.leer("propuestas").map((p) => `
      <li>
        <span class="icono-redondo"><i class="fa-solid fa-flag"></i></span>
        <span class="lista-filas__texto">
          <strong>${AV.esc(p.titulo)}</strong>
          <small>${AV.esc(p.tipo)} · ${AV.fecha(p.fecha)} · ${AV.esc(p.lugar)}</small>
          ${p.motivo ? `<small>Motivo: ${AV.esc(p.motivo)}</small>` : ""}
        </span>
        ${AV.etiquetaEstado(p.estado)}
      </li>`).join("") || `<li class="vacio">Todavía no has propuesto ninguna campaña.</li>`;
  }

  dibujarCampanias();
  dibujarPropuestas();

});
