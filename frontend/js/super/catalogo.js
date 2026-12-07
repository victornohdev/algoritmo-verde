// Catálogo (superusuario): recompensas (crear, editar, activar/desactivar) y
// puntos por kilo de cada material.

ADMIN.listo.then(() => {

  let datos = { categorias: [], recompensas: [], materiales: [], imagenes: [] };
  let categoriaFiltro = 0;
  let editando = null;   // recompensa que se edita (null = nueva)
  const RUTA_IMAGENES = "../../assets/images/recompensas/";

  async function cargar() {
    try {
      datos = await AV.api("GET", "/api/super/catalogo");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujarFiltros();
    dibujarRecompensas();
    dibujarMateriales();
  }

  const nombreCategoria = (id) => (datos.categorias.find((c) => c.id === id) || { nombre: "" }).nombre;

  // ---------- Recompensas ----------
  function dibujarFiltros() {
    const filtros = document.querySelector("#filtros-categorias");
    filtros.innerHTML = `<button class="filtro${categoriaFiltro ? "" : " activo"}" type="button" data-categoria="0">Todas</button>` +
      datos.categorias.map((c) => `<button class="filtro${categoriaFiltro === c.id ? " activo" : ""}" type="button" data-categoria="${c.id}">${AV.esc(c.nombre)}</button>`).join("");
  }

  function dibujarRecompensas() {
    const lista = datos.recompensas.filter((r) => !categoriaFiltro || r.categoria === categoriaFiltro);
    document.querySelector("#lista-recompensas").innerHTML = lista.map((r) => `
      <tr class="${r.activa ? "" : "fila-anulada"}">
        <td>${r.imagen
          ? `<img class="miniatura" src="${RUTA_IMAGENES}${encodeURIComponent(r.imagen)}" alt="">`
          : `<span class="miniatura miniatura--icono"><i class="fa-solid ${r.icono}"></i></span>`}</td>
        <td><strong>${AV.esc(r.nombre)}</strong><div class="nota">${AV.esc(r.descripcion)}</div></td>
        <td>${AV.esc(nombreCategoria(r.categoria))}</td>
        <td class="numero">${AV.numero(r.puntos)}</td>
        <td class="numero">${AV.numero(r.canjes)}</td>
        <td>${r.activa ? AV.etiquetaEstado("Activa") : AV.etiquetaEstado("Inactiva")}</td>
        <td class="numero"><div class="acciones-fila">
          <button class="btn btn--secundario btn--sm" type="button" data-editar="${r.id}">Editar</button>
          <button class="btn ${r.activa ? "btn--secundario" : "btn--primario"} btn--sm" type="button" data-activa="${r.id}">${r.activa ? "Desactivar" : "Activar"}</button>
        </div></td>
      </tr>`).join("") || `<tr><td colspan="7" class="vacio">No hay recompensas en esta categoría.</td></tr>`;
  }

  document.querySelector("#filtros-categorias").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-categoria]");
    if (!boton) return;
    categoriaFiltro = Number(boton.dataset.categoria);
    dibujarFiltros();
    dibujarRecompensas();
  });

  document.querySelector("#lista-recompensas").addEventListener("click", async (evento) => {
    const editar = evento.target.closest("[data-editar]");
    const activa = evento.target.closest("[data-activa]");
    if (editar) abrirRecompensa(datos.recompensas.find((r) => r.id === Number(editar.dataset.editar)));
    if (activa) {
      const r = datos.recompensas.find((x) => x.id === Number(activa.dataset.activa));
      if (r.activa && !(await ADMIN.confirmar("¿Desactivar esta recompensa?", `“${r.nombre}” ya no aparecerá en el catálogo. Los canjes que ya se hicieron se conservan.`, "Desactivar"))) return;
      try {
        await AV.api("PUT", `/api/super/recompensas/${r.id}/activa`, { activa: !r.activa });
        mostrarAviso(r.activa ? `“${r.nombre}” desactivada.` : `“${r.nombre}” activada.`);
        cargar();
      } catch (error) {
        mostrarAviso(error.message, "error");
      }
    }
  });

  // ---------- Ventana de recompensa (nueva o editar) ----------
  const modal = document.querySelector("#modal-recompensa");
  const formulario = document.querySelector("#formulario-recompensa");
  const vista = document.querySelector("#vista-ilustracion");

  function mostrarVista() {
    vista.hidden = !formulario.imagen.value;
    if (formulario.imagen.value) vista.src = RUTA_IMAGENES + encodeURIComponent(formulario.imagen.value);
  }
  formulario.imagen.addEventListener("change", mostrarVista);

  // Subir una imagen nueva: se sube al elegirla, se agrega a la lista y queda seleccionada.
  const subirImagen = document.querySelector("#subir-imagen");
  const errorSubir = document.querySelector("#error-subir");

  subirImagen.addEventListener("change", async () => {
    const archivo = subirImagen.files[0];
    errorSubir.textContent = "";
    if (!archivo) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(archivo.type)) {
      errorSubir.textContent = "La imagen debe ser PNG, JPG o WebP.";
      subirImagen.value = "";
      return;
    }
    if (archivo.size > 2 * 1024 * 1024) {
      errorSubir.textContent = "La imagen no puede pasar de 2 MB.";
      subirImagen.value = "";
      return;
    }

    const datos_ = new FormData();
    datos_.append("imagen", archivo);
    subirImagen.disabled = true;
    try {
      const r = await AV.api("POST", "/api/super/imagenes", datos_);
      datos.imagenes.push(r.archivo);
      formulario.imagen.add(new Option(r.archivo, r.archivo));
      formulario.imagen.value = r.archivo;
      mostrarVista();
      mostrarAviso("Imagen subida. Guarda la recompensa para usarla.");
    } catch (error) {
      errorSubir.textContent = error.message;
    } finally {
      subirImagen.disabled = false;
      subirImagen.value = "";
    }
  });

  function abrirRecompensa(r) {
    editando = r || null;
    limpiar();
    errorSubir.textContent = "";
    formulario.categoria.innerHTML = `<option value="" disabled ${r ? "" : "selected"}>Elige la categoría</option>` +
      datos.categorias.map((c) => `<option value="${c.id}">${AV.esc(c.nombre)}</option>`).join("");
    formulario.imagen.innerHTML = `<option value="">Sin ilustración (usa el ícono)</option>` +
      datos.imagenes.map((i) => `<option value="${AV.esc(i)}">${AV.esc(i)}</option>`).join("");

    document.querySelector("#modal-recompensa-titulo").textContent = r ? "Editar recompensa" : "Nueva recompensa";
    document.querySelector("#recompensa-detalle").textContent = r
      ? `Se ha canjeado ${AV.numero(r.canjes)} ${r.canjes === 1 ? "vez" : "veces"}. Cambiar los puntos no afecta los canjes anteriores.`
      : "Aparecerá en el catálogo de los usuarios en cuanto la guardes.";
    if (r) {
      formulario.nombre.value = r.nombre;
      formulario.categoria.value = r.categoria;
      formulario.descripcion.value = r.descripcion;
      formulario.puntos.value = r.puntos;
      formulario.imagen.value = r.imagen || "";
    }
    mostrarVista();
    ADMIN.abrirModal(modal);
  }

  document.querySelector("#boton-nueva-recompensa").addEventListener("click", () => abrirRecompensa(null));

  const limpiar = activarValidacion(formulario, {
    nombre: (v) => (v.trim().length < 3 ? "Escribe el nombre (mínimo 3 caracteres)." : ""),
    categoria: (v) => (v ? "" : "Elige la categoría."),
    descripcion: (v) => (v.trim().length < 5 ? "Escribe una descripción corta." : ""),
    puntos(v) {
      const n = Number(v);
      return Number.isInteger(n) && n >= 1 && n <= 10000 ? "" : "Escribe un entero entre 1 y 10,000.";
    },
  }, async (valores) => {
    const boton = formulario.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api(editando ? "PUT" : "POST", editando ? `/api/super/recompensas/${editando.id}` : "/api/super/recompensas", valores);
      modal.close();
      mostrarAviso(editando ? `“${valores.nombre}” actualizada.` : `“${valores.nombre}” agregada al catálogo.`);
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formulario, error);
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Materiales ----------
  function dibujarMateriales() {
    document.querySelector("#lista-materiales").innerHTML = datos.materiales.map((m) => `
      <tr>
        <td>
          <div class="campo__control"><i class="fa-solid ${m.icono}" aria-hidden="true"></i>
            <input type="text" value="${AV.esc(m.nombre)}" maxlength="60" data-nombre="${m.id}" aria-label="Nombre de ${AV.esc(m.nombre)}">
          </div>
        </td>
        <td class="numero" style="width:160px">
          <div class="campo__control campo__control--sin-icono">
            <input type="number" value="${m.puntos}" min="1" max="500" step="1" data-puntos="${m.id}" aria-label="Puntos por kilo de ${AV.esc(m.nombre)}">
          </div>
        </td>
        <td class="numero" style="width:110px"><button class="btn btn--secundario btn--sm" type="button" data-guardar="${m.id}">Guardar</button></td>
      </tr>`).join("");
  }

  document.querySelector("#lista-materiales").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-guardar]");
    if (!boton) return;
    const id = boton.dataset.guardar;
    const nombre = document.querySelector(`[data-nombre="${id}"]`).value;
    const puntos = document.querySelector(`[data-puntos="${id}"]`).value;
    const antes = datos.materiales.find((m) => m.id === id);
    if (Number(puntos) !== antes.puntos &&
        !(await ADMIN.confirmar("¿Cambiar los puntos por kilo?", `${antes.nombre}: de ${antes.puntos} a ${puntos} pts/kg. Aplica a las entregas que se registren desde ahora.`, "Cambiar", false))) return;
    boton.disabled = true;
    try {
      await AV.api("PUT", `/api/super/materiales/${id}`, { nombre, puntos });
      mostrarAviso(`${nombre}: ${puntos} pts/kg.`);
      cargar();
    } catch (error) {
      boton.disabled = false;
      mostrarAviso(error.message, "error");
    }
  });

  cargar();
});
