// Catálogos de la base de datos: roles, ocupaciones, carreras, tipos de campaña
// y categorías de ideas. Los valores válidos viven en sus tablas, no en el código:
// si se agrega una carrera en la base de datos, aparece sola en los formularios.
const { consulta } = require("./db");
const { error400 } = require("./utilidades");

// Cada búsqueda traduce lo que manda el navegador (una clave o un nombre) al id
// que se guarda como llave foránea. Las consultas están fijas: nunca se arma SQL
// con el nombre de una tabla que venga del navegador.
const BUSCAR = {
  rol:           "SELECT id FROM roles WHERE clave = ?",
  ocupacion:     "SELECT id FROM ocupaciones WHERE clave = ?",
  carrera:       "SELECT id FROM carreras WHERE id = ?",
  tipoCampania:  "SELECT id FROM tipos_campania WHERE nombre = ?",
  categoriaIdea: "SELECT id FROM categorias_idea WHERE nombre = ?",
};

// idDe("ocupacion", "docente", "ocupacion", "Elige una opción.") -> 2
async function idDe(catalogo, valor, campo, mensaje) {
  const [fila] = valor === "" ? [] : await consulta(BUSCAR[catalogo], [valor]);
  if (!fila) throw error400(mensaje, campo);
  return fila.id;
}

// Todo lo que necesitan los formularios para llenar sus listas.
async function listar() {
  const [roles, ocupaciones, carreras, tiposCampania, categoriasIdea] = await Promise.all([
    consulta("SELECT clave, nombre, descripcion FROM roles ORDER BY id"),
    consulta("SELECT clave, nombre FROM ocupaciones ORDER BY id"),
    consulta("SELECT id, nombre FROM carreras ORDER BY nombre"),
    consulta("SELECT nombre FROM tipos_campania ORDER BY id"),
    consulta("SELECT nombre FROM categorias_idea ORDER BY id"),
  ]);
  return {
    roles, ocupaciones, carreras,
    tiposCampania: tiposCampania.map((t) => t.nombre),
    categoriasIdea: categoriasIdea.map((c) => c.nombre),
  };
}

module.exports = { idDe, listar };
