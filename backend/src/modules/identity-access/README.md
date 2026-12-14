# Contrato de Identidad y acceso

Este módulo administra usuarios y autenticación. Su persistencia se implementa en `infrastructure/user.repository.js`; los casos de uso están en `application/auth.service.js`; las rutas HTTP están en `http/auth.routes.js`.

## Endpoints versionados

Todas las rutas se montan bajo `/api/v1`.

| Método y ruta | Autenticación | Entrada | Resultado |
|---|---|---|---|
| `POST /api/v1/auth/register` | Pública | `{ "nombre": "Ana", "email": "ana@example.com", "password": "mínimo 8 caracteres" }` | `201`; usuario público y tokens. |
| `POST /api/v1/auth/login` | Pública | `{ "email": "ana@example.com", "password": "..." }` | `200`; usuario público y tokens. |
| `POST /api/v1/auth/refresh-token` | Refresh token en el cuerpo | `{ "refreshToken": "..." }` | `200`; tokens rotados. El token anterior queda revocado. |
| `GET /api/v1/identity/me` | Bearer access token | Sin cuerpo | `200`; identidad, membresías activas y sucursal activa. |
| `POST /api/v1/identity/active-branch` | Bearer access token | `{ "sucursalId": 2, "refreshToken": "..." }` | `200`; sucursal seleccionada y tokens rotados para ese contexto. |
| `POST /api/v1/identity/memberships` | Bearer token, sucursal activa y rol administrador | `{ "usuarioId": 12, "rol": "ESPECIALISTA" }` | `201`; membresía asignada en la sucursal activa. |

El usuario público contiene `id`, `nombre`, `email` y `activo`. La respuesta de login añade `sucursales`, con ID, código, nombre y rol de cada membresía activa. Nunca se devuelve el hash de contraseña. La respuesta de autenticación incluye `accessToken`, `refreshToken`, `tokenType` y `expiresIn`.

Los roles se asignan por sucursal: `ADMINISTRADOR`, `RECEPCIONISTA` o `ESPECIALISTA`. El registro público no acepta un rol, un estado de cuenta ni una sucursal enviados por el cliente. Las cuentas nuevas quedan sin membresías hasta que un administrador de una sucursal las autorice.

Las rutas operativas deben incluir `requireActiveBranch` y los roles admitidos. El middleware consulta el estado actual del usuario y de la membresía en cada solicitud protegida; el rol no se confía desde claims del JWT. El administrador solo asigna membresías dentro de la sucursal activa de su propio token.

Los errores de negocio usan el formato `{ "error": { "code": "...", "message": "..." } }`. Los códigos HTTP incluyen `400` para entrada inválida, `401` para credenciales o tokens no válidos, `409` para email duplicado y `500` para errores internos.

## Compatibilidad

Se mantienen temporalmente `POST /api/auth/{register,login,refresh-token}` y `GET /api/usuarios/me` para el cliente que ya los consume. Las nuevas integraciones deben usar las rutas `/api/v1`. Retira los alias antiguos después de migrar los clientes y comunicar el cambio.

## Reglas del módulo

- Este módulo es el único dueño de `Usuario` y el único que usa su repositorio.
- La capa HTTP adapta solicitudes y respuestas; las reglas de registro, inicio de sesión y renovación viven en los casos de uso.
- Los casos de uso dependen de la interfaz del repositorio inyectada, no de Prisma.
- Cada refresh token emitido tiene una sesión persistida de un solo uso; al renovarlo, el repositorio consume la sesión de forma atómica.
- La membresía es propia de Identidad y acceso; los datos maestros de sucursal se mantienen mínimos hasta la fase 6.
- Otro módulo debe solicitar capacidades a través de una interfaz pública; no debe importar `user.repository.js` ni leer la tabla `usuarios`.

## Provisionar la primera sucursal

Después de aplicar las migraciones, configura `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_BRANCH_CODE` y `BOOTSTRAP_BRANCH_NAME` en el entorno local. Ejecuta `npm run db:seed` desde `backend/` para crear o verificar la sucursal inicial y su administrador. El seed no cambia la contraseña de una cuenta existente y falla si la membresía existente no es de administrador activa. No uses una contraseña de ejemplo en producción.

Las cuentas existentes conservan su contraseña y estado, pero no reciben una sucursal automáticamente. Un administrador debe asignar sus membresías de forma explícita.
