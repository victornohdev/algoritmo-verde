// =====================================================================
// DATOS DEL ÁREA PRIVADA
// ---------------------------------------------------------------------
// Al abrir cualquier página se pide todo al servidor (GET /api/estado) y
// se guarda en AV.datos. Las páginas leen con AV.leer("entregas"), etc.
// Cada acción (registrar, votar, canjear...) se manda con AV.api(...) y
// después se llama a AV.recargar() para volver a pedir los datos.
//
// Las páginas esperan a que los datos estén listos con:
//     AV.listo.then(() => { ...código de la página... });
// =====================================================================

// (AV, AV.api y las utilidades de formato vienen de js/components/api.js, que se carga antes.)
AV.datos = {};

// Pide todos los datos del usuario y llena los catálogos que usan las páginas.
AV.recargar = async function () {
  let datos;
  try {
    datos = await AV.api("GET", "/api/estado");
  } catch (e) {
    // El administrador y el superusuario no tienen área de reciclaje: se van a su panel.
    if (e.datos && (e.datos.tipo === "admin" || e.datos.tipo === "super")) {
      location.href = `/frontend/pages/${e.datos.tipo}/inicio.html`;
      return AV.esperarPorSiempre();
    }
    throw e;
  }
  AV.datos = datos;
  AV.MATERIALES = datos.materiales;
  AV.PUNTOS_ACOPIO = datos.puntosAcopio;
  AV.CAMPANIAS = datos.campanias;
  AV.RECOMPENSAS = datos.recompensas;
  AV.CATEGORIAS = datos.categorias;
};

// Promesa que se cumple cuando los datos ya llegaron.
AV.listo = AV.recargar();

AV.leer = (clave) => AV.datos[clave];

// ---------- Catálogos que no vienen de la base de datos ----------

// Medallas: se calculan en el navegador con los datos del usuario (ver perfil.js).
AV.MEDALLAS = [
  { id: "primera",   nombre: "Primera entrega",    icono: "fa-recycle",         descripcion: "Haz tu primera entrega de material." },
  { id: "kg25",      nombre: "25 kg reciclados",   icono: "fa-weight-hanging",  descripcion: "Acumula 25 kg reciclados." },
  { id: "campania",  nombre: "Voluntario",         icono: "fa-handshake-angle", descripcion: "Participa en una campaña." },
  { id: "canje",     nombre: "Primer canje",       icono: "fa-gift",            descripcion: "Canjea tu primera recompensa." },
  { id: "idea",      nombre: "Voz verde",          icono: "fa-lightbulb",       descripcion: "Publica una idea en el foro." },
  { id: "kg100",     nombre: "100 kg reciclados",  icono: "fa-medal",           descripcion: "Acumula 100 kg reciclados." },
];

// ---------- Cálculos que usan varias páginas ----------

AV.saldo = function () {
  return AV.leer("movimientos").reduce((total, m) => total + m.puntos, 0);
};

// Las entregas anuladas (error de captura) no cuentan.
AV.entregasValidas = () => AV.leer("entregas").filter((e) => !e.anulada);

AV.kgReciclados = function () {
  return AV.entregasValidas().reduce((total, e) => total + e.kg, 0);
};

// El ranking del mes ya viene calculado del servidor (con posicion y esUsuario).
AV.rankingConUsuario = () => AV.leer("ranking");

// Nombre del lugar de una entrega: punto de acopio o campaña.
AV.nombreLugar = function (entrega) {
  if (entrega.campania) {
    const c = AV.CAMPANIAS.find((x) => x.id === Number(entrega.campania));
    if (c) return c.titulo;
  }
  const p = AV.PUNTOS_ACOPIO.find((x) => x.id === entrega.lugar);
  return p ? p.nombre : "—";
};
