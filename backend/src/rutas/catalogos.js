// GET /api/catalogos: valores de las tablas catálogo para llenar las listas de los
// formularios (registro, perfil, campañas, foro y cuentas). No necesita sesión.
const express = require("express");
const { async_ } = require("../utilidades");
const catalogos = require("../catalogos");

const router = express.Router();

router.get("/", async_(async (req, res) => {
  res.json(await catalogos.listar());
}));

module.exports = router;
