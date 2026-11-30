// Usuarios y puntos: lista con saldo y ajuste manual de Eco-Puntos.

ADMIN.listo.then(() => {

  const ROLES = { estudiante: "Estudiante", docente: "Docente", personal: "Personal del plantel", externo: "Persona externa" };
  let usuarios = [];
  let elegido = null;
  const buscar = document.querySelector("#buscar");

  async function cargar() {
    try {
      usuarios = await AV.api("GET", "/api/admin/usuarios");
    } catch (error) {
      mostrarAviso(error.message, "error");
    }
    dibujar();
  }

  function dibujar() {
    const texto = buscar.value.trim().toLowerCase();
    const visibles = usuarios.filter((u) => !texto ||
      u.nombre.toLowerCase().includes(texto) || u.correo.includes(texto) || u.codigo.toLowerCase().includes(texto));
    document.querySelector("#conteo-usuarios").textContent = `· ${visibles.length}`;

    document.querySelector("#lista-usuarios").innerHTML = visibles.map((u) => `
      <tr>
        <td><strong>${AV.esc(u.nombre)}</strong> <span class="estado estado--neutro">${u.codigo}</span><div class="nota">${AV.esc(u.correo)} · ${AV.esc(u.telefono)}</div></td>
        <td>${ROLES[u.rol] || AV.esc(u.rol)}</td>
        <td>${u.carrera ? AV.esc(u.carrera) : `<span class="nota">Sin especificar</span>`}</td>
        <td class="numero">${u.entregas}</td>
        <td class="numero">${AV.numero(u.kg)}</td>
        <td class="numero puntos-mas">${AV.numero(u.saldo)}</td>
        <td class="numero"><button class="btn btn--secundario btn--sm" type="button" data-ajustar="${u.id}">Ajustar puntos</button></td>
      </tr>`).join("") || `<tr><td colspan="7" class="vacio">Ningún usuario coincide con la búsqueda.</td></tr>`;
  }

  buscar.addEventListener("input", dibujar);

  // ---------- Ajuste de puntos ----------
  const modal = document.querySelector("#modal-ajuste");
  const formulario = document.querySelector("#formulario-ajuste");

  document.querySelector("#lista-usuarios").addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-ajustar]");
    if (!boton) return;
    elegido = usuarios.find((u) => u.id === Number(boton.dataset.ajustar));
    document.querySelector("#ajuste-detalle").textContent = `${elegido.nombre} tiene ${AV.numero(elegido.saldo)} Eco-Puntos.`;
    limpiar();
    ADMIN.abrirModal(modal);
  });

  const limpiar = activarValidacion(formulario, {
    puntos(valor) {
      const n = Number(valor);
      if (valor === "" || !Number.isInteger(n) || n === 0) return "Escribe una cantidad entera distinta de 0.";
      if (Math.abs(n) > 5000) return "Máximo 5000 puntos por ajuste.";
      if (elegido && elegido.saldo + n < 0) return `El saldo no puede quedar negativo (tiene ${elegido.saldo}).`;
      return "";
    },
    concepto(valor) {
      return valor.trim().length < 5 ? "Explica el motivo (mínimo 5 caracteres)." : "";
    },
  }, async (valores) => {
    const boton = formulario.querySelector("[type=submit]");
    boton.disabled = true;
    try {
      await AV.api("POST", `/api/admin/usuarios/${elegido.id}/ajuste`, valores);
      modal.close();
      const n = Number(valores.puntos);
      mostrarAviso(`${n > 0 ? "+" : ""}${AV.numero(n)} Eco-Puntos para ${elegido.nombre}.`);
      cargar();
    } catch (error) {
      AV.mostrarErrorServidor(formulario, error);
    } finally {
      boton.disabled = false;
    }
  });

  cargar();
});
