// Conexión a MySQL con un "pool" (varias conexiones que se reutilizan).
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "algoritmo_verde",
  charset: "utf8mb4",
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,      // las fechas llegan como "2026-11-30" y no cambian por la zona horaria
  decimalNumbers: true,   // DECIMAL y SUM() llegan como número, no como texto
});

// Ejecuta una consulta y regresa las filas. Siempre con parámetros (?) para evitar inyección SQL.
async function consulta(sql, parametros = []) {
  const [filas] = await pool.execute(sql, parametros);
  return filas;
}

// Ejecuta varias consultas como una sola operación: si algo falla, no se guarda nada.
// Uso: await transaccion(async (con) => { await con.execute(...); ... });
async function transaccion(trabajo) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const resultado = await trabajo(conexion);
    await conexion.commit();
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = { pool, consulta, transaccion };
