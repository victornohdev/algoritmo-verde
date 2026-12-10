# Algoritmo Verde

Plataforma comunitaria de reciclaje y sustentabilidad del TecNM Campus Cancún.
Proyecto final de Programación Web.

Los usuarios llevan su material reciclable a un punto de acopio o a una campaña;
el administrador lo pesa, lo registra con el **código de reciclador** de la
persona y en ese momento ganan **Eco-Puntos**, que canjean por recompensas
(bebidas, comida, botanas, artículos ecológicos y beneficios). También se inscriben a campañas, proponen las suyas, publican
ideas en el foro y compiten en el ranking mensual.

## Tecnologías

- **Frontend:** HTML, CSS y JavaScript sin frameworks.
- **Backend:** Node.js + Express (API JSON, sesiones con cookie y subida de imágenes con multer).
- **Base de datos:** MySQL 8 o MariaDB 10.6+.

## Instalación

Necesitas **Node.js 18 o más nuevo** y **MySQL** (o MariaDB) encendido.

### 1. Crear la base de datos

Desde la carpeta del proyecto:

```bash
mysql -u root -p < backend/database/schema.sql
```

Crea la base `algoritmo_verde`, todas las tablas y datos de ejemplo.
**Ojo:** si lo vuelves a correr, borra todo y empieza de cero.

> Con **XAMPP** el cliente está en `/opt/lampp/bin/mysql` y se enciende con
> `sudo /opt/lampp/lampp startmysql`; `root` no tiene contraseña, así que el
> `.env` de ejemplo funciona sin cambios:
>
> ```bash
> /opt/lampp/bin/mysql -u root < backend/database/schema.sql
> ```
>
> En Ubuntu/Linux Mint, `root` de MySQL a veces no entra con contraseña. Si
> te pasa, crea un usuario para el proyecto:
>
> ```bash
> sudo mysql < backend/database/schema.sql
> sudo mysql -e "CREATE USER 'algoritmo'@'localhost' IDENTIFIED BY 'una-contraseña';
>                GRANT ALL ON algoritmo_verde.* TO 'algoritmo'@'localhost';"
> ```
>
> y pon ese usuario y contraseña en el `.env` del paso 2.

### 2. Configurar el backend

```bash
cd backend
cp .env.example .env      # luego edita .env con tu usuario y contraseña de MySQL
npm install
```

### 3. Encender el servidor

```bash
npm start                 # o "npm run dev" para que se reinicie al guardar cambios
```

Abre **http://localhost:3000**. Las páginas siempre se abren desde el servidor,
no con doble clic en el archivo, porque necesitan la API.

## Usuarios de prueba

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Superusuario (coordinación) | `super@algoritmoverde.mx` | `super123` |
| Administrador de acopio (Fernanda, alumna) | `admin@algoritmoverde.mx` | `admin123` |
| Usuario (Ana) | `ana.ku@correo.com` | `demo123` |

Los demás usuarios de ejemplo (los del ranking) también usan `demo123`.
También puedes crear una cuenta nueva en **Registrarse**.

## Roles

| Rol | Quién es | Qué hace |
| --- | --- | --- |
| **Usuario** | Cualquier persona | Recicla, canjea, se inscribe a campañas y participa en el foro. |
| **Administrador de acopio** | Alumno encargado del punto de acopio | Registra entregas, anula sus errores del mismo día, entrega canjes y confirma asistencias. Es solo administrador: no tiene billetera ni recicla con esa cuenta. |
| **Superusuario** | Coordinación | Todo lo del administrador, y además cuentas, catálogo, puntos de acopio, campañas, foro y bitácora. |

Reglas de seguridad:

