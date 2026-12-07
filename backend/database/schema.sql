-- =====================================================================
-- ALGORITMO VERDE · Base de datos (MySQL 8 / MariaDB 10.6+)
-- ---------------------------------------------------------------------
-- Crea la base de datos, todas las tablas y los datos iniciales.
--
-- Uso (desde la carpeta backend/):
--     mysql -u root -p < database/schema.sql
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
-- (arboles se borra por si quedó de una versión anterior; ya no se usa)
DROP TABLE IF EXISTS bitacora, comentarios, votos, ideas, arboles, canjes, recompensas, categorias,
                     movimientos, entregas, inscripciones, campanias,
                     acopio_materiales, puntos_acopio, materiales, usuarios;
SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- TABLAS
-- =====================================================================

-- Personas registradas. tipo:
--   'usuario' = recicla y canjea.
--   'admin'   = alumno encargado del acopio: registra entregas y entrega canjes.
--               Es solo administrador: no tiene billetera ni recicla con esa cuenta.
--   'super'   = coordinación: gestiona cuentas, catálogo, campañas, foro y bitácora.
-- activo = 0: cuenta dada de baja (no puede entrar; se conserva su historial).
CREATE TABLE usuarios (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  nombre         VARCHAR(100) NOT NULL,
  correo         VARCHAR(120) NOT NULL UNIQUE,
  telefono       VARCHAR(20)  NOT NULL,
  rol            ENUM('estudiante', 'docente', 'personal', 'externo') NOT NULL,
  carrera        VARCHAR(100) NULL,
  password_hash  VARCHAR(100) NOT NULL,
  tipo           ENUM('usuario', 'admin', 'super') NOT NULL DEFAULT 'usuario',
  activo         TINYINT(1)   NOT NULL DEFAULT 1,
  creado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Materiales que se reciben y cuántos Eco-Puntos da cada kilo.
CREATE TABLE materiales (
  id         VARCHAR(20)  PRIMARY KEY,          -- 'pet', 'aluminio', ...
  nombre     VARCHAR(60)  NOT NULL,
  puntos_kg  INT          NOT NULL,
  icono      VARCHAR(40)  NOT NULL              -- clase de Font Awesome
);

CREATE TABLE puntos_acopio (
  id         VARCHAR(20)  PRIMARY KEY,
  nombre     VARCHAR(100) NOT NULL,
  direccion  VARCHAR(150) NOT NULL,
  horario    VARCHAR(80)  NOT NULL,
  lat        DECIMAL(9,6) NOT NULL,
  lon        DECIMAL(9,6) NOT NULL,
  activo     TINYINT(1)   NOT NULL DEFAULT 1        -- 0 = ya no recibe material
);

-- Qué materiales recibe cada punto de acopio (relación muchos a muchos).
CREATE TABLE acopio_materiales (
  punto_id     VARCHAR(20) NOT NULL,
  material_id  VARCHAR(20) NOT NULL,
  PRIMARY KEY (punto_id, material_id),
  FOREIGN KEY (punto_id)    REFERENCES puntos_acopio(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materiales(id)    ON DELETE CASCADE
);

-- Campañas. Las que proponen los usuarios entran 'En revisión' y el
-- administrador las aprueba (fijando hora, cupo y puntos) o rechaza.
-- puntos_extra: en Reciclaje se suma por kilo; en las demás, por participar.
CREATE TABLE campanias (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  titulo          VARCHAR(120) NOT NULL,
  tipo            ENUM('Reciclaje', 'Reforestación', 'Limpieza', 'Taller') NOT NULL,
  fecha           DATE         NOT NULL,
  hora            TIME         NULL,
  lugar           VARCHAR(150) NOT NULL,
  descripcion     TEXT         NOT NULL,
  cupo            INT          NULL,
  puntos_extra    INT          NOT NULL DEFAULT 0,
  propuesta_por   INT          NULL,
  estado          ENUM('En revisión', 'Aprobada', 'Rechazada') NOT NULL DEFAULT 'En revisión',
  motivo_rechazo  VARCHAR(255) NULL,
  creada_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (propuesta_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- asistio = 1 cuando el administrador confirma la asistencia (da los puntos).
CREATE TABLE inscripciones (
  usuario_id   INT NOT NULL,
  campania_id  INT NOT NULL,
  inscrito_en  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  asistio      TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, campania_id),
  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)  ON DELETE CASCADE,
  FOREIGN KEY (campania_id) REFERENCES campanias(id) ON DELETE CASCADE
);

-- Entregas de material. El usuario lleva su reciclaje a un punto de acopio o a
-- una campaña de reciclaje; el administrador lo pesa y registra la entrega.
-- Al registrarla se crean los Eco-Puntos en movimientos (en la misma operación).
CREATE TABLE entregas (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id     INT          NOT NULL,
  material_id    VARCHAR(20)  NOT NULL,
  kg             DECIMAL(6,1) NOT NULL,
  punto_id       VARCHAR(20)  NULL,
  campania_id    INT          NULL,
  fecha          DATE         NOT NULL,
  puntos         INT          NOT NULL,
  registrada_por INT          NULL,             -- administrador que la pesó y registró
  creada_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Anulación (error de captura): los puntos se descuentan con un movimiento 'anulacion'.
  anulada          TINYINT(1)   NOT NULL DEFAULT 0,
  motivo_anulacion VARCHAR(255) NULL,
  anulada_por      INT          NULL,
  anulada_en       DATETIME     NULL,
  FOREIGN KEY (usuario_id)     REFERENCES usuarios(id)      ON DELETE CASCADE,
  FOREIGN KEY (material_id)    REFERENCES materiales(id),
  FOREIGN KEY (punto_id)       REFERENCES puntos_acopio(id) ON DELETE SET NULL,
  FOREIGN KEY (campania_id)    REFERENCES campanias(id)     ON DELETE SET NULL,
  FOREIGN KEY (registrada_por) REFERENCES usuarios(id)      ON DELETE SET NULL,
  FOREIGN KEY (anulada_por)    REFERENCES usuarios(id)      ON DELETE SET NULL
);

-- Billetera: cada fila suma (o resta) puntos. El saldo es la suma de todas.
CREATE TABLE movimientos (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT          NOT NULL,
  fecha       DATE         NOT NULL,
  concepto    VARCHAR(200) NOT NULL,
  puntos      INT          NOT NULL,
  tipo        ENUM('bono', 'entrega', 'campania', 'canje', 'ajuste', 'anulacion') NOT NULL,
  creado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Categorías del catálogo de recompensas (Bebidas, Comida, ...).
CREATE TABLE categorias (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(40) NOT NULL UNIQUE,
  icono   VARCHAR(40) NOT NULL,
  orden   INT         NOT NULL DEFAULT 0          -- orden en que se muestran
);

CREATE TABLE recompensas (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  categoria_id  INT          NOT NULL,
  nombre        VARCHAR(80)  NOT NULL,
  descripcion   VARCHAR(200) NOT NULL,
  puntos        INT          NOT NULL,
  icono         VARCHAR(40)  NOT NULL,
  imagen        VARCHAR(60)  NULL,             -- archivo en frontend/assets/images/recompensas/
  activa        TINYINT(1)   NOT NULL DEFAULT 1,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id)
);

-- puntos se guarda aparte por si después cambia el precio de la recompensa.
CREATE TABLE canjes (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id     INT  NOT NULL,
  recompensa_id  INT  NOT NULL,
  puntos         INT  NOT NULL,
  fecha          DATE NOT NULL,
  estado         ENUM('Por recoger', 'Entregado') NOT NULL DEFAULT 'Por recoger',
  entregado_en   DATETIME NULL,
  FOREIGN KEY (usuario_id)    REFERENCES usuarios(id)    ON DELETE CASCADE,
  FOREIGN KEY (recompensa_id) REFERENCES recompensas(id)
);

-- Foro de ideas
CREATE TABLE ideas (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id   INT          NOT NULL,
  titulo       VARCHAR(100) NOT NULL,
  categoria    VARCHAR(40)  NOT NULL,
  descripcion  TEXT         NOT NULL,
  creada_en    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE votos (
  usuario_id  INT NOT NULL,
  idea_id     INT NOT NULL,
  PRIMARY KEY (usuario_id, idea_id),               -- un voto por persona
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  FOREIGN KEY (idea_id)    REFERENCES ideas(id)    ON DELETE CASCADE
);

CREATE TABLE comentarios (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  idea_id     INT          NOT NULL,
  usuario_id  INT          NOT NULL,
  texto       VARCHAR(300) NOT NULL,
  creado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (idea_id)    REFERENCES ideas(id)    ON DELETE CASCADE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- Bitácora: quién hizo qué y cuándo (lo revisa el superusuario).
CREATE TABLE bitacora (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT          NULL,                   -- quién hizo la acción
  accion      VARCHAR(40)  NOT NULL,               -- 'Entrega registrada', 'Cuenta dada de baja', ...
  detalle     VARCHAR(255) NOT NULL,
  creado_en   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- =====================================================================
-- DATOS INICIALES
-- =====================================================================

SET @hoy = CURDATE();
SET @mes = DATE_FORMAT(@hoy, '%Y-%m-01');   -- primer día del mes actual

-- ---------- Catálogos ----------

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

INSERT INTO usuarios (id, nombre, correo, telefono, rol, carrera, password_hash, tipo, creado_en) VALUES
  (1,  'Coordinación Algoritmo Verde', 'super@algoritmoverde.mx',    '9980000000', 'personal',   'Coordinación ambiental',          @hash_super, 'super',   @hoy - INTERVAL 90 DAY),
  (2,  'Ana Sofía Kú Martínez',        'ana.ku@correo.com',          '9981234567', 'estudiante', 'Ing. en Sistemas Computacionales', @hash_demo, 'usuario', @hoy - INTERVAL 60 DAY),
  (3,  'Valeria Hernández Cruz',       'valeria.hernandez@correo.com', '9982011001', 'estudiante', 'Ing. Ambiental',              @hash_demo, 'usuario', @hoy - INTERVAL 80 DAY),
  (4,  'Diego Alonso Pech',            'diego.alonso@correo.com',    '9982011002', 'estudiante', 'Ing. en Sistemas',                @hash_demo, 'usuario', @hoy - INTERVAL 80 DAY),
  (5,  'Camila Ortiz May',             'camila.ortiz@correo.com',    '9982011003', 'estudiante', 'Arquitectura',                    @hash_demo, 'usuario', @hoy - INTERVAL 75 DAY),
  (6,  'Luis Fernando Canul',          'luis.canul@correo.com',      '9982011004', 'estudiante', 'Ing. Industrial',                 @hash_demo, 'usuario', @hoy - INTERVAL 75 DAY),
  (7,  'Ximena Balam Tun',             'ximena.balam@correo.com',    '9982011005', 'estudiante', 'Lic. en Administración',          @hash_demo, 'usuario', @hoy - INTERVAL 70 DAY),
  (8,  'Mateo Rodríguez Dzib',         'mateo.rodriguez@correo.com', '9982011006', 'estudiante', 'Ing. en Mecatrónica',             @hash_demo, 'usuario', @hoy - INTERVAL 70 DAY),
  (9,  'Sofía Pech Uc',                'sofia.pech@correo.com',      '9982011007', 'estudiante', 'Lic. en Turismo',                 @hash_demo, 'usuario', @hoy - INTERVAL 65 DAY),
  (10, 'Andrés May Chi',               'andres.may@correo.com',      '9982011008', 'estudiante', 'Ing. Civil',                      @hash_demo, 'usuario', @hoy - INTERVAL 65 DAY),
  (11, 'Regina Cauich Poot',           'regina.cauich@correo.com',   '9982011009', 'docente',    'Ing. en Gestión Empresarial',     @hash_demo, 'usuario', @hoy - INTERVAL 62 DAY),
  (12, 'Emiliano Ku Pat',              'emiliano.ku@correo.com',     '9982011010', 'estudiante', 'Ing. Electromecánica',            @hash_demo, 'usuario', @hoy - INTERVAL 62 DAY),
  (13, 'Fernanda Ruiz Chan',           'admin@algoritmoverde.mx',    '9982011011', 'estudiante', 'Ing. Ambiental',                  @hash_admin, 'admin',   @hoy - INTERVAL 85 DAY);

-- ---------- Campañas ----------

INSERT INTO campanias (id, titulo, tipo, fecha, hora, lugar, descripcion, cupo, puntos_extra, propuesta_por, estado) VALUES
  (1, 'Jornada de reforestación del campus', 'Reforestación', @hoy - INTERVAL 16 DAY, '08:00', 'Área verde norte, TecNM',       'Plantación de 120 árboles nativos en el área verde norte del campus.',             60,  50, 3,  'Aprobada'),
  (2, 'Reciclatón electrónico',              'Reciclaje',     @hoy - INTERVAL 9 DAY,  '09:00', 'Explanada principal, TecNM',    'Trae pilas, cargadores y aparatos que ya no uses. Puntos extra por kilo.',        100, 10, 4,  'Aprobada'),
  (3, 'Taller de compostaje casero',         'Taller',        @hoy - INTERVAL 2 DAY,  '11:00', 'Laboratorio de Ing. Ambiental', 'Aprende a hacer composta con residuos orgánicos de tu casa.',                      30,  30, 5,  'Aprobada'),
  (4, 'Limpieza comunitaria de playa',       'Limpieza',      @hoy + INTERVAL 5 DAY,  '07:30', 'Playa Delfines, Zona Hotelera', 'Recolección de residuos en la playa. Se proporcionan guantes y bolsas.',          80,  40, 6,  'Aprobada'),
  (5, 'Reforestación Parque Kabah',          'Reforestación', @hoy + INTERVAL 12 DAY, '08:00', 'Parque Kabah',                  'Plantación de árboles nativos en el parque. Se proporcionan herramientas.',                          50,  50, 7,  'Aprobada'),
  (6, 'Reciclatón de PET en la Región 94',   'Reciclaje',     @hoy + INTERVAL 13 DAY, '10:00', 'Domo de la Región 94',          'Acopio de botellas PET en la colonia. Puntos extra por kilo.',                    70,  5,  8,  'Aprobada'),
  -- Propuesta pendiente: el administrador la aprueba o rechaza
  (7, 'Recolección de aceite de cocina usado', 'Reciclaje',   @hoy + INTERVAL 20 DAY, NULL,    'Colonia Supermanzana 63',       'Recolectar aceite usado en botellas cerradas para llevarlo a una planta de biodiésel.', NULL, 0, 5, 'En revisión');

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

INSERT INTO ideas (id, usuario_id, titulo, categoria, descripcion, creada_en) VALUES
  (1, 4, 'Huerto vertical con composta en la cafetería', 'Residuos orgánicos',
      'Aprovechar los residuos orgánicos de la cafetería para producir composta y alimentar un huerto vertical con hierbas y hortalizas que se usen en el propio comedor.',
      @hoy - INTERVAL 55 DAY),
  (2, 3, 'Bebederos para dejar de comprar botellas', 'Reducción de plástico',
      'Instalar bebederos con filtro en cada edificio para que la comunidad rellene su termo en lugar de comprar agua embotellada.',
      @hoy - INTERVAL 28 DAY),
  (3, 6, 'Contenedores separados en cada salón', 'Reciclaje',
      'Colocar contenedores pequeños de PET y papel en cada salón, con un responsable por grupo que los lleve al centro de acopio cada viernes.',
      @hoy - INTERVAL 20 DAY),
  (4, 7, 'Mapa de árboles nativos del campus', 'Reforestación',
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
