// Servidor de Algoritmo Verde: sirve las páginas y la API.
// Iniciar (desde backend/):  npm start   ->  http://localhost:3000
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const path = require("path");
const express = require("express");
const session = require("express-session");

const { consulta } = require("./db");
const { cargarSesion, requiereUsuario, requiereAdmin, requiereSuper } = require("./middlewares/auth");
const { router: rutasAuth } = require("./rutas/auth");
const rutasCatalogos = require("./rutas/catalogos");
const rutasEstado = require("./rutas/estado");
const rutasUsuario = require("./rutas/usuario");
const rutasAdmin = require("./rutas/admin");
const rutasSuper = require("./rutas/super");

const app = express();
const PUERTO = Number(process.env.PORT) || 3000;
const RAIZ = path.join(__dirname, "..", "..");   // carpeta del proyecto (donde está index.html)

if (!process.env.SESSION_SECRET) {
  console.warn("Aviso: falta SESSION_SECRET en backend/.env; se usa uno de desarrollo.");
}

// ---------- Middlewares generales ----------
app.use(express.json({ limit: "100kb" }));
app.use(session({
  name: "av.sid",
  secret: process.env.SESSION_SECRET || "solo-para-desarrollo",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 8 * 60 * 60 * 1000 },  // 8 horas
}));

// ---------- API ----------
app.use("/api", cargarSesion);   // revisa en cada petición el rol y si la cuenta sigue activa
app.use("/api/auth", rutasAuth);
app.use("/api/catalogos", rutasCatalogos);      // público: llena las listas de los formularios
app.use("/api/estado", requiereUsuario, rutasEstado);
app.use("/api/admin", requiereAdmin, rutasAdmin);
app.use("/api/super", requiereSuper, rutasSuper);

app.use("/api", requiereUsuario, rutasUsuario);

app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada." }));

// ---------- Páginas ----------
// Solo se publican index.html y la carpeta frontend/ (nunca backend/, donde está el .env).
app.get(["/", "/index.html"], (req, res) => res.sendFile(path.join(RAIZ, "index.html")));
app.use("/frontend", express.static(path.join(RAIZ, "frontend")));

// ---------- Errores ----------
// Todos los errores de la API salen como JSON: { error: "mensaje", campo: "nombreDelCampo" }
app.use((err, req, res, next) => {
  if (err.estado) return res.status(err.estado).json({ error: err.message, campo: err.campo });
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Datos mal formados." });
  console.error(err);
  res.status(500).json({ error: "Ocurrió un error en el servidor. Intenta de nuevo." });
});

// Revisa la conexión a la base de datos antes de empezar a escuchar.
consulta("SELECT 1")
  .then(() => {
    app.listen(PUERTO, () => console.log(`Algoritmo Verde listo en http://localhost:${PUERTO}`));
  })
  .catch((err) => {
    console.error("No se pudo conectar a MySQL. Revisa backend/.env y que el servidor de MySQL esté encendido.");
    console.error(err.message);
    process.exit(1);
  });