- Los administradores **no reciclan con su cuenta**: no aparecen en la lista para registrar entregas, ni en el ranking, y no reciben bono ni ajustes de puntos. Si un usuario es nombrado administrador, conserva sus puntos y los recupera si vuelve a ser usuario.
- El administrador solo anula entregas que **él registró ese mismo día**; el superusuario, cualquiera.
- Solo el superusuario **ajusta puntos a mano**.
- Las cuentas, recompensas y puntos de acopio **se desactivan, no se borran**, para conservar su historial.
- El superusuario solo se crea desde la base de datos (`schema.sql`). Desde el navegador no se puede crear, modificar ni dar de baja a un superusuario, ni modificar la propia cuenta.
- En cada petición el servidor vuelve a leer el rol y si la cuenta está activa: una baja o un cambio de rol aplica de inmediato, aunque la persona tenga la sesión abierta.
- Cada acción importante queda en la **bitácora** (quién, qué y cuándo).

## Qué puede hacer cada quien

**Usuario** (`frontend/pages/app/`)

| Página | Qué hace |
| --- | --- |
| `inicio.html` | Resumen: saldo, código de reciclador, kg reciclados, últimas entregas, próximas campañas, siguiente recompensa y ranking del mes. |
| `entregas.html` | Mis entregas: código de reciclador, cómo entregar, valores por material e historial (las anuladas aparecen tachadas, con su motivo). |
| `acopio.html` | Puntos de acopio filtrables por material, con mapa y botón “Cómo llegar”. |
| `guia.html` | Qué se recibe y cómo preparar cada material. |
| `campanias.html` | Inscribirse a campañas y proponer una nueva. |
| `foro.html` | Publicar ideas, votar y comentar. |
| `billetera.html` | Saldo, movimientos, catálogo de canje filtrable por categoría y canjes realizados. |
| `perfil.html` | Datos editables, medallas y bitácora de actividad. |

**Administrador de acopio** (`frontend/pages/admin/`; el superusuario también entra)

| Página | Qué hace |
| --- | --- |
| `inicio.html` | Entregas y kg de hoy, las que registraste tú, canjes por entregar y asistencias por confirmar. |
| `entregas.html` | **Registrar entregas:** busca a la persona por código, nombre o correo, elige material, peso, lugar y fecha; los puntos se calculan en vivo y se acreditan al guardar. Historial con buscador y botón **Anular**. |
| `canjes.html` | Marcar como entregadas las recompensas canjeadas. |
| `campanias.html` | **Asistencia:** confirmar quién asistió a una campaña para darle sus puntos. |

**Superusuario** (`frontend/pages/super/`)

| Página | Qué hace |
| --- | --- |
| `inicio.html` | Resumen general: cuentas, reciclaje, pendientes, actividad de cada persona que registra entregas y últimas acciones. |
| `cuentas.html` | Crear cuentas, nombrar o quitar administradores, dar de baja o reactivar, restablecer contraseñas y ajustar puntos. |
| `catalogo.html` | Crear, editar y activar/desactivar recompensas, **subir su imagen** (PNG, JPG o WebP, máx. 2 MB) o elegir una ilustración, y cambiar los puntos por kilo de cada material. |
| `acopio.html` | Crear y editar puntos de acopio (ubicación, horario, materiales que reciben) y activarlos/desactivarlos. |
| `campanias.html` | Publicar campañas directamente, editarlas, eliminarlas y aprobar o rechazar las propuestas. |
| `foro.html` | Eliminar ideas o comentarios inapropiados. |
| `bitacora.html` | Todas las acciones registradas, con buscador. |

## Reglas de los Eco-Puntos

- **Entrega:** `kg × puntos del material`. Si se entregó en una campaña de
  reciclaje, se suman los puntos extra de la campaña por cada kilo.
  El servidor calcula los puntos; no se confía en lo que mande el navegador.
- Las entregas **solo las registra el administrador** al pesar el material, y
  los puntos se acreditan en ese momento. El usuario se identifica con su
  **código de reciclador** (`AV-` + su número de usuario, por ejemplo `AV-00002`).
- **Catálogo:** las recompensas están agrupadas en la tabla `categorias`
  (Bebidas, Comida, Botanas y dulces, Artículos ecológicos, Beneficios). Los
  productos con marcas reales son solo un ejemplo escolar: no hay convenio con
  esas marcas.
