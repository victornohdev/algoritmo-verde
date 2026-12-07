// Puntos de acopio (superusuario): crear, editar (ubicación, horario y materiales)
// y activar/desactivar.

ADMIN.listo.then(() => {

  let datos = { puntos: [], materiales: [] };
  let editando = null;

  async function cargar() {
    try {
      datos = await AV.api("GET", "/api/super/acopio");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujar();
  }

  const nombreMaterial = (id) => (datos.materiales.find((m) => m.id === id) || { nombre: id }).nombre;

  function dibujar() {
    document.querySelector("#lista-puntos").innerHTML = datos.puntos.map((p) => `
      <tr class="${p.activo ? "" : "fila-anulada"}">
        <td><strong>${AV.esc(p.nombre)}</strong><div class="nota">${AV.esc(p.direccion)} ·
          <a class="card__enlace" href="https://www.google.com/maps?q=${p.lat},${p.lon}" target="_blank" rel="noopener">ver en el mapa</a></div></td>
        <td>${AV.esc(p.horario)}</td>
        <td><div class="etiquetas">${p.materiales.map((m) => `<span class="estado estado--neutro">${AV.esc(nombreMaterial(m))}</span>`).join("")}</div></td>
        <td class="numero">${AV.numero(p.entregas)}</td>
        <td>${p.activo ? AV.etiquetaEstado("Activo") : AV.etiquetaEstado("Inactivo")}</td>
        <td class="numero"><div class="acciones-fila">
          <button class="btn btn--secundario btn--sm" type="button" data-editar="${p.id}">Editar</button>
          <button class="btn ${p.activo ? "btn--secundario" : "btn--primario"} btn--sm" type="button" data-activo="${p.id}">${p.activo ? "Desactivar" : "Activar"}</button>
        </div></td>
      </tr>`).join("") || `<tr><td colspan="6" class="vacio">Aún no hay puntos de acopio.</td></tr>`;
  }

  document.querySelector("#lista-puntos").addEventListener("click", async (evento) => {
    const editar = evento.target.closest("[data-editar]");
    const activo = evento.target.closest("[data-activo]");
    if (editar) abrir(datos.puntos.find((p) => p.id === editar.dataset.editar));
    if (activo) {
      const p = datos.puntos.find((x) => x.id === activo.dataset.activo);
      if (p.activo && !(await ADMIN.confirmar("¿Desactivar este punto?", `“${p.nombre}” ya no aparecerá para los usuarios ni al registrar entregas. Su historial se conserva.`, "Desactivar"))) return;
      try {
        await AV.api("PUT", `/api/super/acopio/${p.id}/activo`, { activo: !p.activo });
        mostrarAviso(p.activo ? `“${p.nombre}” desactivado.` : `“${p.nombre}” activado.`);
        cargar();
      } catch (error) {
        mostrarAviso(error.message, "error");
      }
    }
  });

  // ---------- Ventana de punto (nuevo o editar) ----------
  const modal = document.querySelector("#modal-punto");
  const formulario = document.querySelector("#formulario-punto");

  // Si se pegan las dos coordenadas juntas ("21.1488, -86.8547") en la latitud, se separan solas.
  formulario.lat.addEventListener("input", () => {
    const partes = formulario.lat.value.split(",").map((t) => t.trim());
    if (partes.length === 2 && partes[1]) {
      formulario.lat.value = partes[0];
      formulario.lon.value = partes[1];
    }
  });

  function abrir(p) {
    editando = p || null;
    limpiar();
    document.querySelector("#modal-punto-titulo").textContent = p ? "Editar punto de acopio" : "Nuevo punto de acopio";
    document.querySelector("#punto-detalle").textContent = p ? `Tiene ${AV.numero(p.entregas)} entregas registradas.` : "";
    document.querySelector("#casillas-materiales").innerHTML = datos.materiales.map((m) => `
      <label><input type="checkbox" value="${m.id}" ${p && p.materiales.includes(m.id) ? "checked" : ""}> ${AV.esc(m.nombre)}</label>`).join("");
    document.querySelector("#error-materiales").textContent = "";
    if (p) {
      formulario.nombre.value = p.nombre;
      formulario.horario.value = p.horario;
      formulario.direccion.value = p.direccion;
      formulario.lat.value = p.lat;
      formulario.lon.value = p.lon;
    }
    ADMIN.abrirModal(modal);
  }

  document.querySelector("#boton-nuevo-punto").addEventListener("click", () => abrir(null));

  const limpiar = activarValidacion(formulario, {
    nombre: (v) => (v.trim().length < 3 ? "Escribe el nombre." : ""),
    horario: (v) => (v.trim().length < 3 ? "Escribe el horario." : ""),
    direccion: (v) => (v.trim().length < 5 ? "Escribe la dirección." : ""),
    lat: (v) => (Number(v) >= 17 && Number(v) <= 22.5 ? "" : "Latitud entre 17 y 22.5 (Quintana Roo)."),
    lon: (v) => (Number(v) >= -90 && Number(v) <= -86 ? "" : "Longitud entre -90 y -86 (Quintana Roo)."),
  }, async (valores) => {
    const materiales = [...formulario.querySelectorAll("#casillas-materiales input:checked")].map((c) => c.value);
    if (!materiales.length) {
      document.querySelector("#error-materiales").textContent = "Elige al menos un material.";
      return;
    }
    const boton = formulario.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api(editando ? "PUT" : "POST", editando ? `/api/super/acopio/${editando.id}` : "/api/super/acopio", { ...valores, materiales });
      modal.close();
      mostrarAviso(editando ? `“${valores.nombre}” actualizado.` : `“${valores.nombre}” agregado.`);
      cargar();
    } catch (error) {
      if (error.campo === "materiales") document.querySelector("#error-materiales").textContent = error.message;
      else AV.mostrarErrorServidor(formulario, error);
    } finally {
      boton.disabled = false;
    }
  });

  cargar();
});
