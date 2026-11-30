// Avisos flotantes (por ejemplo, "Entrega registrada").
// Los usan el área privada y el panel del administrador.

// Aviso flotante que desaparece solo (por ejemplo, "Entrega registrada").
function mostrarAviso(mensaje, tipo = "exito") {
  let contenedor = document.querySelector(".avisos");
  if (!contenedor) {
    contenedor = document.createElement("div");
    contenedor.className = "avisos";
    contenedor.setAttribute("role", "status");
    document.body.append(contenedor);
  }

  const aviso = document.createElement("div");
  aviso.className = "aviso aviso--" + tipo;
  aviso.innerHTML = `<i class="fa-solid ${tipo === "error" ? "fa-circle-exclamation" : "fa-circle-check"}" aria-hidden="true"></i>`;
  aviso.append(document.createTextNode(mensaje));
  contenedor.append(aviso);

  setTimeout(() => aviso.remove(), 3500);
}
