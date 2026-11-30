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
- **Backend:** Node.js + Express (API JSON y sesiones con cookie).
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

| Tipo | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@algoritmoverde.mx` | `admin123` |
| Usuario | `ana.ku@correo.com` | `demo123` |

Los demás usuarios de ejemplo (los del ranking) también usan `demo123`.
También puedes crear una cuenta nueva en **Registrarse**.

## Qué puede hacer cada quien

**Usuario** (`frontend/pages/app/`)

| Página | Qué hace |
| --- | --- |
| `inicio.html` | Resumen: saldo, código de reciclador, kg reciclados, últimas entregas, próximas campañas, siguiente recompensa y ranking del mes. |
| `entregas.html` | Mis entregas: código de reciclador, cómo entregar, valores por material e historial (solo consulta). |
| `acopio.html` | Puntos de acopio filtrables por material, con mapa y botón “Cómo llegar”. |
| `guia.html` | Qué se recibe y cómo preparar cada material. |
| `campanias.html` | Inscribirse a campañas y proponer una nueva. |
| `foro.html` | Publicar ideas, votar y comentar. |
| `billetera.html` | Saldo, movimientos, catálogo de canje filtrable por categoría y canjes realizados. |
| `perfil.html` | Datos editables, medallas y bitácora de actividad. |

**Administrador** (`frontend/pages/admin/`)

| Página | Qué hace |
| --- | --- |
| `inicio.html` | Entregas y kg de hoy, pendientes (propuestas, canjes), impacto total y últimas entregas. |
| `entregas.html` | **Registrar entregas:** busca a la persona por código, nombre o correo, elige material, peso de la báscula, lugar y fecha; los puntos se calculan en vivo y se acreditan al guardar. Historial con buscador. |
| `campanias.html` | Aprobar propuestas (hora, cupo y puntos) o rechazarlas, y **confirmar asistencia** para dar los puntos por participar. |
| `canjes.html` | Marcar como entregadas las recompensas canjeadas. |
| `usuarios.html` | Buscar usuarios (también por código), ver su saldo y **ajustar Eco-Puntos** (bonos o correcciones, por ejemplo si se registró mal un peso). |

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
- **Registro:** bono de bienvenida de 100 puntos.
- **Ranking del mes:** puntos ganados por entregas y campañas desde el día 1 del mes.
- El saldo es la suma de todos los movimientos de la billetera; un canje o un
  ajuste nunca puede dejarlo negativo.

## Estructura

```
index.html                     Página principal (pública)
backend/
  database/schema.sql          Script de la base de datos (tablas + datos de ejemplo)
  src/
    server.js                  Servidor Express: API + páginas
    db.js                      Conexión a MySQL
    utilidades.js              Validaciones y errores compartidos
    middlewares/auth.js        Protege rutas de usuario y de administrador
    rutas/
      auth.js                  Registro, login, logout
      estado.js                GET /api/estado: todos los datos del área privada
      usuario.js               Campañas, foro, canjes, perfil
      admin.js                 Todo lo del panel del administrador (incluye registrar entregas)
  .env.example                 Configuración de ejemplo
frontend/
  assets/                      Íconos e imágenes
  css/                         base/, components/, pages/ (landing, auth, app)
  js/
    components/                api.js, avisos.js, validacion.js, app-layout.js, admin-layout.js, carrusel.js
    pages/                     registro.js, login.js
    app/                       datos.js + un archivo por página del usuario
    admin/                     Un archivo por página del administrador
  pages/
    auth/                      registro.html, login.html
    app/                       Área del usuario
    admin/                     Panel del administrador
```

## API

Todas las respuestas son JSON. Los errores llegan como
`{ "error": "mensaje", "campo": "nombreDelCampo" }`, y el formulario muestra el
mensaje debajo de ese campo.

| Método y ruta | Quién | Qué hace |
| --- | --- | --- |
| `POST /api/auth/registro` | público | Crear cuenta (inicia sesión) |
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/sesion` | público | Sesión |
| `GET /api/estado` | usuario | Todos los datos del área privada |
| `POST` / `DELETE /api/campanias/:id/inscripcion` | usuario | Inscribirse / cancelar |
| `POST /api/campanias` | usuario | Proponer campaña |
| `POST /api/ideas` · `/api/ideas/:id/voto` · `/api/ideas/:id/comentarios` | usuario | Foro |
| `POST /api/canjes` | usuario | Canjear recompensa |
| `PUT /api/perfil` | usuario | Editar perfil |
| `GET /api/admin/resumen` | admin | Números del panel |
| `GET /api/admin/entregas/opciones` | admin | Personas, materiales, puntos y campañas para el formulario |
| `GET /api/admin/entregas?buscar=` · `POST /api/admin/entregas` | admin | Historial y registrar entrega (acredita los puntos) |
| `GET /api/admin/campanias` · `POST .../:id/aprobar` · `.../:id/rechazar` · `.../:id/asistencia` | admin | Campañas |
| `GET /api/admin/canjes` · `POST .../:id/entregar` | admin | Canjes |
| `GET /api/admin/usuarios` · `POST .../:id/ajuste` | admin | Usuarios y ajustes de puntos |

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
  ilustraciones originales, sin logotipos ni diseños de marca. Para usar una
  foto propia, guárdala en esa carpeta y cambia el nombre del archivo en la
  columna `imagen`.

## Notas

- La página principal (`index.html`) sigue mostrando números y reconocimientos
  de ejemplo escritos en el HTML; no se leen de la base de datos.
- Las sesiones se guardan en la memoria del servidor: al reiniciarlo, todos
  tienen que volver a iniciar sesión. Para un proyecto escolar es suficiente.
