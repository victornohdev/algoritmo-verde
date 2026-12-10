-- =====================================================================
-- ALGORITMO VERDE · Base de datos (MariaDB 10.4+ / MySQL 8)
-- ---------------------------------------------------------------------
-- Crea la base de datos, todas las tablas y los datos iniciales.
--
-- Uso (desde la carpeta backend/):
--     mysql -u root -p < database/schema.sql
--     (con XAMPP: /opt/lampp/bin/mysql -u root < database/schema.sql)
--
-- ¡OJO! Se puede correr varias veces, pero BORRA y vuelve a crear todas
-- las tablas: se pierde todo lo que se haya registrado.
--
-- Usuarios de prueba:
--     Superusuario:   super@algoritmoverde.mx   /  super123   (coordinación)
--     Administrador:  admin@algoritmoverde.mx   /  admin123   (alumna encargada del acopio)
--     Usuario:        ana.ku@correo.com         /  demo123
--     (todos los demás usuarios de ejemplo también usan demo123)
--
-- El superusuario solo se crea aquí (desde la base de datos), nunca desde el navegador.
--
-- Las fechas de ejemplo se calculan a partir del día en que se corre el
-- script, para que siempre haya campañas próximas y ranking del mes.
-- =====================================================================

-- El archivo está en UTF-8: sin esto los acentos se guardan dañados.
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS algoritmo_verde
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE algoritmo_verde;

SET FOREIGN_KEY_CHECKS = 0;
DROP VIEW IF EXISTS v_saldos, v_usuarios, v_entregas;
-- (arboles se borra por si quedó de una versión anterior; ya no se usa)
DROP TABLE IF EXISTS bitacora, comentarios, votos, ideas, categorias_idea, arboles, canjes, recompensas, categorias,
                     movimientos, anulaciones, entregas, inscripciones, campanias, tipos_campania,
                     acopio_materiales, puntos_acopio, materiales, usuarios, carreras, ocupaciones, roles;
SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- TABLAS
-- =====================================================================

-- Convenciones:
--   · Todas las tablas usan InnoDB (llaves foráneas y transacciones) y utf8mb4.
--   · Cada llave foránea tiene nombre: fk_<tabla>_<columna>.
--   · Regla de borrado:
--       RESTRICT  en el historial (entregas, movimientos, canjes, anulaciones):
--                 la base de datos no deja borrar a alguien que tiene historial.
--                 Para eso existe la baja con usuarios.activo = 0.
--       CASCADE   en lo que no tiene sentido sin su dueño (votos, comentarios,
--                 inscripciones, materiales de un punto de acopio).
--       SET NULL  en referencias informativas (quién propuso una campaña,
--                 quién hizo una acción de la bitácora).

-- ---------------------------------------------------------------------
-- CATÁLOGOS
-- ---------------------------------------------------------------------

