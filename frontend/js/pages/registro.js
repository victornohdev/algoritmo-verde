// Validación del formulario de registro.
// Muestra el mensaje de error debajo de cada campo y, si todo está bien, manda los
// datos a la API (POST /api/auth/registro). El servidor vuelve a validar todo,
// porque esta validación se puede saltar desde el navegador.

const formulario = document.querySelector("#formulario-registro");
const URL_API = "/api/auth/registro";

// Las opciones de "Soy" vienen de la tabla ocupaciones de la base de datos.
fetch("/api/catalogos")
  .then((r) => r.json())
  .then(({ ocupaciones }) => {
    formulario.ocupacion.insertAdjacentHTML("beforeend",
      ocupaciones.map((o) => `<option value="${o.clave}">${o.nombre}</option>`).join(""));
  })
  .catch(() => {
    document.querySelector("#error-ocupacion").textContent = "No se pudieron cargar las opciones. Recarga la página.";
  });

// Cada regla recibe el valor del campo y regresa el mensaje de error, o "" si está bien.
const reglas = {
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
  ocupacion(valor) {
    return valor === "" ? "Elige una opción." : "";
  },
  password(valor) {
    if (valor === "") return "Escribe una contraseña.";
    if (valor.length < 6) return "La contraseña debe tener al menos 6 caracteres.";
    return "";
  },
  password2(valor) {
    if (valor === "") return "Confirma tu contraseña.";
    if (valor !== formulario.password.value) return "Las contraseñas no coinciden.";
    return "";
  },
  acepto(_valor, campo) {
    return campo.checked ? "" : "Debes aceptar el aviso de privacidad.";
  },
};

// Valida un campo y muestra (o borra) su mensaje. Regresa true si es válido.
function validar(campo) {
  const mensaje = reglas[campo.name](campo.value, campo);
  const error = document.querySelector("#error-" + campo.name);

  error.textContent = mensaje;
  campo.classList.toggle("campo--invalido", mensaje !== "");
  campo.setAttribute("aria-invalid", mensaje !== "");
  return mensaje === "";
}

for (const nombre in reglas) {
  const campo = formulario.elements[nombre];

  // Al salir del campo se valida; después de eso, se revalida mientras se escribe
  // para que el mensaje desaparezca en cuanto se corrige.
  campo.addEventListener("blur", () => validar(campo));
  campo.addEventListener("input", () => {
    if (campo.classList.contains("campo--invalido")) validar(campo);
  });
  campo.addEventListener("change", () => validar(campo));
}

// Si cambia la contraseña y la confirmación ya tiene algo, se revisa que sigan coincidiendo.
formulario.password.addEventListener("input", () => {
  if (formulario.password2.value !== "") validar(formulario.password2);
});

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

// El teléfono se escribe pegado: se quita al momento todo lo que no sea número.
document.querySelector("#telefono").addEventListener("input", (evento) => {
  evento.target.value = evento.target.value.replace(/\D/g, "").slice(0, 10);
});
