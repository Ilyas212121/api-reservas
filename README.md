# Reservas de citas: web y API

Aplicación web y API REST para gestionar **reservas de citas de un negocio** (por ejemplo, una barbería). Los usuarios se registran, inician sesión y reservan citas; los administradores gestionan los servicios y ven y gestionan todas las reservas.

> **In English:** a web app and REST API for booking appointments at a small business (React + Fastify): JWT authentication, user and admin roles, business rules, and a database constraint that makes double booking impossible. Node 22, Fastify, TypeScript, PostgreSQL and Drizzle, with 114 tests, OpenAPI docs, Docker and CI.

Proyecto de prácticas desarrollado como estudiante de 2.º de DAW.

## Capturas

|                             Reservar                             |                     Administración                     |                                Móvil                                |
| :--------------------------------------------------------------: | :----------------------------------------------------: | :-----------------------------------------------------------------: |
| ![Elegir servicio, día y hora libre](docs/capturas/reservar.png) | ![Agenda del día y servicios](docs/capturas/admin.png) | <img src="docs/capturas/movil.png" alt="Versión móvil" width="220"> |

![Documentación interactiva de la API en /docs](docs/capturas/swagger.png)

![Respuesta a una reserva que se solapa con otra](docs/capturas/solape.png)

## La web

Hecha con **React, TypeScript y Tailwind CSS** (carpeta `web/`):

- Reservar en tres pasos: servicio, día y hora, viendo **solo los huecos libres**.
- Mis citas, con su estado y opción de cancelar.
- Portada con horario y «abierto ahora», resumen de la reserva y botón **Añadir al calendario** (.ics).
- Avisos y confirmaciones propios, sin ventanas del navegador.
- La demo arranca con citas ficticias para que la agenda no salga vacía.
- Panel de administración: carga de los próximos 7 días, agenda del día, confirmar o cancelar, ingresos previstos y gestión de servicios.
- Cuentas de demostración que entran con un clic y diseño adaptado al móvil.

## Funcionalidades

- **Usuarios**: registro, login y consulta del propio perfil (`/me`). Dos roles: `user` y `admin`.
- **Servicios** (nombre, duración en minutos, precio, activo): cualquiera puede listarlos; solo el admin puede crear, editar y borrar.
- **Reservas** (usuario, servicio, fecha y hora de inicio, estado `pending`, `confirmed` o `cancelled`):
  - El usuario crea, lista y cancela **solo sus** reservas.
  - El admin lista todas, filtra por día y estado, y confirma o cancela.
  - Reglas de negocio: no se puede reservar en el pasado, no se permiten solapes y la cita debe caber en el **horario laboral configurable** (días y horas).
- **Paginación y filtros** en los listados.
- **Errores JSON con formato único** y códigos HTTP coherentes: 400, 401, 403, 404, 409, 422 (y 429 por límite de peticiones).
- **Documentación OpenAPI/Swagger** en `/docs`.

## Stack

| Área               | Tecnología                                    |
| ------------------ | --------------------------------------------- |
| Web                | React 19, Vite, TypeScript y Tailwind CSS     |
| Runtime y lenguaje | Node.js 22, TypeScript en modo estricto       |
| Framework HTTP     | Fastify 5                                     |
| Base de datos      | PostgreSQL 16, Drizzle ORM y migraciones SQL  |
| Validación         | Zod (también genera la documentación OpenAPI) |
| Autenticación      | JWT (access token) y contraseñas con argon2id |
| Seguridad          | helmet, rate limiting, CORS configurable      |
| Tests              | Vitest y Supertest contra un PostgreSQL real  |
| Calidad            | ESLint (typescript-eslint) y Prettier         |
| Contenedores y CI  | Docker, Docker Compose y GitHub Actions       |

## Ejecutar con Docker Compose

Requisitos: Docker con Docker Compose.

```bash
docker compose up --build
```

Esto levanta PostgreSQL y la API, aplica las migraciones y carga los datos de ejemplo. La web queda en <http://localhost:3000> y la documentación de la API en <http://localhost:3000/docs>.

> Para cambiar la clave JWT de desarrollo: `JWT_SECRET=<tu clave de 32+ caracteres> docker compose up --build`. Para no cargar los datos de ejemplo: `SEED_ON_START=false`.

### Credenciales de ejemplo (SOLO para desarrollo)

| Rol   | Email               | Contraseña   |
| ----- | ------------------- | ------------ |
| admin | `admin@example.com` | `Admin1234!` |
| user  | `user@example.com`  | `User1234!`  |

Son datos públicos de prueba. **No uses el seed con estas credenciales en un entorno real.** En producción el seed se niega a ejecutarse salvo que se defina `ALLOW_SEED=true`.

## Ejecutar sin Docker (desarrollo)

Requisitos: Node.js 22+ y un PostgreSQL accesible.

```bash
npm install
cp .env.example .env        # y ajusta DATABASE_URL y JWT_SECRET
npm run db:migrate          # aplica las migraciones
npm run db:seed             # datos de ejemplo (opcional)
npm run dev                 # arranca con recarga automática
```

