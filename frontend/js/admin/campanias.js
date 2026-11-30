// Campañas: aprobar o rechazar propuestas, confirmar asistencia (da los puntos
// de participación) y ver todas las campañas.

ADMIN.listo.then(() => {

  let datos = { hoy: AV.hoyISO(), campanias: [] };
  let elegida = null;

  async function cargar() {
    try {
      datos = await AV.api("GET", "/api/admin/campanias");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujarPropuestas();
    dibujarAsistencia();
    dibujarTodas();
  }

  const textoPuntos = (c) => (c.tipo === "Reciclaje" ? `+${c.extra} pts/kg` : `+${c.extra} pts`);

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

  // ---------- Aprobar ----------
  const modalAprobar = document.querySelector("#modal-aprobar");
  const formAprobar = document.querySelector("#formulario-aprobar");

  function abrirAprobar(id) {
    elegida = datos.campanias.find((c) => c.id === id);
    document.querySelector("#aprobar-detalle").textContent = `${elegida.titulo} · ${AV.fecha(elegida.fecha)} · ${elegida.lugar}`;
    document.querySelector("#etiqueta-extra").textContent = elegida.tipo === "Reciclaje"
      ? "Eco-Puntos extra por cada kilo entregado"
      : "Eco-Puntos por participar";
    limpiarAprobar();
    formAprobar.hora.value = "09:00";
    formAprobar.extra.value = elegida.tipo === "Reciclaje" ? 5 : 30;
    ADMIN.abrirModal(modalAprobar);
  }

  const limpiarAprobar = activarValidacion(formAprobar, {
    hora(valor) {
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(valor) ? "" : "Escribe la hora.";
    },
    cupo(valor) {
      if (valor === "") return "";
      const n = Number(valor);
      return Number.isInteger(n) && n >= 1 && n <= 1000 ? "" : "Entre 1 y 1000, o vacío.";
    },
    extra(valor) {
      const n = Number(valor);
      return valor !== "" && Number.isInteger(n) && n >= 0 && n <= 500 ? "" : "Escribe un número entre 0 y 500.";
    },
  }, async (valores) => {
    const boton = formAprobar.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", `/api/admin/campanias/${elegida.id}/aprobar`, valores);
      modalAprobar.close();
      mostrarAviso(`“${elegida.titulo}” ya está publicada.`);
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formAprobar, error);
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Rechazar ----------
  const modalRechazar = document.querySelector("#modal-rechazar");
  const formRechazar = document.querySelector("#formulario-rechazar");

  function abrirRechazar(id) {
    elegida = datos.campanias.find((c) => c.id === id);
    document.querySelector("#rechazar-detalle").textContent = `${elegida.titulo}, propuesta por ${elegida.organiza}.`;
    limpiarRechazar();
    ADMIN.abrirModal(modalRechazar);
  }

  const limpiarRechazar = activarValidacion(formRechazar, {
    motivo(valor) {
      return valor.trim().length < 5 ? "Explica el motivo (mínimo 5 caracteres)." : "";
    },
  }, async (valores) => {
    const boton = formRechazar.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", `/api/admin/campanias/${elegida.id}/rechazar`, valores);
      modalRechazar.close();
      mostrarAviso("Propuesta rechazada.");
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formRechazar, error);
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Asistencia ----------
  function dibujarAsistencia() {
    const pasadas = datos.campanias
      .filter((c) => c.estado === "Aprobada" && c.tipo !== "Reciclaje" && c.fecha <= datos.hoy && c.asistentes.length)
      .sort((a, b) => b.fecha.localeCompare(a.fecha));

    document.querySelector("#lista-asistencia").innerHTML = pasadas.map((c) => {
      const pendientes = c.asistentes.filter((a) => !a.asistio).length;
      return `
        <div class="asistencia">
          <h3>${AV.esc(c.titulo)}</h3>
          <small>${AV.fecha(c.fecha)} · ${AV.esc(c.tipo)} · +${c.extra} pts por participar · ${pendientes ? `${pendientes} por confirmar` : "todo confirmado"}</small>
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
      </tr>`).join("") || `<tr><td colspan="7" class="vacio">Aún no hay campañas.</td></tr>`;
  }

  cargar();
});