-- Roles del sistema: deciden a qué área entra cada cuenta.
--   usuario = recicla y canjea.
--   admin   = alumno encargado del acopio: registra entregas y entrega canjes.
--             Es solo administrador: no tiene billetera ni recicla con esa cuenta.
--   super   = coordinación: gestiona cuentas, catálogo, campañas, foro y bitácora.
CREATE TABLE roles (
  id           TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  clave        VARCHAR(20)  NOT NULL,
  nombre       VARCHAR(40)  NOT NULL,
  descripcion  VARCHAR(150) NOT NULL,
  CONSTRAINT uq_roles_clave UNIQUE (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Qué es la persona dentro de la comunidad (no da permisos).
CREATE TABLE ocupaciones (
  id      TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  clave   VARCHAR(20) NOT NULL,
  nombre  VARCHAR(40) NOT NULL,
  CONSTRAINT uq_ocupaciones_clave UNIQUE (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Carreras del plantel. Evita escribir la misma carrera de formas distintas.
CREATE TABLE carreras (
  id      SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(80) NOT NULL,
  CONSTRAINT uq_carreras_nombre UNIQUE (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tipos_campania (
  id      TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(30) NOT NULL,
  CONSTRAINT uq_tipos_campania_nombre UNIQUE (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE categorias_idea (
  id      TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(40) NOT NULL,
  CONSTRAINT uq_categorias_idea_nombre UNIQUE (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- PERSONAS
-- ---------------------------------------------------------------------

-- Solo los datos de la persona y sus llaves foráneas: lo que significa cada
-- rol, ocupación o carrera vive en su propio catálogo.
-- activo = 0: cuenta dada de baja (no puede entrar; se conserva su historial).
CREATE TABLE usuarios (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre         VARCHAR(100) NOT NULL,
  correo         VARCHAR(120) NOT NULL,
  telefono       CHAR(10)     NOT NULL,             -- 10 dígitos, sin espacios: 9983053071
  password_hash  CHAR(60)     NOT NULL,             -- bcrypt siempre mide 60 caracteres
  rol_id         TINYINT UNSIGNED NOT NULL,
  ocupacion_id   TINYINT UNSIGNED NOT NULL,
  carrera_id     SMALLINT UNSIGNED NULL,            -- solo si estudia o da clases en una carrera
  activo         BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_usuarios_correo     UNIQUE (correo),
  CONSTRAINT ck_usuarios_telefono   CHECK (telefono REGEXP '^[0-9]{10}$'),
  CONSTRAINT fk_usuarios_rol        FOREIGN KEY (rol_id)       REFERENCES roles(id),
  CONSTRAINT fk_usuarios_ocupacion  FOREIGN KEY (ocupacion_id) REFERENCES ocupaciones(id),
  CONSTRAINT fk_usuarios_carrera    FOREIGN KEY (carrera_id)   REFERENCES carreras(id) ON DELETE SET NULL,
  INDEX ix_usuarios_rol_activo (rol_id, activo)     -- listas de cuentas y ranking (solo usuarios activos)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- ACOPIO
-- ---------------------------------------------------------------------

-- Materiales que se reciben y cuántos Eco-Puntos da cada kilo.
-- La llave es una clave corta ('pet', 'aluminio'): nunca cambia y se lee en el código.
CREATE TABLE materiales (
  id         VARCHAR(20)  PRIMARY KEY,
  nombre     VARCHAR(60)  NOT NULL,
  puntos_kg  SMALLINT     NOT NULL,
  icono      VARCHAR(40)  NOT NULL,                 -- clase de Font Awesome
  CONSTRAINT ck_materiales_puntos CHECK (puntos_kg > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lugares de Cancún donde se recibe material.
CREATE TABLE puntos_acopio (
  id         VARCHAR(20)  PRIMARY KEY,
  nombre     VARCHAR(100) NOT NULL,
  direccion  VARCHAR(150) NOT NULL,
  horario    VARCHAR(80)  NOT NULL,
  lat        DECIMAL(9,6) NOT NULL,
  lon        DECIMAL(9,6) NOT NULL,
  activo     BOOLEAN      NOT NULL DEFAULT TRUE,    -- FALSE = ya no recibe material
  CONSTRAINT ck_puntos_acopio_lat CHECK (lat BETWEEN 17 AND 22.5),
  CONSTRAINT ck_puntos_acopio_lon CHECK (lon BETWEEN -90 AND -86)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Qué materiales recibe cada punto de acopio (relación muchos a muchos).
CREATE TABLE acopio_materiales (
  punto_id     VARCHAR(20) NOT NULL,
  material_id  VARCHAR(20) NOT NULL,
  PRIMARY KEY (punto_id, material_id),
  CONSTRAINT fk_acopio_materiales_punto    FOREIGN KEY (punto_id)    REFERENCES puntos_acopio(id) ON DELETE CASCADE,
  CONSTRAINT fk_acopio_materiales_material FOREIGN KEY (material_id) REFERENCES materiales(id)    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- CAMPAÑAS
-- ---------------------------------------------------------------------

-- Una persona puede proponer muchas campañas (1 a N: propuesta_por).
-- Las que propone un usuario entran 'En revisión'; las que crea la coordinación, 'Aprobada'.
CREATE TABLE campanias (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  titulo          VARCHAR(120) NOT NULL,
  tipo_id         TINYINT UNSIGNED NOT NULL,
  fecha           DATE         NOT NULL,
  hora            TIME         NULL,
  lugar           VARCHAR(150) NOT NULL,
  descripcion     TEXT         NOT NULL,
  cupo            SMALLINT     NULL,               -- NULL = sin límite
  puntos_extra    SMALLINT     NOT NULL DEFAULT 0,
  propuesta_por   INT UNSIGNED NULL,
  estado          ENUM('En revisión', 'Aprobada', 'Rechazada') NOT NULL DEFAULT 'En revisión',
  motivo_rechazo  VARCHAR(255) NULL,
  creada_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_campanias_cupo        CHECK (cupo IS NULL OR cupo > 0),
  CONSTRAINT ck_campanias_extra       CHECK (puntos_extra >= 0),
  CONSTRAINT fk_campanias_tipo        FOREIGN KEY (tipo_id)       REFERENCES tipos_campania(id),
  CONSTRAINT fk_campanias_propuesta   FOREIGN KEY (propuesta_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX ix_campanias_estado_fecha (estado, fecha)    -- "próximas campañas aprobadas"
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Una persona participa en muchas campañas y una campaña tiene muchos
-- participantes (N a M). asistio lo confirma el administrador.
CREATE TABLE inscripciones (
  usuario_id   INT UNSIGNED NOT NULL,
  campania_id  INT UNSIGNED NOT NULL,
  inscrito_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  asistio      BOOLEAN      NOT NULL DEFAULT FALSE,
  PRIMARY KEY (usuario_id, campania_id),
  CONSTRAINT fk_inscripciones_usuario  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)  ON DELETE CASCADE,
  CONSTRAINT fk_inscripciones_campania FOREIGN KEY (campania_id) REFERENCES campanias(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- ENTREGAS Y PUNTOS
-- ---------------------------------------------------------------------

-- Cada pesaje que registra el personal de acopio.
-- Los puntos los calcula el servidor: (puntos_kg + extra de la campaña) × kg.
CREATE TABLE entregas (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id      INT UNSIGNED NOT NULL,            -- quien recicló
  material_id     VARCHAR(20)  NOT NULL,
  kg              DECIMAL(6,1) NOT NULL,
  punto_id        VARCHAR(20)  NULL,                -- NULL si se entregó en una campaña
  campania_id     INT UNSIGNED NULL,
  fecha           DATE         NOT NULL,
  puntos          INT          NOT NULL,
  registrada_por  INT UNSIGNED NOT NULL,            -- personal que la pesó y registró
  creada_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_entregas_kg         CHECK (kg > 0 AND kg <= 500),
  CONSTRAINT ck_entregas_puntos     CHECK (puntos > 0),
  CONSTRAINT ck_entregas_lugar      CHECK (punto_id IS NOT NULL OR campania_id IS NOT NULL),
  CONSTRAINT fk_entregas_usuario    FOREIGN KEY (usuario_id)     REFERENCES usuarios(id)      ON DELETE RESTRICT,
  CONSTRAINT fk_entregas_material   FOREIGN KEY (material_id)    REFERENCES materiales(id)    ON DELETE RESTRICT,
  CONSTRAINT fk_entregas_punto      FOREIGN KEY (punto_id)       REFERENCES puntos_acopio(id) ON DELETE RESTRICT,
  CONSTRAINT fk_entregas_campania   FOREIGN KEY (campania_id)    REFERENCES campanias(id)     ON DELETE RESTRICT,
  CONSTRAINT fk_entregas_registro   FOREIGN KEY (registrada_por) REFERENCES usuarios(id)      ON DELETE RESTRICT,
  INDEX ix_entregas_usuario_fecha (usuario_id, fecha),   -- historial de cada persona
  INDEX ix_entregas_fecha (fecha)                        -- resumen del día del administrador
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Entregas anuladas por un error de captura (relación 1 a 1 con entregas).
-- Vive aparte para que entregas no cargue columnas vacías en casi todas sus filas.
-- La entrega no se borra: se le descuentan sus puntos con un movimiento 'anulacion'.
CREATE TABLE anulaciones (
  entrega_id   INT UNSIGNED PRIMARY KEY,
  motivo       VARCHAR(255) NOT NULL,
  anulada_por  INT UNSIGNED NOT NULL,
  anulada_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_anulaciones_entrega  FOREIGN KEY (entrega_id)  REFERENCES entregas(id) ON DELETE RESTRICT,
  CONSTRAINT fk_anulaciones_personal FOREIGN KEY (anulada_por) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Libro de Eco-Puntos. El saldo NO se guarda: es la suma de los movimientos
-- (vista v_saldos). Así cada punto tiene un origen y nunca se desajusta.
CREATE TABLE movimientos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NOT NULL,
  fecha       DATE         NOT NULL,
  concepto    VARCHAR(200) NOT NULL,
  puntos      INT          NOT NULL,                -- positivo = gana, negativo = gasta o se descuenta
  tipo        ENUM('bono', 'entrega', 'campania', 'canje', 'ajuste', 'anulacion') NOT NULL,
  creado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_movimientos_puntos CHECK (puntos <> 0),
  CONSTRAINT fk_movimientos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT,
  INDEX ix_movimientos_usuario_fecha (usuario_id, fecha),  -- saldo e historial de cada persona
  INDEX ix_movimientos_fecha_tipo (fecha, tipo)            -- ranking del mes
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- RECOMPENSAS
-- ---------------------------------------------------------------------

CREATE TABLE categorias (
  id      TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(40) NOT NULL,
  icono   VARCHAR(40) NOT NULL,
  orden   TINYINT     NOT NULL DEFAULT 0,        -- orden en que se muestran
  CONSTRAINT uq_categorias_nombre UNIQUE (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE recompensas (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  categoria_id  TINYINT UNSIGNED NOT NULL,
  nombre        VARCHAR(80)  NOT NULL,
  descripcion   VARCHAR(200) NOT NULL,
  puntos        INT          NOT NULL,
  icono         VARCHAR(40)  NOT NULL,
  imagen        VARCHAR(60)  NULL,                  -- archivo en frontend/assets/images/recompensas/
  activa        BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT ck_recompensas_puntos  CHECK (puntos > 0),
  CONSTRAINT fk_recompensas_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- puntos guarda el precio AL MOMENTO del canje: si la recompensa cambia de
-- precio después, el historial no cambia.
CREATE TABLE canjes (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id     INT UNSIGNED NOT NULL,
  recompensa_id  INT UNSIGNED NOT NULL,
  puntos         INT          NOT NULL,
  fecha          DATE         NOT NULL,
  estado         ENUM('Por recoger', 'Entregado') NOT NULL DEFAULT 'Por recoger',
  entregado_en   DATETIME     NULL,
  CONSTRAINT ck_canjes_puntos     CHECK (puntos > 0),
  CONSTRAINT fk_canjes_usuario    FOREIGN KEY (usuario_id)    REFERENCES usuarios(id)    ON DELETE RESTRICT,
  CONSTRAINT fk_canjes_recompensa FOREIGN KEY (recompensa_id) REFERENCES recompensas(id) ON DELETE RESTRICT,
  INDEX ix_canjes_estado (estado)                    -- canjes por entregar
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- FORO
-- ---------------------------------------------------------------------

CREATE TABLE ideas (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id    INT UNSIGNED NOT NULL,
  categoria_id  TINYINT UNSIGNED NOT NULL,
  titulo        VARCHAR(100) NOT NULL,
  descripcion   TEXT         NOT NULL,
  creada_en     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ideas_usuario   FOREIGN KEY (usuario_id)   REFERENCES usuarios(id)        ON DELETE CASCADE,
  CONSTRAINT fk_ideas_categoria FOREIGN KEY (categoria_id) REFERENCES categorias_idea(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Un voto por persona e idea: lo garantiza la llave primaria compuesta.
CREATE TABLE votos (
  usuario_id  INT UNSIGNED NOT NULL,
  idea_id     INT UNSIGNED NOT NULL,
  PRIMARY KEY (usuario_id, idea_id),
  CONSTRAINT fk_votos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_votos_idea    FOREIGN KEY (idea_id)    REFERENCES ideas(id)    ON DELETE CASCADE,
  INDEX ix_votos_idea (idea_id)                       -- contar los votos de cada idea
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE comentarios (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  idea_id     INT UNSIGNED NOT NULL,
  usuario_id  INT UNSIGNED NOT NULL,
  texto       VARCHAR(300) NOT NULL,
  creado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comentarios_idea    FOREIGN KEY (idea_id)    REFERENCES ideas(id)    ON DELETE CASCADE,
  CONSTRAINT fk_comentarios_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- CONTROL
-- ---------------------------------------------------------------------

-- Quién hizo qué y cuándo (acciones del personal).
CREATE TABLE bitacora (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NULL,                    -- quién hizo la acción
  accion      VARCHAR(40)  NOT NULL,                -- 'Entrega registrada', 'Cuenta dada de baja', ...
  detalle     VARCHAR(255) NOT NULL,
  creado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bitacora_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX ix_bitacora_creado (creado_en)               -- lo más reciente primero
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- VISTAS (consultas guardadas que el backend lee como si fueran tablas)
-- =====================================================================

-- Personas con el significado de sus llaves foráneas ya resuelto.
-- No incluye password_hash: las pantallas nunca necesitan ver la contraseña cifrada.
CREATE VIEW v_usuarios AS
  SELECT u.id, u.nombre, u.correo, u.telefono,
         r.clave AS rol, o.clave AS ocupacion, o.nombre AS ocupacion_nombre, u.carrera_id, c.nombre AS carrera,
         u.activo, u.creado_en
  FROM usuarios u
  JOIN roles r            ON r.id = u.rol_id
  JOIN ocupaciones o      ON o.id = u.ocupacion_id
  LEFT JOIN carreras c    ON c.id = u.carrera_id;

-- Entregas con su anulación (si la tienen) en la misma fila.
CREATE VIEW v_entregas AS
  SELECT e.*,
         (a.entrega_id IS NOT NULL) AS anulada,
         a.motivo AS motivo_anulacion, a.anulada_por, a.anulada_en
  FROM entregas e
  LEFT JOIN anulaciones a ON a.entrega_id = e.id;


-- Saldo de Eco-Puntos de cada persona: la suma de sus movimientos.
CREATE VIEW v_saldos AS
  SELECT u.id AS usuario_id, COALESCE(SUM(m.puntos), 0) AS saldo
  FROM usuarios u
  LEFT JOIN movimientos m ON m.usuario_id = u.id
  GROUP BY u.id;

-- =====================================================================
-- TRIGGERS: reglas que la base de datos hace cumplir por sí misma
-- =====================================================================
-- Aunque alguien se salte el backend (por ejemplo, desde phpMyAdmin):
--   · solo el personal (admin o super) puede registrar o anular entregas;
--   · solo las cuentas de usuario reciclan y canjean.

DELIMITER $$

CREATE TRIGGER trg_entregas_roles BEFORE INSERT ON entregas
FOR EACH ROW
BEGIN
  IF (SELECT r.clave FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = NEW.usuario_id) <> 'usuario' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo las cuentas de usuario pueden entregar reciclaje.';
  END IF;
  IF (SELECT r.clave FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = NEW.registrada_por) NOT IN ('admin', 'super') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo el personal de acopio puede registrar entregas.';
  END IF;
END$$

CREATE TRIGGER trg_anulaciones_rol BEFORE INSERT ON anulaciones
FOR EACH ROW
BEGIN
  IF (SELECT r.clave FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = NEW.anulada_por) NOT IN ('admin', 'super') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo el personal de acopio puede anular entregas.';
  END IF;
END$$

CREATE TRIGGER trg_canjes_rol BEFORE INSERT ON canjes
FOR EACH ROW
BEGIN
  IF (SELECT r.clave FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = NEW.usuario_id) <> 'usuario' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo las cuentas de usuario pueden canjear recompensas.';
  END IF;
END$$

DELIMITER ;

-- =====================================================================
-- DATOS INICIALES
-- =====================================================================

SET @hoy = CURDATE();
SET @mes = DATE_FORMAT(@hoy, '%Y-%m-01');   -- primer día del mes actual

-- ---------- Catálogos ----------

INSERT INTO roles (id, clave, nombre, descripcion) VALUES
  (1, 'usuario', 'Usuario',       'Recicla, se inscribe a campañas, participa en el foro y canjea sus Eco-Puntos.'),
  (2, 'admin',   'Administrador', 'Encargado del acopio: pesa y registra entregas, entrega canjes y confirma asistencias.'),
  (3, 'super',   'Superusuario',  'Coordinación: gestiona cuentas, catálogo, puntos de acopio, campañas, foro y bitácora.');

INSERT INTO ocupaciones (id, clave, nombre) VALUES
  (1, 'estudiante', 'Estudiante'),
  (2, 'docente',    'Docente'),
  (3, 'personal',   'Personal del plantel'),
  (4, 'externo',    'Persona externa');

INSERT INTO carreras (id, nombre) VALUES
  (1,  'Arquitectura'),
  (2,  'Contador Público'),
  (3,  'Ing. Ambiental'),
  (4,  'Ing. Civil'),
  (5,  'Ing. Electromecánica'),
  (6,  'Ing. en Gestión Empresarial'),
  (7,  'Ing. en Mecatrónica'),
  (8,  'Ing. en Sistemas Computacionales'),
  (9,  'Ing. en Tecnologías de la Información y Comunicaciones'),
  (10, 'Ing. Industrial'),
  (11, 'Lic. en Administración'),
  (12, 'Lic. en Turismo');

INSERT INTO tipos_campania (id, nombre) VALUES
  (1, 'Reciclaje'), (2, 'Reforestación'), (3, 'Limpieza'), (4, 'Taller');

INSERT INTO categorias_idea (id, nombre) VALUES
  (1, 'Reciclaje'), (2, 'Reducción de plástico'), (3, 'Residuos orgánicos'),
  (4, 'Reforestación'), (5, 'Energía'), (6, 'Otro');

-- ---------- Acopio ----------

INSERT INTO materiales (id, nombre, puntos_kg, icono) VALUES
  ('pet',          'PET (botellas)',       10, 'fa-bottle-water'),
  ('aluminio',     'Aluminio (latas)',     25, 'fa-box-archive'),
  ('carton',       'Cartón y papel',        4, 'fa-newspaper'),
  ('vidrio',       'Vidrio',                5, 'fa-wine-bottle'),
  ('electronicos', 'Pilas y electrónicos', 40, 'fa-plug');

INSERT INTO puntos_acopio (id, nombre, direccion, horario, lat, lon) VALUES
  ('tecnm',    'Centro de acopio TecNM',                        'Edificio K, TecNM Campus Cancún',         'Lun a vie · 8:00 a 18:00',       21.141300, -86.842500),
  ('palapas',  'Punto limpio Parque de las Palapas',            'Parque de las Palapas, Centro',           'Sáb y dom · 9:00 a 14:00',       21.161000, -86.826800),
  ('mercado',  'Reciclaje Mercado 28',                          'Mercado 28, Av. Xel-Há',                  'Lun a sáb · 10:00 a 17:00',      21.164000, -86.828500),
  ('tajamar',  'Acopio Malecón Tajamar',                        'Malecón Tajamar, Zona Hotelera',          'Mié y sáb · 8:00 a 13:00',       21.155700, -86.814600),
  ('americas', 'Contenedor de electrónicos Plaza Las Américas', 'Plaza Las Américas, estacionamiento sur', 'Todos los días · 10:00 a 21:00', 21.146800, -86.822600);

INSERT INTO acopio_materiales (punto_id, material_id) VALUES
  ('tecnm', 'pet'), ('tecnm', 'aluminio'), ('tecnm', 'carton'), ('tecnm', 'vidrio'), ('tecnm', 'electronicos'),
  ('palapas', 'pet'), ('palapas', 'aluminio'), ('palapas', 'carton'),
  ('mercado', 'carton'), ('mercado', 'vidrio'),
  ('tajamar', 'pet'), ('tajamar', 'aluminio'), ('tajamar', 'vidrio'),
  ('americas', 'electronicos');

-- Catálogo de recompensas. Productos de tienda de conveniencia (tipo Oxxo) con
-- marcas reales solo como ejemplo escolar: no hay convenio con esas marcas.
-- Se recogen en el Centro de acopio TecNM.
INSERT INTO categorias (id, nombre, icono, orden) VALUES
  (1, 'Bebidas',              'fa-bottle-water', 1),
  (2, 'Comida',               'fa-hotdog',       2),
  (3, 'Botanas y dulces',     'fa-cookie-bite',  3),
  (4, 'Artículos ecológicos', 'fa-leaf',         4),
  (5, 'Beneficios',           'fa-certificate',  5);

INSERT INTO recompensas (id, categoria_id, nombre, descripcion, puntos, icono) VALUES
  -- Artículos ecológicos y beneficios (los ids 1 y 6 los usan los canjes de ejemplo)
  (1,  4, 'Kit de semillas',             'Semillas de hortalizas y hierbas para tu huerto.',        120, 'fa-seedling'),
  (2,  5, 'Constancia de participación', 'Constancia digital firmada por la coordinación.',         150, 'fa-certificate'),
  (3,  4, 'Libreta de papel reciclado',  'Libreta de 100 hojas hecha con papel reciclado.',         180, 'fa-book'),
  (4,  4, 'Bolsa reutilizable',          'Bolsa de tela con el logo de Algoritmo Verde.',           200, 'fa-bag-shopping'),
  (5,  5, '15 % en cafetería aliada',    'Cupón de descuento en cafeterías aliadas.',               250, 'fa-ticket'),
  (6,  4, 'Termo Algoritmo Verde',       'Termo de acero inoxidable de 750 ml.',                    600, 'fa-bottle-droplet'),
  (7,  4, 'Playera Algoritmo Verde',     'Playera de algodón orgánico.',                            800, 'fa-shirt'),
  -- Bebidas
  (8,  1, 'Coca-Cola 600 ml',            'Refresco de cola en botella de 600 ml.',                  100, 'fa-bottle-water'),
  (9,  1, 'Agua Ciel 1 L',               'Agua natural purificada de 1 litro.',                      70, 'fa-glass-water'),
  (10, 1, 'Boing de mango 500 ml',       'Bebida de mango en tetrapak de 500 ml.',                   70, 'fa-lemon'),
  (11, 1, 'Jarritos de tamarindo 600 ml','Refresco de tamarindo en botella de vidrio.',              90, 'fa-wine-bottle'),
  (12, 1, 'Electrolit 625 ml',           'Suero hidratante sabor fresa-kiwi.',                      150, 'fa-bolt'),
  (13, 1, 'Café Andatti americano',      'Café americano mediano recién servido.',                  120, 'fa-mug-hot'),
  -- Comida
  (14, 2, 'Hot dog',                     'Hot dog con salchicha de pavo y aderezos.',               120, 'fa-hotdog'),
  (15, 2, 'Torta de jamón y queso',      'Torta en pan telera con jamón, queso y jalapeños.',       200, 'fa-burger'),
  (16, 2, 'Sándwich de pavo',            'Sándwich de pan integral con pavo, queso y verduras.',    180, 'fa-bread-slice'),
  (17, 2, 'Maruchan de camarón con chile','Sopa instantánea; agua caliente en tienda.',              70, 'fa-bowl-food'),
  (18, 2, 'Burrito de frijol con queso', 'Burrito de harina recién calentado.',                     150, 'fa-pepper-hot'),
  -- Botanas y dulces
  (19, 3, 'Sabritas Original 45 g',      'Papas fritas con sal.',                                   100, 'fa-cookie'),
  (20, 3, 'Takis Fuego 70 g',            'Tortillas enrolladas con chile y limón.',                 110, 'fa-pepper-hot'),
  (21, 3, 'Gansito Marinela',            'Pastelito relleno de fresa y crema, cubierto de chocolate.', 90, 'fa-cake-candles'),
  (22, 3, 'Mazapán De la Rosa',          'Dulce tradicional de cacahuate.',                          30, 'fa-cookie-bite'),
  (23, 3, 'Pulparindo',                  'Dulce de pulpa de tamarindo con chile.',                   25, 'fa-candy-cane'),
  (24, 3, 'Cacahuates japoneses 100 g',  'Cacahuates con cubierta crujiente.',                       80, 'fa-seedling');

-- Ilustraciones originales del catálogo (sin logotipos de marca).
UPDATE recompensas SET imagen = CASE id
  WHEN 1 THEN 'kit-semillas.svg'
  WHEN 2 THEN 'constancia.svg'
  WHEN 3 THEN 'libreta-reciclada.svg'
  WHEN 4 THEN 'bolsa-reutilizable.svg'
  WHEN 5 THEN 'cupon-cafeteria.svg'
  WHEN 6 THEN 'termo.svg'
  WHEN 7 THEN 'playera.svg'
  WHEN 8 THEN 'refresco-cola.svg'
  WHEN 9 THEN 'agua-natural.svg'
  WHEN 10 THEN 'bebida-mango.svg'
  WHEN 11 THEN 'refresco-tamarindo.svg'
  WHEN 12 THEN 'suero-hidratante.svg'
  WHEN 13 THEN 'cafe-americano.svg'
  WHEN 14 THEN 'hot-dog.svg'
  WHEN 15 THEN 'torta.svg'
  WHEN 16 THEN 'sandwich.svg'
  WHEN 17 THEN 'sopa-instantanea.svg'
  WHEN 18 THEN 'burrito.svg'
  WHEN 19 THEN 'papas-fritas.svg'
  WHEN 20 THEN 'tortillas-enchiladas.svg'
  WHEN 21 THEN 'pastelito.svg'
  WHEN 22 THEN 'mazapan.svg'
  WHEN 23 THEN 'dulce-tamarindo.svg'
  WHEN 24 THEN 'cacahuates.svg'
END;

-- ---------- Usuarios ----------
-- Contraseñas guardadas con bcrypt: super123 (superusuario), admin123 (administradora)
-- y demo123 (los demás).

SET @hash_super = '$2a$10$Lufe6AXSxyWNLj3YK/bgPOneslbqk5FDRMjG4fbZ.NodROYRySZpq';
SET @hash_admin = '$2a$10$0kJCfasY0UHnSsT/lirNOu0eNhBJ5Au22ppVKCG5kahknR/vXs2/K';
SET @hash_demo  = '$2a$10$X9DTRZdVc9skP1jVcTUsLO8cwD0g0Hu4Mv0DYLdSq55LiIm2Mjx1i';

-- rol_id: 1 usuario, 2 admin, 3 super · ocupacion_id: 1 estudiante, 2 docente, 3 personal · carrera_id: ver catálogo
INSERT INTO usuarios (id, nombre, correo, telefono, password_hash, rol_id, ocupacion_id, carrera_id, creado_en) VALUES
  (1,  'Coordinación Algoritmo Verde',  'super@algoritmoverde.mx',       '9980000000', @hash_super, 3, 3, NULL, @hoy - INTERVAL 90 DAY),
  (2,  'Ana Sofía Kú Martínez',         'ana.ku@correo.com',             '9981234567', @hash_demo,  1, 1, 8,    @hoy - INTERVAL 60 DAY),
  (3,  'Valeria Hernández Cruz',        'valeria.hernandez@correo.com',  '9982011001', @hash_demo,  1, 1, 3,    @hoy - INTERVAL 80 DAY),
  (4,  'Diego Alonso Pech',             'diego.alonso@correo.com',       '9982011002', @hash_demo,  1, 1, 8,    @hoy - INTERVAL 80 DAY),
  (5,  'Camila Ortiz May',              'camila.ortiz@correo.com',       '9982011003', @hash_demo,  1, 1, 1,    @hoy - INTERVAL 75 DAY),
  (6,  'Luis Fernando Canul',           'luis.canul@correo.com',         '9982011004', @hash_demo,  1, 1, 10,   @hoy - INTERVAL 75 DAY),
  (7,  'Ximena Balam Tun',              'ximena.balam@correo.com',       '9982011005', @hash_demo,  1, 1, 11,   @hoy - INTERVAL 70 DAY),
  (8,  'Mateo Rodríguez Dzib',          'mateo.rodriguez@correo.com',    '9982011006', @hash_demo,  1, 1, 7,    @hoy - INTERVAL 70 DAY),
  (9,  'Sofía Pech Uc',                 'sofia.pech@correo.com',         '9982011007', @hash_demo,  1, 1, 12,   @hoy - INTERVAL 65 DAY),
  (10, 'Andrés May Chi',                'andres.may@correo.com',         '9982011008', @hash_demo,  1, 1, 4,    @hoy - INTERVAL 65 DAY),
  (11, 'Regina Cauich Poot',            'regina.cauich@correo.com',      '9982011009', @hash_demo,  1, 2, 6,    @hoy - INTERVAL 62 DAY),
  (12, 'Emiliano Ku Pat',               'emiliano.ku@correo.com',        '9982011010', @hash_demo,  1, 1, 5,    @hoy - INTERVAL 62 DAY),
  (13, 'Fernanda Ruiz Chan',            'admin@algoritmoverde.mx',       '9982011011', @hash_admin, 2, 1, 3,    @hoy - INTERVAL 85 DAY);

-- ---------- Campañas ----------

-- tipo_id: 1 Reciclaje, 2 Reforestación, 3 Limpieza, 4 Taller
INSERT INTO campanias (id, titulo, tipo_id, fecha, hora, lugar, descripcion, cupo, puntos_extra, propuesta_por, estado) VALUES
  (1, 'Jornada de reforestación del campus', 2, @hoy - INTERVAL 16 DAY, '08:00', 'Área verde norte, TecNM',       'Plantación de 120 árboles nativos en el área verde norte del campus.',             60,  50, 3,  'Aprobada'),
  (2, 'Reciclatón electrónico',              1, @hoy - INTERVAL 9 DAY,  '09:00', 'Explanada principal, TecNM',    'Trae pilas, cargadores y aparatos que ya no uses. Puntos extra por kilo.',        100, 10, 4,  'Aprobada'),
  (3, 'Taller de compostaje casero',         4, @hoy - INTERVAL 2 DAY,  '11:00', 'Laboratorio de Ing. Ambiental', 'Aprende a hacer composta con residuos orgánicos de tu casa.',                      30,  30, 5,  'Aprobada'),
  (4, 'Limpieza comunitaria de playa',       3, @hoy + INTERVAL 5 DAY,  '07:30', 'Playa Delfines, Zona Hotelera', 'Recolección de residuos en la playa. Se proporcionan guantes y bolsas.',          80,  40, 6,  'Aprobada'),
  (5, 'Reforestación Parque Kabah',          2, @hoy + INTERVAL 12 DAY, '08:00', 'Parque Kabah',                  'Plantación de árboles nativos en el parque. Se proporcionan herramientas.',                          50,  50, 7,  'Aprobada'),
  (6, 'Reciclatón de PET en la Región 94',   1, @hoy + INTERVAL 13 DAY, '10:00', 'Domo de la Región 94',          'Acopio de botellas PET en la colonia. Puntos extra por kilo.',                    70,  5,  8,  'Aprobada'),
  -- Propuesta pendiente: el administrador la aprueba o rechaza
  (7, 'Recolección de aceite de cocina usado', 1, @hoy + INTERVAL 20 DAY, NULL,    'Colonia Supermanzana 63',       'Recolectar aceite usado en botellas cerradas para llevarlo a una planta de biodiésel.', NULL, 0, 5, 'En revisión');

-- Ana ya tiene confirmada su asistencia a la reforestación (le dio puntos).
-- Las demás asistencias a campañas pasadas quedan sin confirmar para que
-- el administrador las confirme.
INSERT INTO inscripciones (usuario_id, campania_id, asistio) VALUES
  (2, 1, 1), (2, 2, 1), (2, 4, 0),
  (3, 1, 0), (3, 4, 0), (3, 5, 0),
  (4, 2, 0), (4, 3, 0), (4, 6, 0),
  (5, 3, 0), (5, 4, 0),
  (6, 1, 0), (6, 4, 0),
  (7, 5, 0), (8, 2, 0), (8, 6, 0), (9, 4, 0), (10, 5, 0);

-- ---------- Entregas y movimientos ----------
-- Ana (usuario de demostración): historial de los últimos dos meses.

INSERT INTO entregas (usuario_id, material_id, kg, punto_id, campania_id, fecha, puntos, registrada_por) VALUES
  (2, 'pet',          4.5,  'tecnm',    NULL, @hoy - INTERVAL 58 DAY, 45,  1),
  (2, 'aluminio',     3.2,  'tajamar',  NULL, @hoy - INTERVAL 51 DAY, 80,  1),
  (2, 'carton',       12.0, 'mercado',  NULL, @hoy - INTERVAL 43 DAY, 48,  1),
  (2, 'vidrio',       6.0,  'mercado',  NULL, @hoy - INTERVAL 36 DAY, 30,  1),
  (2, 'electronicos', 2.5,  'americas', NULL, @hoy - INTERVAL 23 DAY, 100, 1),
  (2, 'electronicos', 3.0,  NULL,       2,    @hoy - INTERVAL 9 DAY,  150, 1),
  (2, 'aluminio',     2.0,  'tecnm',    NULL, @hoy - INTERVAL 1 DAY,  50,  1);

INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES
  (2, @hoy - INTERVAL 60 DAY, 'Bono de bienvenida',                                          100,  'bono'),
  (2, @hoy - INTERVAL 58 DAY, 'Entrega · PET (botellas) 4.5 kg',                             45,   'entrega'),
  (2, @hoy - INTERVAL 51 DAY, 'Entrega · Aluminio (latas) 3.2 kg',                           80,   'entrega'),
  (2, @hoy - INTERVAL 43 DAY, 'Entrega · Cartón y papel 12 kg',                              48,   'entrega'),
  (2, @hoy - INTERVAL 36 DAY, 'Entrega · Vidrio 6 kg',                                       30,   'entrega'),
  (2, @hoy - INTERVAL 30 DAY, 'Canje · Kit de semillas',                                     -120, 'canje'),
  (2, @hoy - INTERVAL 23 DAY, 'Entrega · Pilas y electrónicos 2.5 kg',                       100,  'entrega'),
  (2, @hoy - INTERVAL 16 DAY, 'Campaña · Jornada de reforestación del campus',               50,   'campania'),
  (2, @hoy - INTERVAL 9 DAY,  'Entrega · Pilas y electrónicos 3 kg (Reciclatón electrónico)', 150, 'entrega'),
  (2, @hoy - INTERVAL 1 DAY,  'Entrega · Aluminio (latas) 2 kg',                             50,   'entrega');

-- Comunidad: bono de bienvenida + una entrega grande registrada este mes
-- (con esto se arma el ranking mensual).

INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo)
SELECT id, DATE(creado_en), 'Bono de bienvenida', 100, 'bono' FROM usuarios WHERE id BETWEEN 3 AND 12;

INSERT INTO entregas (usuario_id, material_id, kg, punto_id, fecha, puntos, registrada_por) VALUES
  (3,  'electronicos', 31.0, 'americas', @mes, 1240, 13),
  (4,  'aluminio',     44.2, 'tecnm',    @mes, 1105, 13),
  (5,  'electronicos', 24.5, 'tecnm',    @mes, 980, 13),
  (6,  'aluminio',     36.6, 'tajamar',  @mes, 915, 13),
  (7,  'pet',          87.0, 'palapas',  @mes, 870, 13),
  (8,  'aluminio',     32.4, 'tecnm',    @mes, 810, 13),
  (9,  'pet',          74.5, 'tajamar',  @mes, 745, 13),
  (10, 'electronicos', 13.0, 'americas', @mes, 520, 13),
  (11, 'pet',          41.0, 'tecnm',    @mes, 410, 13),
  (12, 'aluminio',     13.2, 'palapas',  @mes, 330, 13);

INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo)
SELECT e.usuario_id, e.fecha,
       CONCAT('Entrega · ', m.nombre, ' ', TRIM(TRAILING '.0' FROM e.kg), ' kg'),
       e.puntos, 'entrega'
FROM entregas e JOIN materiales m ON m.id = e.material_id
WHERE e.usuario_id BETWEEN 3 AND 12;

-- Las entregas de ejemplo se registraron el mismo día en que se entregaron
-- (si no, aparecerían como registradas hoy y el admin podría anularlas).
UPDATE entregas SET creada_en = fecha;

-- ---------- Canjes ----------

INSERT INTO canjes (usuario_id, recompensa_id, puntos, fecha, estado, entregado_en) VALUES
  (2, 1, 120, @hoy - INTERVAL 30 DAY, 'Entregado',   @hoy - INTERVAL 28 DAY),
  (3, 6, 600, @hoy - INTERVAL 1 DAY,  'Por recoger', NULL);

INSERT INTO movimientos (usuario_id, fecha, concepto, puntos, tipo) VALUES
  (3, @hoy - INTERVAL 1 DAY, 'Canje · Termo Algoritmo Verde', -600, 'canje');

-- ---------- Bitácora (algunas acciones de ejemplo) ----------

INSERT INTO bitacora (usuario_id, accion, detalle, creado_en) VALUES
  (1,  'Cuenta creada',      'Fernanda Ruiz Chan (AV-00013) como administradora',            @hoy - INTERVAL 85 DAY),
  (1,  'Campaña publicada',  'Jornada de reforestación del campus',                         @hoy - INTERVAL 30 DAY),
  (13, 'Entrega registrada', 'Valeria Hernández Cruz (AV-00003) · Pilas y electrónicos 31 kg · +1,240 pts', @mes),
  (13, 'Entrega registrada', 'Diego Alonso Pech (AV-00004) · Aluminio (latas) 44.2 kg · +1,105 pts',        @mes),
  (1,  'Entrega registrada', 'Ana Sofía Kú Martínez (AV-00002) · Aluminio (latas) 2 kg · +50 pts',          @hoy - INTERVAL 1 DAY);

-- ---------- Foro ----------

-- categoria_id: ver catálogo categorias_idea
INSERT INTO ideas (id, usuario_id, categoria_id, titulo, descripcion, creada_en) VALUES
  (1, 4, 3, 'Huerto vertical con composta en la cafetería',
      'Aprovechar los residuos orgánicos de la cafetería para producir composta y alimentar un huerto vertical con hierbas y hortalizas que se usen en el propio comedor.',
      @hoy - INTERVAL 55 DAY),
  (2, 3, 2, 'Bebederos para dejar de comprar botellas',
      'Instalar bebederos con filtro en cada edificio para que la comunidad rellene su termo en lugar de comprar agua embotellada.',
      @hoy - INTERVAL 28 DAY),
  (3, 6, 1, 'Contenedores separados en cada salón',
      'Colocar contenedores pequeños de PET y papel en cada salón, con un responsable por grupo que los lleve al centro de acopio cada viernes.',
      @hoy - INTERVAL 20 DAY),
  (4, 7, 4, 'Mapa de árboles nativos del campus',
      'Identificar con placas y un código QR las especies nativas del campus para que cualquiera conozca su nombre y cuidados.',
      @hoy - INTERVAL 12 DAY);

INSERT INTO votos (usuario_id, idea_id) VALUES
  (2, 2), (3, 1), (5, 1), (6, 1), (7, 1), (8, 1), (9, 1), (10, 1), (11, 1),
  (4, 2), (5, 2), (8, 2), (9, 2), (12, 2),
  (3, 3), (7, 3), (10, 3),
  (5, 4), (12, 4);

INSERT INTO comentarios (idea_id, usuario_id, texto, creado_en) VALUES
  (1, 5, 'Desde Arquitectura podemos ayudar con el diseño de la estructura.', @hoy - INTERVAL 54 DAY),
  (1, 9, '¿Quién se encargaría del mantenimiento en vacaciones?',             @hoy - INTERVAL 52 DAY),
  (2, 8, 'Se podría medir cuántas botellas se ahorran con un contador.',      @hoy - INTERVAL 27 DAY);
