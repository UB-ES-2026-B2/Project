# Backend

API mínima del portal inmobiliario, construida con FastAPI y PostgreSQL/PostGIS.

## Contrato actual

- `GET /api/health` devuelve `{"status": "ok"}` cuando la base de datos responde.
- Devuelve `503` si la base de datos no está disponible.
- `GET /api/v1/properties` devuelve el catálogo paginado de la página de inicio.
- `POST /api/auth/register` registra un usuario y devuelve su JWT de acceso.
- `POST /api/auth/login` inicia sesión con email y contraseña y devuelve un JWT nuevo.
- `GET /api/auth/me` devuelve el usuario del token `Authorization: Bearer <jwt>`.
- `POST` / `DELETE /api/v1/favorites/{property_id}` guarda o quita un favorito y `GET /api/v1/favorites` lista los del usuario (requieren token).
- `GET /api/v1/locations/suggest?q=...` sugiere ciudades, barrios y códigos postales para el buscador.
- `GET /api/v1/properties?location_id=...` filtra el catálogo por una de esas ubicaciones.
- `GET /api/v1/properties?bbox=min_lng,min_lat,max_lng,max_lat` filtra el catálogo por los límites WGS84 del mapa; los bordes se incluyen.
- La configuración llega por variables de entorno; no se guardan secretos en el código.

La estructura y el alcance del primer vertical están explicados en
[ARCHITECTURE.md](ARCHITECTURE.md).

## Levantar la API con Docker

1. Abre Docker Desktop y espera a que esté iniciado.
2. Desde la raíz del proyecto, ejecuta:

```bash
docker compose up --build
```

La primera vez descarga las imágenes y tarda unos minutos. Después quedan disponibles:

- API: `http://localhost:8000/api/health`
- Swagger: `http://localhost:8000/api/docs`
- PostgreSQL/PostGIS: `localhost:5432`

Para detener los contenedores, usa `docker compose down` desde la raíz.

## Comprobaciones

Desde `backend/`, con la base de datos levantada:

```bash
pip install -e ".[dev]"
ruff check .
ruff format --check .
pytest --cov=app
```

Las nuevas funcionalidades deben entrar con sus tests y, si cambian la base de datos,
con su migración de Alembic.

## Registro de usuarios (US 4.1.1)

En el `.env` de la raíz, configura `SECRET_KEY` con una clave aleatoria local.
`JWT_ALGORITHM` admite `HS256` (por defecto), `HS384` o `HS512` y
`ACCESS_TOKEN_EXPIRE_MINUTES` debe ser un entero positivo (30 por defecto).
Nunca subas este fichero. Si no hay clave, el registro devuelve `503` y no crea usuarios.
Para ejecutar la API fuera de Docker, exporta estas variables junto con `DATABASE_URL`
o usa un `.env` local dentro de `backend/`.

