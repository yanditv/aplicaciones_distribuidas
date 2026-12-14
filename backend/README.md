# Backend de la clínica

API construida con Express y Prisma. Este backend se ejecuta como una aplicación modular; no requiere que cada dominio sea un microservicio independiente.

El código de ejecución está en `src/`. Prisma, las pruebas, la configuración local y la documentación permanecen en la raíz de `backend/` porque son recursos de desarrollo y despliegue.

## Requisitos

- Node.js 20 o posterior.
- PostgreSQL compatible con el esquema Prisma.
- Variables de entorno configuradas a partir de `.env.example`.

## Configuración local

1. Instala las dependencias desde el directorio `backend`:

   ```sh
   npm install
   ```

2. Copia `.env.example` a `.env` y configura `DATABASE_URL`, `JWT_SECRET` y `JWT_REFRESH_SECRET` con valores locales. No guardes `.env` ni secretos reales en el repositorio.

3. Inicia PostgreSQL. El `docker-compose.yml` de la raíz publica la base local en el puerto `5439`.

4. Aplica la migración inicial en una base local vacía:

   ```sh
   npm run db:migrate
   ```

   Para desplegar migraciones ya versionadas en un ambiente controlado, ejecuta
   `npm run db:deploy`. No uses una base con información clínica real para desarrollo.

   Si la base ya contiene tablas o datos y todavía no registra el historial de
   migraciones Prisma, no ejecutes la migración inicial sin preparar primero un
   procedimiento de baseline y respaldo. Después de aplicar la migración de
   sesiones, los refresh tokens emitidos por versiones anteriores no tienen una
   sesión persistida; los usuarios deben iniciar sesión de nuevo.

5. Inicia el servidor:

   ```sh
   npm run dev
   ```

   El servidor valida la configuración y la conexión a PostgreSQL antes de escuchar en el puerto indicado por `PORT` (por defecto, `3000`).

Para provisionar la primera sucursal y su cuenta administradora, configura las variables `BOOTSTRAP_*` de `.env.example` y ejecuta `npm run db:seed` después de aplicar las migraciones. Este comando crea una membresía administradora inicial; no lo ejecutes con valores de ejemplo.

## Pruebas

Ejecuta las pruebas automatizadas desde `backend`:

```sh
npm test
```

Las pruebas HTTP y unitarias usan un servidor local efímero y repositorios en memoria; no requieren conectarse a PostgreSQL.

La suite de autenticación cubre validación de registro, normalización de email,
hash de contraseña, intentos de asignar roles mediante propiedades adicionales,
credenciales inválidas, tokens malformados/manipulados/expirados, emisor,
audiencia y algoritmo, sesiones inexistentes, rotación de refresh token y
reutilización concurrente.

El registro público todavía requiere protección contra abuso a nivel de gateway
(límite de solicitudes, protección contra bots y, si corresponde, verificación
de email). Esa política no se implementa mediante límites en memoria del proceso,
porque no sería consistente entre varias instancias.

## Contratos HTTP

- `GET /` devuelve el estado básico de la API.
- Las rutas versionadas de autenticación están bajo `/api/v1/auth`.
- `/api/auth` se conserva como alias temporal para el frontend existente.
- Las rutas protegidas de la API requieren `Authorization: Bearer TOKEN`.
- Las respuestas de error tienen un objeto `error` con `code` y `message`.
- Los cuerpos JSON se limitan a 1 MB.

La ruta raíz es una comprobación funcional básica, no reemplaza las comprobaciones operativas `/health/live` y `/health/ready` previstas para la fase de resiliencia.

## Organización del código

Consulta [`src/modules/README.md`](./src/modules/README.md) para ver los límites de dominio, la propiedad de datos y las reglas de dependencias entre módulos.
