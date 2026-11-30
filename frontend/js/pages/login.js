// Validación del formulario de inicio de sesión.
// Funciona igual que registro.js: muestra el error debajo de cada campo y,
// si todo está bien, manda los datos a la API (POST /api/auth/login).
// El servidor revisa el correo y la contraseña y dice a dónde entrar.

const formulario = document.querySelector("#formulario-login");
const URL_API = "/api/auth/login";

// Cada regla recibe el valor del campo y regresa el mensaje de error, o "" si está bien.
const reglas = {
  correo(valor) {
    valor = valor.trim();
    if (valor === "") return "Escribe tu correo electrónico.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) return "Escribe un correo válido.";
    return "";
  },
  password(valor) {
    return valor === "" ? "Escribe tu contraseña." : "";
  },
};

// Valida un campo y muestra (o borra) su mensaje. Regresa true si es válido.
function validar(campo) {
  const mensaje = reglas[campo.name](campo.value);
  const error = document.querySelector("#error-" + campo.name);

  error.textContent = mensaje;
  campo.classList.toggle("campo--invalido", mensaje !== "");
  campo.setAttribute("aria-invalid", mensaje !== "");
  return mensaje === "";
}

for (const nombre in reglas) {
  const campo = formulario.elements[nombre];

  // Al salir del campo se valida; después, se revalida mientras se escribe
  // para que el mensaje desaparezca en cuanto se corrige.
  campo.addEventListener("blur", () => validar(campo));
  campo.addEventListener("input", () => {
    if (campo.classList.contains("campo--invalido")) validar(campo);
  });
}

// Envía los datos al servidor. Si responde con error, el mensaje aparece debajo del campo
// correspondiente (por ejemplo, "Ya hay una cuenta con este correo").
async function enviar(url) {
  const boton = formulario.querySelector("[type=submit]");
  const datos = Object.fromEntries(new FormData(formulario));
  boton.disabled = true;

  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos),
    });
    const resultado = await respuesta.json().catch(() => ({}));

    if (respuesta.ok) {
      location.href = resultado.destino;   // área privada del usuario o panel del administrador
      return;
    }
    mostrarError(resultado.campo, resultado.error || "Ocurrió un error. Intenta de nuevo.");
  } catch (e) {
    mostrarError(null, "No hay conexión con el servidor. ¿Está encendido?");
  }
  boton.disabled = false;
}

function mostrarError(nombreCampo, mensaje) {
  const campo = nombreCampo && formulario.elements[nombreCampo];
  if (!campo) nombreCampo = Object.keys(reglas).pop();   // sin campo: se muestra en el último
  const elegido = formulario.elements[nombreCampo];
  document.querySelector("#error-" + nombreCampo).textContent = mensaje;
  elegido.classList.add("campo--invalido");
  elegido.setAttribute("aria-invalid", "true");
  elegido.focus();
}

formulario.addEventListener("submit", (evento) => {
  evento.preventDefault();   // se envía con fetch, no recargando la página
  let primeroInvalido = null;

  for (const nombre in reglas) {
    const campo = formulario.elements[nombre];
    if (!validar(campo) && !primeroInvalido) primeroInvalido = campo;
  }

  if (primeroInvalido) {
    primeroInvalido.focus();
    return;
  }

  enviar(URL_API);
});

// Si ya hay una sesión abierta, no tiene caso volver a iniciarla: se entra directo.
fetch("/api/auth/sesion")
  .then((r) => r.json())
  .then(({ destino }) => { if (destino) location.href = destino; })
  .catch(() => {});