La web, en otra terminal:

```bash
cd web && npm install && npm run dev   # http://localhost:5173
```

## Tests

```bash
npm test
```

No necesitas tener PostgreSQL ni Docker: los tests arrancan un **PostgreSQL real embebido y temporal**, aplican las migraciones y lo destruyen al terminar. Si defines `TEST_DATABASE_URL`, usan esa base de datos en su lugar (así lo hace el CI).

Hay **114 tests** de la API: 51 unitarios (reglas de negocio, permisos, horarios, zonas horarias, servicios con repositorios simulados, configuración) y 63 de integración (endpoints completos contra la base de datos real). Entre otros, comprueban:

- registro y login, hash de contraseña (nunca en claro ni en las respuestas) y que no se puede uno autoasignar el rol admin;
- permisos por rol (401/403) y **aislamiento entre usuarios**: un usuario no ve, cancela ni confirma reservas de otro;
- el flujo completo de una reserva (crear, listar, confirmar, cancelar y liberar el hueco);
- no reservar en el pasado, fuera de horario o en solape, incluso con **dos peticiones simultáneas** al mismo hueco;
- paginación, filtros, rate limiting, CORS y cabeceras de seguridad;
- que el OpenAPI generado es válido.

Otros comandos: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`.

## Endpoints

Autenticación: cabecera `Authorization: Bearer <token>` (el token lo devuelve el login). Ejemplos de peticiones en [`requests.http`](requests.http).

| Método | Ruta                    | Acceso        | Descripción                                                                                            |
| ------ | ----------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| GET    | `/health`               | Público       | Estado de la API                                                                                       |
| POST   | `/auth/register`        | Público       | Registro (siempre con rol `user`)                                                                      |
| POST   | `/auth/login`           | Público       | Login; devuelve token y usuario                                                                        |
| GET    | `/me`                   | Autenticado   | Perfil del usuario                                                                                     |
| GET    | `/services`             | Público       | Listar servicios (`page`, `pageSize`, `active`, `search`)                                              |
| GET    | `/services/:id`         | Público       | Ver un servicio                                                                                        |
| GET    | `/availability`         | Público       | Horas libres de un día (`serviceId`, `date`)                                                           |
| POST   | `/services`             | Admin         | Crear servicio                                                                                         |
| PATCH  | `/services/:id`         | Admin         | Editar servicio (parcial)                                                                              |
| DELETE | `/services/:id`         | Admin         | Borrar servicio (409 si tiene reservas)                                                                |
| POST   | `/bookings`             | Autenticado   | Crear reserva propia                                                                                   |
| GET    | `/bookings`             | Autenticado   | Listar reservas: el usuario las suyas; el admin todas (`status`, `date`, `userId`, `page`, `pageSize`) |
| GET    | `/bookings/:id`         | Dueño o admin | Ver una reserva (404 si es de otro)                                                                    |
| POST   | `/bookings/:id/cancel`  | Dueño o admin | Cancelar una reserva                                                                                   |
| POST   | `/bookings/:id/confirm` | Admin         | Confirmar una reserva pendiente                                                                        |
| GET    | `/docs`                 | Público       | Swagger UI (el JSON está en `/docs/json`)                                                              |

### Formato de error

```json
{ "error": { "code": "SLOT_TAKEN", "message": "Ese hueco ya está ocupado por otra reserva" } }
```

Los errores de validación incluyen `details` con el campo y el motivo. Códigos: `400` parámetros o JSON mal formados, `401` no autenticado, `403` sin permiso, `404` no existe, `409` conflicto (email repetido, hueco ocupado, transición de estado inválida, servicio con reservas), `422` datos inválidos o regla de negocio incumplida (pasado, fuera de horario, servicio inactivo), `429` demasiadas peticiones.

## Variables de entorno

Copia `.env.example` a `.env` (el `.env` real nunca se sube al repositorio).

| Variable                           | Obligatoria | Por defecto              | Descripción                                                   |
| ---------------------------------- | ----------- | ------------------------ | ------------------------------------------------------------- |
| `DATABASE_URL`                     | Sí          | —                        | Cadena de conexión a PostgreSQL                               |
| `JWT_SECRET`                       | Sí          | —                        | Secreto de firma de los JWT (mínimo 32 caracteres)            |
| `JWT_EXPIRES_IN`                   | No          | `1h`                     | Caducidad del token                                           |
| `PORT` / `HOST`                    | No          | `3000` / `0.0.0.0`       | Dirección de escucha                                          |
| `NODE_ENV`                         | No          | `development`            | `development`, `test` o `production`                          |
| `LOG_LEVEL`                        | No          | `info`                   | Nivel de log                                                  |
| `CORS_ORIGIN`                      | No          | vacío (CORS desactivado) | Orígenes permitidos separados por comas, o `*`                |
| `TRUST_PROXY`                      | No          | `false`                  | `true` solo si hay un proxy de confianza delante              |
| `RATE_LIMIT_AUTH_MAX`              | No          | `10`                     | Peticiones máximas a login/registro por ventana               |
| `RATE_LIMIT_AUTH_WINDOW_SECONDS`   | No          | `60`                     | Duración de la ventana                                        |
| `BUSINESS_OPEN` / `BUSINESS_CLOSE` | No          | `09:00` / `20:00`        | Horario laboral (HH:MM, hora local del negocio)               |
| `BUSINESS_DAYS`                    | No          | `1,2,3,4,5,6`            | Días laborables (1 = lunes ... 7 = domingo)                   |
| `BUSINESS_TIMEZONE`                | No          | `Europe/Madrid`          | Zona horaria IANA del negocio                                 |
| `SEED_ON_START`                    | No          | —                        | Solo en Docker: `true` carga los datos de ejemplo al arrancar |

Si falta una variable obligatoria o tiene un valor inválido, la API **no arranca** y muestra el motivo.

## Arquitectura

Código por capas, sin lógica de negocio en las rutas:

```
src/
├─ app.ts, server.ts        # construcción y arranque de Fastify (composición de dependencias)
├─ config/                  # variables de entorno validadas y horario laboral
├─ db/                      # esquema Drizzle, migraciones SQL, seed
├─ plugins/                 # errores, seguridad (helmet, CORS, rate limit), JWT, Swagger
├─ modules/
│  ├─ auth/                 # rutas -> servicio -> (repositorio de users)
│  ├─ users/                # rutas, servicio, repositorio
│  ├─ services/             # rutas, servicio, repositorio, esquemas
│  └─ bookings/             # rutas, servicio, repositorio, rules.ts (reglas puras)
└─ shared/                  # errores, paginación, zonas horarias
web/                        # la web: React + Vite (src/vistas tiene las pantallas)
tests/
├─ unit/                    # reglas de negocio y servicios con repositorios simulados
└─ integration/             # endpoints contra PostgreSQL real
```

Las **rutas** solo validan la entrada (Zod) y llaman al **servicio**; el servicio aplica las reglas y usa el **repositorio**, el único que habla con la base de datos.

## Decisiones técnicas

- **La web la sirve la propia API** (`WEB_DIR`): un solo contenedor y sin CORS.
- **Los huecos libres los calcula el servidor** con las mismas reglas que validan la reserva, así que la web nunca ofrece una hora que se vaya a rechazar, salvo que alguien se adelante.
- **Fastify en vez de Express**: validación por esquemas integrada, buen rendimiento y generación de OpenAPI a partir de los mismos esquemas Zod que validan las peticiones, de modo que la documentación no se desincroniza.
- **Drizzle en vez de Prisma**: TypeScript puro, SQL cercano y migraciones versionadas sin paso de generación de cliente.
- **argon2id** para las contraseñas: algoritmo recomendado por OWASP, más resistente a ataques con GPU que bcrypt. La sal va incluida en el hash.
- **Solapes garantizados por la base de datos**: además de comprobarlo en el servicio (para dar un error claro), una restricción `EXCLUDE` de PostgreSQL sobre `tstzrange` impide dos reservas activas solapadas aunque lleguen dos peticiones a la vez. Se asume **un único profesional**, por lo que el solape es global. Las reservas contiguas (una acaba cuando empieza la otra) están permitidas.
- **Horario laboral en hora local del negocio**: se evalúa con la zona horaria configurada (`Intl`), por lo que respeta el cambio de hora de verano. Una cita debe empezar y acabar el mismo día dentro del horario.
- **404 en vez de 403 para reservas ajenas**: no se revela si existe una reserva de otro usuario.
- **El rol nunca viene del cliente**: todo registro público es `user`. El primer admin sale del seed.
- **Login resistente a enumeración**: mismo error exista o no el email, y se calcula el hash en ambos casos para no delatarlo por el tiempo de respuesta.
- **Reloj inyectable** en el servicio de reservas: permite probar «reservar en el pasado» sin depender de la fecha real.
- **Cambios de estado atómicos**: la actualización comprueba el estado previo en la propia sentencia SQL para evitar carreras.
- **Formato de error único** y errores 5xx sin detalles internos.

## Mejoras futuras

- Refresh tokens y cierre de sesión (ahora solo hay access token con caducidad corta).
- Varios profesionales o recursos, con disponibilidad propia y huecos libres por cada uno.
- Notificaciones por correo de confirmación y cancelación.
- Recuperación de contraseña y verificación de email.
- Despliegue de una demo pública (la API ya está preparada con Dockerfile y variables de entorno; hoy no hay demo desplegada).
- Métricas, trazas y tests de carga.

## Autor

**Ilyas Benbraitit Karim**, estudiante de Desarrollo de Aplicaciones Web (2º DAW). Busco empresa para hacer las prácticas.

- GitHub: [@Ilyas212121](https://github.com/Ilyas212121)

Proyecto desarrollado con ayuda de herramientas de inteligencia artificial.

## Licencia

[MIT](LICENSE)