- **Campañas que no son de reciclaje:** dan sus puntos cuando el administrador confirma la asistencia.
- **Anular una entrega** (error de captura) descuenta sus puntos con un movimiento de "Anulación" y la entrega deja de contar en kg y en el ranking. No se puede anular si la persona ya gastó esos puntos.
- **Registro:** bono de bienvenida de 100 puntos.
- **Ranking del mes:** puntos ganados por entregas y campañas desde el día 1 del mes.
- El saldo es la suma de todos los movimientos de la billetera; un canje o un
  ajuste nunca puede dejarlo negativo.

## Base de datos

`backend/database/schema.sql` crea 20 tablas, 3 vistas y 3 triggers.

- **Catálogos:** `roles` (usuario, admin, super), `ocupaciones`, `carreras`,
  `tipos_campania` y `categorias_idea`. Los formularios llenan sus listas con
  ellos (`GET /api/catalogos`); agregar una carrera es un `INSERT`, no un cambio
  de código.
- **`usuarios`** guarda solo los datos de la persona y sus llaves foráneas
  (`rol_id`, `ocupacion_id`, `carrera_id`).
- **`anulaciones`** (1 a 1 con `entregas`): las entregas anuladas viven aparte,
  así `entregas` no carga columnas vacías.
- **Llaves foráneas con nombre** (`fk_tabla_columna`) y regla de borrado según el
  caso: `RESTRICT` en el historial (entregas, movimientos, canjes, anulaciones),
  `CASCADE` en lo que no vale sin su dueño (votos, comentarios, inscripciones) y
  `SET NULL` en referencias informativas (bitácora, quién propuso una campaña).
- **Índices** para las consultas frecuentes: saldo e historial por persona,
  ranking del mes, resumen del día, campañas próximas, canjes por entregar.
- **`CHECK`**: teléfono de 10 dígitos, kilos entre 0 y 500, puntos positivos,
  coordenadas dentro de Quintana Roo, toda entrega con lugar.
- **Vistas:** `v_saldos` (saldo = suma de movimientos), `v_usuarios` (persona con
  rol, ocupación y carrera, sin la contraseña) y `v_entregas` (entrega + anulación).
- **Triggers:** solo el personal registra o anula entregas, y solo las cuentas de
  usuario reciclan y canjean, aunque alguien se salte el backend.

## Estructura

```
index.html                     Página principal (pública)
backend/
  database/schema.sql          Script de la base de datos (tablas + datos de ejemplo)
  src/
    server.js                  Servidor Express: API + páginas
    db.js                      Conexión a MySQL
    utilidades.js              Validaciones y errores compartidos
    bitacora.js                Guarda cada acción en la bitácora
    catalogos.js               Lee las tablas catálogo y traduce claves a llaves foráneas
    middlewares/auth.js        Roles: revisa sesión, rol y cuenta activa en cada petición
    rutas/
      auth.js                  Registro, login, logout
      catalogos.js             GET /api/catalogos: listas de los formularios
      estado.js                GET /api/estado: todos los datos del área privada
      usuario.js               Campañas, foro, canjes, perfil
      admin.js                 Panel de acopio: entregas, anulaciones, asistencia, canjes
      super.js                 Coordinación: cuentas, catálogo, acopio, campañas, foro, bitácora
  .env.example                 Configuración de ejemplo
frontend/
  assets/                      Íconos e imágenes
  css/                         base/, components/, pages/ (landing, auth, app)
  js/
    components/                api.js, avisos.js, validacion.js, app-layout.js, admin-layout.js, carrusel.js
    pages/                     registro.js, login.js
    app/                       datos.js + un archivo por página del usuario
    admin/                     Un archivo por página del administrador
    super/                     Un archivo por página del superusuario
  pages/
    auth/                      registro.html, login.html
    app/                       Área del usuario
    admin/                     Panel de acopio (administrador y superusuario)
    super/                     Panel de coordinación (solo superusuario)
```

## API

Todas las respuestas son JSON. Los errores llegan como
`{ "error": "mensaje", "campo": "nombreDelCampo" }`, y el formulario muestra el
mensaje debajo de ese campo.

