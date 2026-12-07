// Registrar entregas: la persona trae su material, el administrador lo pesa, elige
// material y lugar, y al guardar los Eco-Puntos se acreditan en su billetera.

ADMIN.listo.then(async () => {

  const formulario = document.querySelector("#formulario-entrega");
  const selUsuario = formulario.usuario;
  const selMaterial = formulario.material;
  const selLugar = formulario.lugar;
  const buscarUsuario = document.querySelector("#buscar-usuario");

  let opciones;
  try {
    opciones = await AV.api("GET", "/api/admin/entregas/opciones");
  } catch (error) {
    mostrarAviso(error.message, "error");
    return;
  }

  // ---------- Listas del formulario ----------
  for (const m of opciones.materiales) selMaterial.add(new Option(`${m.nombre} · ${m.puntos} pts/kg`, m.id));

  selLugar.insertAdjacentHTML("beforeend", `
    <optgroup label="Puntos de acopio">
      ${opciones.puntos.map((p) => `<option value="${p.id}">${AV.esc(p.nombre)}</option>`).join("")}
    </optgroup>
    ${opciones.campanias.length ? `<optgroup label="Campañas de reciclaje">
      ${opciones.campanias.map((c) => `<option value="campania:${c.id}">${AV.esc(c.titulo)} (${AV.fecha(c.fecha)})</option>`).join("")}
    </optgroup>` : ""}`);

  document.querySelector("#tabla-valores").innerHTML = opciones.materiales.map((m) => `
    <li>
      <span class="lista-filas__texto"><strong>${AV.esc(m.nombre)}</strong></span>
      <span class="recompensa__puntos">${m.puntos} pts/kg</span>
    </li>`).join("");

  formulario.fecha.max = opciones.hoy;
  formulario.fecha.value = opciones.hoy;

  // ---------- Buscar persona ----------
  // Filtra la lista por código, nombre o correo. Si solo queda una persona, se elige sola.
  function llenarUsuarios() {
    const texto = buscarUsuario.value.trim().toLowerCase();
    const lista = opciones.usuarios.filter((u) => !texto ||
      u.codigo.toLowerCase().includes(texto) || u.nombre.toLowerCase().includes(texto) || u.correo.includes(texto));

    selUsuario.innerHTML = `<option value="" disabled ${lista.length === 1 ? "" : "selected"}>${lista.length ? `Elige (${lista.length})` : "Nadie coincide"}</option>` +
      lista.map((u) => `<option value="${u.id}">${AV.esc(u.nombre)} · ${u.codigo}</option>`).join("");
    if (lista.length === 1) selUsuario.value = lista[0].id;
  }
  buscarUsuario.addEventListener("input", llenarUsuarios);
  llenarUsuarios();

  // ---------- Cálculo de puntos (el servidor lo vuelve a calcular) ----------
  const campaniaElegida = () => (selLugar.value.startsWith("campania:")
    ? opciones.campanias.find((c) => c.id === Number(selLugar.value.split(":")[1]))
    : null);

  function mostrarEstimado() {
    const material = opciones.materiales.find((m) => m.id === selMaterial.value);
    const kg = parseFloat(formulario.kg.value);
    const detalle = document.querySelector("#detalle-puntos");

    if (!material || !(kg > 0)) {
      document.querySelector("#puntos-estimados").textContent = "0";
      detalle.textContent = "Elige material y peso para calcular los puntos.";
      return;
    }
    const campania = campaniaElegida();
    const porKg = material.puntos + (campania ? campania.extra : 0);
    document.querySelector("#puntos-estimados").textContent = AV.numero(Math.round(porKg * kg));
    detalle.textContent = `${AV.numero(kg)} kg × ${porKg} pts/kg` + (campania ? ` (incluye +${campania.extra} de campaña)` : "");
  }
  ["input", "change"].forEach((evento) => formulario.addEventListener(evento, mostrarEstimado));

  // Al elegir una campaña, la fecha es la de la campaña.
  selLugar.addEventListener("change", () => {
    const campania = campaniaElegida();
    formulario.fecha.value = campania ? campania.fecha : opciones.hoy;
  });

  // ---------- Validación y envío ----------
  const limpiar = activarValidacion(formulario, {
    usuario(valor) {
      return valor ? "" : "Elige a la persona que entregó el material.";
    },
    material(valor) {
      return valor ? "" : "Elige el material.";
    },
    kg(valor) {
      const kg = parseFloat(valor);
      if (valor === "") return "Escribe el peso de la báscula.";
      if (!(kg >= 0.1)) return "El peso mínimo es 0.1 kg.";
      if (kg > 500) return "El peso máximo por entrega es 500 kg.";
      return "";
    },
    lugar(valor) {
      if (!valor) return "Elige dónde se recibió.";
      const punto = opciones.puntos.find((p) => p.id === valor);
      if (punto && selMaterial.value && !punto.materiales.includes(selMaterial.value)) return "Este punto no recibe ese material.";
      return "";
    },
    fecha(valor) {
      if (!valor) return "Elige la fecha.";
      if (valor > opciones.hoy) return "La fecha no puede ser futura.";
      const campania = campaniaElegida();
      if (campania && valor !== campania.fecha) return `La campaña fue el ${AV.fecha(campania.fecha)}.`;
      return "";
    },
  }, async (datos) => {
    const boton = document.querySelector("#registrar-entrega");
    boton.disabled = true;
    try {
      const r = await AV.api("POST", "/api/admin/entregas", datos);
      mostrarAviso(`Entrega registrada: +${AV.numero(r.puntos)} Eco-Puntos para ${r.usuario}.`);

      // Se conservan el lugar y la fecha para registrar a la siguiente persona más rápido.
      const { lugar, fecha } = datos;
      limpiar();
      selLugar.value = lugar;
      formulario.fecha.value = fecha;
      buscarUsuario.value = "";
      llenarUsuarios();
      mostrarEstimado();
      buscarUsuario.focus();
      cargarHistorial();
    } catch (error) {
      AV.mostrarErrorServidor(formulario, error);
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Historial ----------
  const buscarHistorial = document.querySelector("#buscar-historial");
  let espera;

  async function cargarHistorial() {
    let entregas = [];
    try {
      entregas = await AV.api("GET", "/api/admin/entregas?buscar=" + encodeURIComponent(buscarHistorial.value.trim()));
    } catch (error) {
      mostrarAviso(error.message, "error");
    }

    historial = entregas;
    document.querySelector("#lista-entregas").innerHTML = entregas.map((e) => `
      <tr class="${e.anulada ? "fila-anulada" : ""}">
        <td>${AV.fecha(e.fecha)}</td>
        <td><strong>${AV.esc(e.usuario)}</strong><div class="nota">${e.codigo}</div></td>
        <td>${AV.esc(e.material)}${e.anulada ? `<div>${AV.etiquetaEstado("Anulada")} <span class="nota">${AV.esc(e.motivo || "")}</span></div>` : ""}</td>
        <td class="numero">${AV.numero(e.kg)}</td>
        <td>${AV.esc(e.lugar)}</td>
        <td class="numero ${e.anulada ? "" : "puntos-mas"}">${e.anulada ? "0" : "+" + AV.numero(e.puntos)}</td>
        <td class="nota">${AV.esc(e.registro)}</td>
        <td class="numero">${e.puedeAnular ? `<button class="btn btn--secundario btn--sm" type="button" data-anular="${e.id}">Anular</button>` : ""}</td>
      </tr>`).join("") || `<tr><td colspan="8" class="vacio">No hay entregas${buscarHistorial.value ? " que coincidan" : " registradas"}.</td></tr>`;
  }

  // ---------- Anular (errores de captura) ----------
  // El administrador solo puede anular lo que registró hoy; la coordinación, cualquier entrega.
  let historial = [];
  let porAnular = null;
  const modalAnular = document.querySelector("#modal-anular");
  const formAnular = document.querySelector("#formulario-anular");

  document.querySelector("#nota-anular").textContent = ADMIN.esSuper
    ? "Como coordinación puedes anular cualquier entrega. Los puntos se descuentan de la billetera de la persona."
    : "Puedes anular las entregas que registraste hoy, si te equivocaste. Para otras, pide a la coordinación que la anule.";

  document.querySelector("#lista-entregas").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-anular]");
    if (!boton) return;
    porAnular = historial.find((e) => e.id === Number(boton.dataset.anular));
    document.querySelector("#anular-detalle").textContent =
      `${porAnular.usuario} (${porAnular.codigo}) · ${porAnular.material} ${AV.numero(porAnular.kg)} kg. Se le descontarán ${AV.numero(porAnular.puntos)} Eco-Puntos.`;
    limpiarAnular();
    ADMIN.abrirModal(modalAnular);
  });

  const limpiarAnular = activarValidacion(formAnular, {
    motivo(valor) {
      return valor.trim().length < 5 ? "Explica el motivo (mínimo 5 caracteres)." : "";
    },
  }, async (datos) => {
    const boton = formAnular.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      const r = await AV.api("POST", `/api/admin/entregas/${porAnular.id}/anular`, datos);
      modalAnular.close();
      mostrarAviso(`Entrega anulada: se descontaron ${AV.numero(r.puntos)} Eco-Puntos a ${r.usuario}.`);
      cargarHistorial();
    } catch (error) {
      AV.mostrarErrorServidor(formAnular, error);
    } finally {
      boton.disabled = false;
    }
  });

  // Espera a que se deje de escribir para no pedir al servidor en cada tecla.
  buscarHistorial.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(cargarHistorial, 300);
  });

  mostrarEstimado();
  cargarHistorial();
});
