// Validación reutilizable para los formularios del área privada.
// Funciona igual que la del registro: el mensaje aparece debajo de cada campo
// (en un <small class="campo__error" id="error-NOMBRE">).
//
// Uso:
//   activarValidacion(formulario, {
//     titulo(valor) { return valor.trim() === "" ? "Escribe un título." : ""; },
//   }, (datos) => { ...qué hacer cuando todo es válido... });
//
// Cada regla recibe (valor, campo) y regresa el mensaje de error o "".
// El formulario no se envía solo: cuando todo es válido se llama a alEnviar
// con los valores, y la página los manda al servidor con AV.api(...).

function activarValidacion(formulario, reglas, alEnviar) {

  function validar(campo) {
    const mensaje = reglas[campo.name](campo.value, campo);
    const error = formulario.querySelector("#error-" + campo.name);

    if (error) error.textContent = mensaje;
    campo.classList.toggle("campo--invalido", mensaje !== "");
    campo.setAttribute("aria-invalid", mensaje !== "");
    return mensaje === "";
  }

  for (const nombre in reglas) {
    const campo = formulario.elements[nombre];
    campo.addEventListener("blur", () => validar(campo));
    campo.addEventListener("input", () => {
      if (campo.classList.contains("campo--invalido")) validar(campo);
    });
    campo.addEventListener("change", () => {
      if (campo.classList.contains("campo--invalido")) validar(campo);
    });
  }

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    let primeroInvalido = null;

    for (const nombre in reglas) {
      const campo = formulario.elements[nombre];
      if (!validar(campo) && !primeroInvalido) primeroInvalido = campo;
    }

    if (primeroInvalido) {
      primeroInvalido.focus();
      return;
    }

    alEnviar(Object.fromEntries(new FormData(formulario)));
  });

  // Para limpiar el formulario y sus mensajes después de guardar.
  return function limpiar() {
    formulario.reset();
    for (const nombre in reglas) {
      const campo = formulario.elements[nombre];
      campo.classList.remove("campo--invalido");
      campo.removeAttribute("aria-invalid");
      const error = formulario.querySelector("#error-" + nombre);
      if (error) error.textContent = "";
    }
  };
}
