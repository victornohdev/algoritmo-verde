// Mi perfil: datos del usuario, números, medallas y bitácora de actividad.
// Espera a que lleguen los datos del servidor (ver datos.js).
AV.listo.then(() => {

  const formularioPerfil = document.querySelector("#formulario-perfil");
  const datosPerfil = document.querySelector("#datos-perfil");
  const botonEditar = document.querySelector("#boton-editar");

  // ---------- Datos ----------
  function dibujarDatos() {
    const u = AV.leer("usuario");
    document.querySelector("#perfil-avatar").textContent = AV.iniciales(u.nombre);
    document.querySelector("#perfil-nombre").textContent = u.nombre;
    document.querySelector("#perfil-subtitulo").textContent = `${u.ocupacionNombre} · Miembro desde el ${AV.fecha(u.miembroDesde)}`;
    datosPerfil.innerHTML = `
      <dt>Correo</dt><dd>${AV.esc(u.correo)}</dd>
      <dt>Teléfono</dt><dd>${AV.esc(u.telefono)}</dd>
      <dt>Carrera</dt><dd>${u.carrera ? AV.esc(u.carrera) : "Ninguna"}</dd>`;
  }

  function mostrarFormulario(editar) {
    formularioPerfil.hidden = !editar;
    datosPerfil.hidden = editar;
    botonEditar.hidden = editar;
    if (editar) {
      const u = AV.leer("usuario");
      for (const campo of ["nombre", "telefono", "correo"]) formularioPerfil.elements[campo].value = u[campo];
      formularioPerfil.carrera.value = u.carreraId ?? "";
      formularioPerfil.nombre.focus();
    }
  }

  // La lista de carreras sale de la tabla carreras de la base de datos.
  AV.catalogos()
    .then(({ carreras }) => AV.llenarSelect(formularioPerfil.carrera, carreras.map((c) => [c.id, c.nombre])))
    .catch((error) => mostrarAviso(error.message, "error"));

  botonEditar.addEventListener("click", () => mostrarFormulario(true));

  // El teléfono se escribe pegado: se quita al momento todo lo que no sea número.
  formularioPerfil.telefono.addEventListener("input", (evento) => {
    evento.target.value = evento.target.value.replace(/\D/g, "").slice(0, 10);
  });
  document.querySelector("#boton-cancelar").addEventListener("click", () => {
    limpiarPerfil();
    mostrarFormulario(false);
  });

  // Mismas reglas que el registro.
  const limpiarPerfil = activarValidacion(formularioPerfil, {
    nombre(valor) {
      valor = valor.trim();
      if (valor === "") return "Escribe tu nombre completo.";
      if (valor.length < 3) return "El nombre debe tener al menos 3 caracteres.";
      return "";
    },
    telefono(valor) {
      if (valor === "") return "Escribe tu teléfono.";
      if (!/^\d{10}$/.test(valor)) return "El teléfono debe tener 10 dígitos, sin espacios.";
      return "";
    },
    correo(valor) {
      valor = valor.trim();
      if (valor === "") return "Escribe tu correo electrónico.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) return "Escribe un correo válido.";
      return "";
    },
  }, async (datos) => {
    const boton = formularioPerfil.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("PUT", "/api/perfil", datos);
      await AV.recargar();
    } catch (error) {
      AV.mostrarErrorServidor(formularioPerfil, error);
      return;
    } finally {
      boton.disabled = false;
    }

    limpiarPerfil();
    mostrarFormulario(false);
    dibujarDatos();
    dibujarMenu(); // el nombre también aparece en el menú lateral
    actualizarSaldo();
    mostrarAviso("Perfil actualizado.");
  });

  // ---------- Números y medallas ----------
  function dibujarLogros() {
    const entregas = AV.entregasValidas();
    const inscripciones = AV.leer("inscripciones");
    const ideasPropias = AV.leer("ideasPropias");
    const kg = AV.kgReciclados();
    const hoy = AV.hoyISO();

    document.querySelector("#p-kg").textContent = AV.numero(kg);
    document.querySelector("#p-entregas").textContent = entregas.length;
    document.querySelector("#p-campanias").textContent = inscripciones.length;
    document.querySelector("#p-ideas").textContent = ideasPropias.length;

    const participo = AV.CAMPANIAS.some((c) => inscripciones.includes(c.id) && c.fecha < hoy)
      || AV.leer("movimientos").some((m) => m.tipo === "campania");
    const ganadas = {
      primera: entregas.length > 0,
      kg25: kg >= 25,
      campania: participo,
      canje: AV.leer("canjes").length > 0,
      idea: ideasPropias.length > 0,
      kg100: kg >= 100,
    };

    document.querySelector("#medallas").innerHTML = AV.MEDALLAS.map((m) => `
      <div class="medalla${ganadas[m.id] ? "" : " bloqueada"}" title="${ganadas[m.id] ? "Obtenida" : "Pendiente"}">
        <i class="fa-solid ${m.icono}"></i>
        <strong>${m.nombre}</strong>
        <small>${m.descripcion}</small>
      </div>`).join("");

    const total = Object.values(ganadas).filter(Boolean).length;
    document.querySelector("#conteo-medallas").textContent = `${total} de ${AV.MEDALLAS.length}`;
  }

  // ---------- Bitácora: junta la actividad de todas las secciones ----------
  function dibujarBitacora() {
    const eventos = [];

    AV.entregasValidas().forEach((e) => eventos.push({
      fecha: e.fecha, icono: "fa-recycle",
      texto: `Entregaste ${AV.numero(e.kg)} kg de ${e.material === "pet" ? "PET" : AV.MATERIALES[e.material].nombre.toLowerCase()}`,
      detalle: `${AV.nombreLugar(e)} · +${AV.numero(e.puntos)} Eco-Puntos`,
    }));

    AV.leer("movimientos").forEach((m) => {
      if (m.tipo === "canje") eventos.push({ fecha: m.fecha, icono: "fa-gift", texto: m.concepto.replace("Canje · ", "Canjeaste: "), detalle: `${AV.numero(-m.puntos)} Eco-Puntos` });
      if (m.tipo === "campania") eventos.push({ fecha: m.fecha, icono: "fa-calendar-check", texto: m.concepto.replace("Campaña · ", "Participaste en: "), detalle: `+${AV.numero(m.puntos)} Eco-Puntos` });
      if (m.tipo === "bono") eventos.push({ fecha: m.fecha, icono: "fa-leaf", texto: "Te uniste a Algoritmo Verde", detalle: `${m.concepto} · +${AV.numero(m.puntos)}` });
    });

    AV.leer("propuestas").forEach((p) => eventos.push({
      fecha: p.enviada, icono: "fa-flag", texto: `Propusiste la campaña “${p.titulo}”`, detalle: p.estado,
    }));

    const propias = AV.leer("ideasPropias");
    AV.leer("ideas").filter((i) => propias.includes(i.id)).forEach((i) => eventos.push({
      fecha: i.fecha, icono: "fa-lightbulb", texto: `Publicaste la idea “${i.titulo}”`, detalle: i.categoria,
    }));

    eventos.sort((a, b) => b.fecha.localeCompare(a.fecha));

    document.querySelector("#bitacora").innerHTML = eventos.slice(0, 10).map((e) => `
      <li>
        <span class="icono-redondo"><i class="fa-solid ${e.icono}"></i></span>
        <span class="bitacora__texto">
          <strong>${AV.esc(e.texto)}</strong>
          <small>${AV.fecha(e.fecha)} · ${AV.esc(e.detalle)}</small>
        </span>
      </li>`).join("") || `<li class="vacio">Todavía no hay actividad.</li>`;
  }

  dibujarDatos();
  dibujarLogros();
  dibujarBitacora();

});