Al arrancar `docker compose up --build`, Alembic aplica `002_create_users`.
Abre [Swagger](http://localhost:8000/api/docs#/auth/register_api_auth_register_post),
selecciona **Try it out** y ejecuta este cuerpo:

```json
{
  "email": "persona@example.com",
  "password": "contrasenya-segura",
  "full_name": "Persona de prueba"
}
```

Respuesta `201` (token e identificador ilustrativos):

```json
{
  "access_token": "<jwt firmado>",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "email": "persona@example.com",
    "full_name": "Persona de prueba",
    "is_active": true,
    "created_at": "2026-10-30T12:00:00Z"
  }
}
```

El email se normaliza a minúsculas. Repetirlo, incluso cambiando mayúsculas,
devuelve `409`. Los datos incompletos o inválidos devuelven `422`.
`full_name` se puede omitir. La contraseña admite un mínimo de 8 caracteres y un
máximo de 72 bytes UTF-8, sin caracteres NUL; se rechaza el exceso para evitar
el [truncamiento de bcrypt](https://github.com/pyca/bcrypt#maximum-password-length).
La respuesta y los errores de validación no incluyen contraseñas ni hashes.

## Iniciar sesión y consultar el usuario actual

`POST /api/auth/login` acepta JSON `{"email": "...", "password": "..."}` (lo que usa el
frontend) o el formulario OAuth2 `username` + `password`. Por eso el botón
**Authorize** de [Swagger](http://localhost:8000/api/docs) funciona poniendo el email
como *username*. La respuesta `200` tiene la misma forma que la del registro.

```bash
curl -s -X POST http://localhost:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email": "persona@example.com", "password": "contrasenya-segura"}'

curl -s http://localhost:8000/api/auth/me -H "Authorization: Bearer <access_token>"
```

- Email inexistente, contraseña incorrecta o usuario desactivado: `401` con el mismo
  mensaje (`Correo electrónico o contraseña incorrectos`) y cabecera
  `WWW-Authenticate: Bearer`; no se revela qué emails existen.
- `GET /api/auth/me` sin token, con un token mal firmado o caducado, o de un usuario
  borrado o desactivado: `401`.
- El token caduca a los `ACCESS_TOKEN_EXPIRE_MINUTES` minutos. Para proteger otra ruta,
  añade el parámetro `user: CurrentUser` (de `app.api.routes.auth`).
- Sin `SECRET_KEY` configurada, login y `/me` devuelven `503`.

## Favoritos

Requieren `Authorization: Bearer <access_token>` (sin token o con uno no válido: `401`).

| Método y ruta | Respuesta |
|---|---|
| `POST /api/v1/favorites/{property_id}` | `201`. Si ya estaba guardado también `201` (no se duplica) |
| `DELETE /api/v1/favorites/{property_id}` | `204`. Si no estaba guardado también `204` |
| `GET /api/v1/favorites` | `200` `{"property_ids": [3, 1]}`, del más reciente al más antiguo |

Si el inmueble no existe: `404`. Al borrar un usuario o un inmueble se borran sus favoritos
(`ON DELETE CASCADE`, migración `003_create_favorites`).

Las pruebas de autenticación usan PostgreSQL con transacciones que se revierten al
terminar cada prueba; no borran los usuarios locales. Con la base de datos levantada:

```bash
alembic upgrade head
alembic heads
pytest --cov=app
```

## Autocompletado de ubicaciones (US 1.3.1)

`GET /api/v1/locations/suggest?q=gra` devuelve hasta 10 ubicaciones cuyo nombre contiene
`q`, sin distinguir mayúsculas ni acentos. Primero salen las que empiezan por `q`:

```json
[{"id": "5", "name": "Gràcia", "type": "neighborhood"}]
```

- `type` es `city`, `neighborhood` o `postal_code`.
- Con menos de 3 caracteres (sin contar espacios) responde `200 []`, porque el buscador llama
  mientras se escribe. Sin `q` o con más de 100 caracteres: `422`.
- El `id` se pasa a `GET /api/v1/properties?location_id=<id>`. Una ciudad incluye los inmuebles
  de todos sus barrios y códigos postales; un barrio o un código postal, solo los suyos. Un id
  que no existe devuelve una página vacía.

La migración `004_create_locations` crea la tabla `locations` (con `parent_id` hacia la
ciudad), las columnas `neighborhood_id` y `postal_code_id` de `properties`, las extensiones
`pg_trgm` y `unaccent`, y el índice GIN `ix_locations_name_trgm`. También carga Barcelona,
sus barrios L'Eixample, Gràcia y Sants, y sus códigos postales, y enlaza con ellos los tres
inmuebles de ejemplo. Los tests de este endpoint necesitan PostgreSQL (SQLite no tiene
`unaccent` ni `pg_trgm`) e incluyen uno que mide la latencia con 5000 ubicaciones.

## Jerarquía territorial del mapa (US 3.3.1)

`GET /api/v1/locations/hierarchy?lat=41.41&lng=2.15&zoom=13` devuelve los territorios
que contienen el punto, ordenados de región a barrio. Cada breadcrumb incluye `level`,
`name` y `bbox` como `[min_lng, min_lat, max_lng, max_lat]`. Si no se indica `zoom`,
devuelve todos los niveles. Por debajo de 7 muestra región; desde 7, provincia; desde 10,
municipio; y desde 13, barrio. Puntos sobre el mar o fuera de los territorios sembrados
devuelven `{"breadcrumbs": []}`.

La tabla independiente `territories` se crea en `012_create_territories`. Cataluña,
Barcelona (provincia y municipio), Gràcia, L'Eixample y Sants son datos de ejemplo con
bbox aproximados para la demo, no límites administrativos oficiales.

## Resumen de inmueble para el mapa (US 3.4.1)

`GET /api/v1/properties/{property_id}/summary` devuelve `200` con un resumen ligero:

```json
{"id": 1, "title": "Ático con terraza", "price": 420000.5, "currency": "EUR", "surface_m2": 110, "rooms": 3, "bathrooms": 2, "thumbnail_url": "https://example.com/portada.jpg", "is_active": true}
```

`id` es un entero (la clave primaria actual, aunque el ejemplo de Trello usa UUID).
`surface_m2` corresponde a `area` y `rooms` a `bedrooms`. La miniatura es la primera
foto ordenada por `position` e `id`; si no hay fotos, se usa `image_url`, o `null` si
tampoco existe. Un anuncio inactivo responde `200` con `is_active: false`. Un id
inexistente devuelve `404` con `{"detail": "El inmueble no existe"}`; un id inválido
(texto, cero, negativo o superior a 2 147 483 647) devuelve `422`.
## Pines del mapa (US 3.1.1)

`GET /api/v1/properties/map-pins?min_lat=41.37&max_lat=41.41&min_lng=2.13&max_lng=2.18`
devuelve `200` con un `FeatureCollection` GeoJSON. Incluye hasta 500 anuncios activos
con coordenadas dentro de los límites, bordes incluidos, ordenados por `id` ascendente.
Cada `Feature` contiene un `Point` con coordenadas `[longitud, latitud]` y las propiedades
`id`, `price` (número), `title` y `thumbnail_url`. La miniatura usa la primera foto
según `position` e `id`, con `image_url` como alternativa y `null` si no hay imagen.

Los cuatro límites son obligatorios. Las latitudes van de −90 a 90 y las longitudes
de −180 a 180. Cada mínimo debe ser menor o igual que su máximo. `zoom` es un entero
opcional entre 0 y 22 reservado para el futuro agrupamiento de pines. Los parámetros
inválidos o los límites ausentes devuelven `422`.

Al publicar o editar un anuncio se pueden enviar `latitude` y `longitude` juntas.
En una edición, omitir ambas conserva las coordenadas y enviarlas como `null` retira el pin.
