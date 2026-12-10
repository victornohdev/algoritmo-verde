// Campañas (superusuario): publicar directamente, editar, eliminar, y aprobar o
// rechazar las propuestas de la comunidad.

ADMIN.listo.then(() => {

  let datos = { hoy: AV.hoyISO(), campanias: [] };
  let elegida = null;

  async function cargar() {
    try {
      datos = await AV.api("GET", "/api/super/campanias");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujarPropuestas();
    dibujarTodas();
  }

  const textoPuntos = (c) => (c.tipo === "Reciclaje" ? `+${c.extra} pts/kg` : `+${c.extra} pts`);
  const etiquetaPuntos = (tipo) => (tipo === "Reciclaje" ? "Eco-Puntos extra por cada kilo entregado" : "Eco-Puntos por participar");

  // ---------- Propuestas ----------
  function dibujarPropuestas() {
    const propuestas = datos.campanias.filter((c) => c.estado === "En revisión").sort((a, b) => a.fecha.localeCompare(b.fecha));
    document.querySelector("#conteo-propuestas").textContent = propuestas.length ? `${propuestas.length} pendiente${propuestas.length === 1 ? "" : "s"}` : "";
    document.querySelector("#lista-propuestas").innerHTML = propuestas.map((c) => `
      <article class="card campania">
        <div>
          <span class="etiqueta">${AV.esc(c.tipo)}</span>
          <h3>${AV.esc(c.titulo)}</h3>
        </div>
        <p class="campania__descripcion">${AV.esc(c.descripcion)}</p>
        <div class="campania__meta">
          <span><i class="fa-solid fa-calendar-days"></i> ${AV.fecha(c.fecha)}</span>
          <span><i class="fa-solid fa-location-dot"></i> ${AV.esc(c.lugar)}</span>
          <span><i class="fa-solid fa-user"></i> Propone ${AV.esc(c.organiza)}</span>
        </div>
        <div class="campania__pie">
          <button class="btn btn--secundario btn--sm" type="button" data-rechazar="${c.id}">Rechazar</button>
          <button class="btn btn--primario btn--sm" type="button" data-aprobar="${c.id}">Aprobar</button>
        </div>
      </article>`).join("") || `<p class="vacio">No hay propuestas por revisar.</p>`;
  }

  document.querySelector("#lista-propuestas").addEventListener("click", (evento) => {
    const aprobar = evento.target.closest("[data-aprobar]");
    const rechazar = evento.target.closest("[data-rechazar]");
    if (aprobar) abrirAprobar(Number(aprobar.dataset.aprobar));
    if (rechazar) abrirRechazar(Number(rechazar.dataset.rechazar));
  });

  // ---------- Todas ----------
  function dibujarTodas() {
    document.querySelector("#todas-campanias").innerHTML = datos.campanias.map((c) => `
      <tr>
        <td>${AV.fecha(c.fecha)}${c.hora ? `<div class="nota">${c.hora} h</div>` : ""}</td>
        <td><strong>${AV.esc(c.titulo)}</strong><div class="nota">${AV.esc(c.lugar)}</div></td>
        <td>${AV.esc(c.tipo)}</td>
        <td>${AV.esc(c.organiza)}</td>
        <td class="numero">${c.inscritos}${c.cupo ? " / " + c.cupo : ""}</td>
        <td class="numero">${c.estado === "Aprobada" ? textoPuntos(c) : "—"}</td>
        <td>${c.estado === "Aprobada" && c.fecha < datos.hoy ? AV.etiquetaEstado("Finalizada") : AV.etiquetaEstado(c.estado)}
            ${c.motivo ? `<div class="nota">${AV.esc(c.motivo)}</div>` : ""}</td>
        <td class="numero"><div class="acciones-fila">
          ${c.estado === "Rechazada" ? "" : `<button class="btn btn--secundario btn--sm" type="button" data-editar="${c.id}">Editar</button>`}
          <button class="btn btn--peligro btn--sm" type="button" data-eliminar="${c.id}">Eliminar</button>
        </div></td>
      </tr>`).join("") || `<tr><td colspan="8" class="vacio">Aún no hay campañas.</td></tr>`;
  }

  document.querySelector("#todas-campanias").addEventListener("click", async (evento) => {
    const editar = evento.target.closest("[data-editar]");
    const eliminar = evento.target.closest("[data-eliminar]");
    if (editar) abrirCampania(datos.campanias.find((c) => c.id === Number(editar.dataset.editar)));
    if (eliminar) {
      const c = datos.campanias.find((x) => x.id === Number(eliminar.dataset.eliminar));
      const aviso = c.inscritos ? ` Se cancelarán ${c.inscritos} inscripciones.` : "";
      if (!(await ADMIN.confirmar("¿Eliminar esta campaña?", `“${c.titulo}” se borrará.${aviso} Los puntos que ya dio se quedan en las billeteras.`, "Eliminar"))) return;
      try {
        await AV.api("DELETE", `/api/super/campanias/${c.id}`);
        mostrarAviso(`“${c.titulo}” eliminada.`);
        cargar();
      } catch (error) {
        mostrarAviso(error.message, "error");
      }
    }
  });

  // ---------- Ventana: nueva o editar campaña ----------
  const modalCampania = document.querySelector("#modal-campania");
  const formCampania = document.querySelector("#formulario-campania");

  // Los tipos de campaña salen de la tabla tipos_campania de la base de datos.
  AV.catalogos()
    .then(({ tiposCampania }) => AV.llenarSelect(formCampania.tipo, tiposCampania.map((t) => [t, t])))
    .catch((error) => mostrarAviso(error.message, "error"));

  formCampania.tipo.addEventListener("change", () => {
    document.querySelector("#etiqueta-extra").textContent = etiquetaPuntos(formCampania.tipo.value);
  });

  function abrirCampania(c) {
    elegida = c || null;
    limpiarCampania();
    document.querySelector("#modal-campania-titulo").textContent = c ? "Editar campaña" : "Nueva campaña";
    document.querySelector("#campania-detalle").textContent = c
      ? (c.inscritos ? `Tiene ${c.inscritos} inscritos.` : "")
      : "Se publica de inmediato, sin pasar por revisión.";
    formCampania.querySelector("[type=submit]").textContent = c ? "Guardar cambios" : "Publicar";
    formCampania.fecha.min = c ? "" : datos.hoy;
    formCampania.hora.value = "09:00";
    formCampania.extra.value = 30;
    if (c) {
      for (const campo of ["titulo", "tipo", "lugar", "fecha", "descripcion"]) formCampania[campo].value = c[campo];
      formCampania.hora.value = c.hora || "09:00";
      formCampania.cupo.value = c.cupo ?? "";
      formCampania.extra.value = c.extra;
    }
    document.querySelector("#etiqueta-extra").textContent = etiquetaPuntos(formCampania.tipo.value);
    ADMIN.abrirModal(modalCampania);
  }

  document.querySelector("#boton-nueva-campania").addEventListener("click", () => abrirCampania(null));

  const limpiarCampania = activarValidacion(formCampania, {
    titulo: (v) => (v.trim().length < 5 ? "Escribe el nombre (mínimo 5 caracteres)." : ""),
    tipo: (v) => (v ? "" : "Elige el tipo."),
    lugar: (v) => (v.trim().length < 3 ? "Escribe dónde será." : ""),
    fecha(v) {
      if (!v) return "Elige la fecha.";
      if (!elegida && v < datos.hoy) return "La fecha no puede ser pasada.";
      return "";
    },
    hora: (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? "" : "Escribe la hora."),
    cupo(v) {
      if (v === "") return "";
      const n = Number(v);
      if (!(Number.isInteger(n) && n >= 1 && n <= 1000)) return "Entre 1 y 1000, o vacío.";
      if (elegida && n < elegida.inscritos) return `Ya hay ${elegida.inscritos} inscritos.`;
      return "";
    },
    extra: (v) => (v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 500 ? "" : "Entre 0 y 500."),
    descripcion: (v) => (v.trim().length < 20 ? "Describe la campaña (mínimo 20 caracteres)." : ""),
  }, async (valores) => {
    const boton = formCampania.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api(elegida ? "PUT" : "POST", elegida ? `/api/super/campanias/${elegida.id}` : "/api/super/campanias", valores);
      modalCampania.close();
      mostrarAviso(elegida ? `“${valores.titulo}” actualizada.` : `“${valores.titulo}” publicada.`);
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formCampania, error);
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Aprobar propuesta ----------
  const modalAprobar = document.querySelector("#modal-aprobar");
  const formAprobar = document.querySelector("#formulario-aprobar");

  function abrirAprobar(id) {
    elegida = datos.campanias.find((c) => c.id === id);
    limpiarAprobar();
    document.querySelector("#aprobar-detalle").textContent = `${elegida.titulo} · ${AV.fecha(elegida.fecha)} · ${elegida.lugar}`;
    document.querySelector("#etiqueta-extra-aprobar").textContent = etiquetaPuntos(elegida.tipo);
    formAprobar.hora.value = "09:00";
    formAprobar.extra.value = elegida.tipo === "Reciclaje" ? 5 : 30;
    ADMIN.abrirModal(modalAprobar);
  }

  const limpiarAprobar = activarValidacion(formAprobar, {
    hora: (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? "" : "Escribe la hora."),
    cupo: (v) => (v === "" || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 1000) ? "" : "Entre 1 y 1000, o vacío."),
    extra: (v) => (v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 500 ? "" : "Entre 0 y 500."),
  }, async (valores) => {
    const boton = formAprobar.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", `/api/super/campanias/${elegida.id}/aprobar`, valores);
      modalAprobar.close();
      mostrarAviso(`“${elegida.titulo}” ya está publicada.`);
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formAprobar, error);
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Rechazar propuesta ----------
  const modalRechazar = document.querySelector("#modal-rechazar");
  const formRechazar = document.querySelector("#formulario-rechazar");

  function abrirRechazar(id) {
    elegida = datos.campanias.find((c) => c.id === id);
    limpiarRechazar();
    document.querySelector("#rechazar-detalle").textContent = `${elegida.titulo}, propuesta por ${elegida.organiza}.`;
    ADMIN.abrirModal(modalRechazar);
  }

  const limpiarRechazar = activarValidacion(formRechazar, {
    motivo: (v) => (v.trim().length < 5 ? "Explica el motivo (mínimo 5 caracteres)." : ""),
  }, async (valores) => {
    const boton = formRechazar.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", `/api/super/campanias/${elegida.id}/rechazar`, valores);
      modalRechazar.close();
      mostrarAviso("Propuesta rechazada.");
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formRechazar, error);
    } finally {
      boton.disabled = false;
    }
  });

  cargar();
});