| Método y ruta | Quién | Qué hace |
| --- | --- | --- |
| `POST /api/auth/registro` | público | Crear cuenta (inicia sesión) |
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/sesion` | público | Sesión |
| `GET /api/catalogos` | público | Roles, ocupaciones, carreras, tipos de campaña y categorías de ideas |
| `GET /api/estado` | usuario | Todos los datos del área privada |
| `POST` / `DELETE /api/campanias/:id/inscripcion` | usuario | Inscribirse / cancelar |
| `POST /api/campanias` | usuario | Proponer campaña |
| `POST /api/ideas` · `/api/ideas/:id/voto` · `/api/ideas/:id/comentarios` | usuario | Foro |
| `POST /api/canjes` | usuario | Canjear recompensa |
| `PUT /api/perfil` | usuario | Editar perfil |
| `GET /api/admin/resumen` | admin, super | Números del panel de acopio |
| `GET /api/admin/entregas/opciones` · `GET /api/admin/entregas?buscar=` · `POST /api/admin/entregas` | admin, super | Formulario, historial y registrar entrega (acredita los puntos) |
| `POST /api/admin/entregas/:id/anular` | admin (lo suyo de hoy), super | Anular una entrega y descontar sus puntos |
| `GET /api/admin/campanias` · `POST .../:id/asistencia` | admin, super | Confirmar asistencia |
| `GET /api/admin/canjes` · `POST .../:id/entregar` | admin, super | Entregar canjes |
| `GET /api/super/resumen` | super | Resumen general y actividad por administrador |
| `GET/POST /api/super/cuentas` · `PUT .../:id/rol` · `.../:id/activo` · `.../:id/password` · `POST .../:id/ajuste` | super | Cuentas |
| `GET /api/super/catalogo` · `POST/PUT /api/super/recompensas` · `PUT .../:id/activa` · `PUT /api/super/materiales/:id` | super | Catálogo y materiales |
| `POST /api/super/imagenes` | super | Subir imagen de producto (multipart, campo `imagen`) |
| `GET/POST /api/super/acopio` · `PUT .../:id` · `PUT .../:id/activo` | super | Puntos de acopio |
| `GET/POST /api/super/campanias` · `PUT/DELETE .../:id` · `POST .../:id/aprobar` · `.../:id/rechazar` | super | Campañas |
| `GET /api/super/foro` · `DELETE /api/super/ideas/:id` · `DELETE /api/super/comentarios/:id` | super | Moderación del foro |
| `GET /api/super/bitacora?buscar=` | super | Bitácora |

## Diseño

- **Logo:** `frontend/assets/icons/logo.svg` (la hoja, vectorizada de `logo.png`).
  En las páginas se dibuja con la clase `.logo-hoja` (`css/components/logo.css`),
  que usa el SVG como máscara: el color es el del texto, así que para cambiarlo
  basta con `color: #fff;` (blanco en el menú lateral y en el pie de página,
  verde en la barra superior).
- **Menú lateral plegable:** el botón de arriba del menú (usuario y
  administrador) lo pliega para mostrar solo los íconos. Cada navegador
  recuerda cómo lo dejaste.
- **Ilustraciones del catálogo:** `frontend/assets/images/recompensas/*.svg`,
  una por recompensa (columna `imagen` de la tabla `recompensas`). Son
  ilustraciones originales, sin logotipos ni diseños de marca. El
  superusuario puede **subir imágenes propias** desde el catálogo (PNG, JPG o
  WebP de hasta 2 MB): se guardan en esa misma carpeta y quedan disponibles en
  la lista. El servidor revisa que el archivo sea de verdad una imagen; SVG no
  se acepta porque puede llevar código.

## Notas

- La página principal (`index.html`) sigue mostrando números y reconocimientos
  de ejemplo escritos en el HTML; no se leen de la base de datos.
- Las sesiones se guardan en la memoria del servidor: al reiniciarlo, todos
  tienen que volver a iniciar sesión. Para un proyecto escolar es suficiente.
