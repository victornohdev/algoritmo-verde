// Cuentas (superusuario): crear, nombrar o quitar administradores, dar de baja o reactivar,
// restablecer contraseñas y ajustar Eco-Puntos. Las cuentas de superusuario y la propia
// no se pueden modificar desde aquí.

ADMIN.listo.then(() => {

  const ROLES = { usuario: "Usuario", admin: "Administrador", super: "Superusuario" };
  let cuentas = [];
  let filtro = "todas";
  let elegida = null;
  const buscar = document.querySelector("#buscar");

  async function cargar() {
    try {
      cuentas = await AV.api("GET", "/api/super/cuentas");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujar();
  }

  function acciones(c) {
    if (c.rol === "super" || c.esYo) return `<span class="nota">${c.esYo ? "Tu cuenta" : "Solo desde la base de datos"}</span>`;
    if (!c.activo) return `<div class="acciones-fila"><button class="btn btn--primario btn--sm" type="button" data-accion="reactivar" data-id="${c.id}">Reactivar</button></div>`;
    return `<div class="acciones-fila">
      ${c.rol === "usuario" ? `<button class="btn btn--secundario btn--sm" type="button" data-accion="ajuste" data-id="${c.id}">Puntos</button>` : ""}
      <button class="btn btn--secundario btn--sm" type="button" data-accion="${c.rol === "admin" ? "quitar-admin" : "hacer-admin"}" data-id="${c.id}">${c.rol === "admin" ? "Quitar admin" : "Hacer admin"}</button>
      <button class="btn btn--secundario btn--sm" type="button" data-accion="clave" data-id="${c.id}">Contraseña</button>
      <button class="btn btn--peligro btn--sm" type="button" data-accion="baja" data-id="${c.id}">Dar de baja</button>
    </div>`;
  }

  function dibujar() {
    const texto = buscar.value.trim().toLowerCase();
    const visibles = cuentas.filter((c) =>
      (filtro === "todas" || (filtro === "baja" ? !c.activo : c.activo && c.rol === filtro)) &&
      (!texto || c.nombre.toLowerCase().includes(texto) || c.correo.includes(texto) || c.codigo.toLowerCase().includes(texto)));

    document.querySelector("#lista-cuentas").innerHTML = visibles.map((c) => `
      <tr class="${c.activo ? "" : "fila-anulada"}">
        <td><strong>${AV.esc(c.nombre)}</strong> <span class="estado estado--neutro">${c.codigo}</span>
          <div class="nota">${AV.esc(c.correo)} · ${AV.esc(c.telefono)}</div></td>
        <td>${ROLES[c.rol]}</td>
        <td class="numero">${c.rol === "usuario" ? AV.numero(c.entregas) : "—"}</td>
        <td class="numero">${c.rol === "usuario" ? AV.numero(c.kg) : "—"}</td>
        <td class="numero">${c.rol === "usuario" ? AV.numero(c.saldo) : "—"}</td>
        <td>${c.activo ? AV.etiquetaEstado("Activa") : AV.etiquetaEstado("De baja")}</td>
        <td class="numero">${acciones(c)}</td>
      </tr>`).join("") || `<tr><td colspan="7" class="vacio">Ninguna cuenta coincide.</td></tr>`;
  }

  buscar.addEventListener("input", dibujar);
  document.querySelector("#filtros-cuentas").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-filtro]");
    if (!boton) return;
    filtro = boton.dataset.filtro;
    document.querySelectorAll("#filtros-cuentas .filtro").forEach((b) => b.classList.toggle("activo", b === boton));
    dibujar();
  });

  // ---------- Acciones de cada fila ----------
  async function cambiar(url, cuerpo, aviso) {
    try {
      await AV.api("PUT", url, cuerpo);
      mostrarAviso(aviso);
      cargar();
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
  }

  document.querySelector("#lista-cuentas").addEventListener("click", async (evento) => {
    const boton = evento.target.closest("[data-accion]");
    if (!boton) return;
    elegida = cuentas.find((c) => c.id === Number(boton.dataset.id));
    const quien = `${elegida.nombre} (${elegida.codigo})`;

    switch (boton.dataset.accion) {
      case "hacer-admin":
        if (await ADMIN.confirmar("¿Nombrar administrador de acopio?", `${quien} podrá registrar entregas, entregar canjes y confirmar asistencias. Su cuenta deja de ser de usuario: ya no podrá reciclar ni canjear con ella (sus puntos se conservan si vuelve a ser usuario).`, "Nombrar administrador", false)) {
          cambiar(`/api/super/cuentas/${elegida.id}/rol`, { rol: "admin" }, `${elegida.nombre} ahora es administrador.`);
        }
        break;
      case "quitar-admin":
        if (await ADMIN.confirmar("¿Quitar de administrador?", `${quien} volverá a ser usuario: podrá reciclar y canjear, y ya no podrá registrar entregas.`, "Quitar administrador")) {
          cambiar(`/api/super/cuentas/${elegida.id}/rol`, { rol: "usuario" }, `${elegida.nombre} ya no es administrador.`);
        }
        break;
      case "baja":
        if (await ADMIN.confirmar("¿Dar de baja esta cuenta?", `${quien} ya no podrá entrar. Su historial se conserva y la puedes reactivar después.`, "Dar de baja")) {
          cambiar(`/api/super/cuentas/${elegida.id}/activo`, { activo: false }, `Cuenta de ${elegida.nombre} dada de baja.`);
        }
        break;
      case "reactivar":
        cambiar(`/api/super/cuentas/${elegida.id}/activo`, { activo: true }, `Cuenta de ${elegida.nombre} reactivada.`);
        break;
      case "ajuste":
        document.querySelector("#ajuste-detalle").textContent = `${quien} tiene ${AV.numero(elegida.saldo)} Eco-Puntos.`;
        limpiarAjuste();
        ADMIN.abrirModal(modalAjuste);
        break;
      case "clave":
        document.querySelector("#clave-detalle").textContent = `Nueva contraseña para ${quien}.`;
        limpiarClave();
        ADMIN.abrirModal(modalClave);
        break;
    }
  });

  // ---------- Formularios (ventanas) ----------
  // Envía el formulario de una ventana y, si sale bien, la cierra y recarga la lista.
  function alEnviar(modal, formulario, metodo, url, aviso) {
    return async (datos) => {
      const boton = formulario.querySelector("[type=submit]");
      boton.disabled = true;
      try {
        const r = await AV.api(metodo, typeof url === "function" ? url() : url, datos);
        modal.close();
        mostrarAviso(typeof aviso === "function" ? aviso(r, datos) : aviso);
        cargar();
      } catch (error) {
        AV.mostrarErrorServidor(formulario, error);
      } finally {
        boton.disabled = false;
      }
    };
  }

  // Nueva cuenta
  const modalCuenta = document.querySelector("#modal-cuenta");
  const formCuenta = document.querySelector("#formulario-cuenta");
  // Ocupaciones y roles salen de sus tablas. Desde aquí solo se crean usuarios y administradores.
  AV.catalogos()
    .then(({ ocupaciones, roles }) => {
      AV.llenarSelect(formCuenta.ocupacion, ocupaciones.map((o) => [o.clave, o.nombre]));
      AV.llenarSelect(formCuenta.rol, roles.filter((r) => r.clave !== "super").map((r) => [r.clave, `${r.nombre}: ${r.descripcion}`]));
    })
    .catch((error) => mostrarAviso(error.message, "error"));
  formCuenta.telefono.addEventListener("input", (e) => (e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10)));
  document.querySelector("#boton-nueva-cuenta").addEventListener("click", () => {
    limpiarCuenta();
    document.querySelector("#cuenta-detalle").textContent = "Las cuentas de usuario reciben 100 Eco-Puntos de bienvenida. Las de administrador no tienen billetera.";
    ADMIN.abrirModal(modalCuenta);
  });
  const limpiarCuenta = activarValidacion(formCuenta, {
    nombre: (v) => (v.trim().length < 3 ? "Escribe el nombre completo." : ""),
    correo: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? "" : "Escribe un correo válido."),
    telefono: (v) => (/^\d{10}$/.test(v) ? "" : "El teléfono debe tener 10 dígitos, sin espacios."),
    ocupacion: (v) => (v ? "" : "Elige una opción."),
    rol: (v) => (v ? "" : "Elige el rol de la cuenta."),
    password: (v) => (v.length < 6 ? "Mínimo 6 caracteres." : ""),
  }, alEnviar(modalCuenta, formCuenta, "POST", "/api/super/cuentas", (r, d) => `Cuenta creada: ${d.nombre} (${r.codigo}).`));

  // Ajuste de puntos
  const modalAjuste = document.querySelector("#modal-ajuste");
  const formAjuste = document.querySelector("#formulario-ajuste");
  const limpiarAjuste = activarValidacion(formAjuste, {
    puntos(valor) {
      const n = Number(valor);
      if (valor === "" || !Number.isInteger(n) || n === 0) return "Escribe una cantidad entera distinta de 0.";
      if (Math.abs(n) > 5000) return "Máximo 5000 puntos por ajuste.";
      if (elegida && elegida.saldo + n < 0) return `El saldo no puede quedar negativo (tiene ${elegida.saldo}).`;
      return "";
    },
    concepto: (v) => (v.trim().length < 5 ? "Explica el motivo (mínimo 5 caracteres)." : ""),
  }, alEnviar(modalAjuste, formAjuste, "POST", () => `/api/super/cuentas/${elegida.id}/ajuste`,
    (r, d) => `${Number(d.puntos) > 0 ? "+" : ""}${AV.numero(Number(d.puntos))} Eco-Puntos para ${elegida.nombre}.`));

  // Restablecer contraseña
  const modalClave = document.querySelector("#modal-clave");
  const formClave = document.querySelector("#formulario-clave");
  const limpiarClave = activarValidacion(formClave, {
    password: (v) => (v.length < 6 ? "Mínimo 6 caracteres." : ""),
  }, alEnviar(modalClave, formClave, "PUT", () => `/api/super/cuentas/${elegida.id}/password`, () => `Contraseña de ${elegida.nombre} restablecida.`));

  cargar();
});
