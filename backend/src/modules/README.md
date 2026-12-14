# Módulos del backend

El backend se despliega inicialmente como una sola aplicación Express. Cada módulo representa una capacidad del negocio y define la propiedad de sus datos. El catálogo establece los límites objetivo; los módulos aún no implementados se desarrollan en las fases funcionales correspondientes.

| Módulo | Estado | Datos bajo su propiedad |
|---|---|---|
| `identity-access` | Implementado inicialmente | Usuarios, credenciales y autenticación. Roles y membresías por sucursal se incorporan en la fase 3. Contratos en [`identity-access/README.md`](./identity-access/README.md). |
| `patients` | Pendiente, fase 4 | Registro maestro del paciente, identificación, contacto y consentimientos. |
| `scheduling` | Pendiente, fase 6 | Disponibilidad, recursos de agenda y citas. |
| `clinical-care` | Pendiente, fases 5 y 7 | Atenciones, notas, diagnósticos, tratamientos y documentos clínicos. |
| `branches-resources` | Pendiente, fase 6 | Sucursales, profesionales, consultorios y recursos. |
| `billing` | Pendiente, fase 7 | Cargos, facturas, pagos y ajustes. |
| `notifications` | Pendiente, fase 8 | Preferencias y estado de entrega de notificaciones. |
| `reporting` | Pendiente, fases 8 y 10 | Proyecciones y vistas de lectura derivadas de eventos. |

## Reglas de dependencias

- La aplicación raíz (`app.js`) compone routers; no contiene reglas de negocio de los módulos.
- Cada módulo organiza sus interfaces HTTP, casos de uso y adaptadores de persistencia dentro de su propio directorio.
- Un módulo no importa repositorios, modelos Prisma ni archivos internos de otro módulo.
- Para obtener información de otro dominio, usa su interfaz pública en el monolito modular; al extraer servicios, reemplázala por un contrato API o evento versionado.
- `config/`, `middleware/` y `utils/` contienen capacidades técnicas compartidas, no reglas de negocio compartidas.
- `Usuario` pertenece exclusivamente a `identity-access`. Ningún módulo distinto escribe o consulta directamente esa tabla.
- Prisma usa una base PostgreSQL en la etapa inicial. La propiedad lógica por módulo no autoriza consultas cruzadas; la separación física se realiza al extraer un servicio.

## Contratos HTTP

- Las nuevas rutas de la API se publican bajo `/api/v1`.
- Los cambios compatibles se incorporan dentro de la versión existente.
- Un cambio incompatible requiere una versión nueva y una migración documentada.
- Las rutas sin versión que ya consume el frontend se mantienen como alias temporales hasta migrar al cliente.

### Contratos disponibles

| Método y ruta | Acceso | Uso |
|---|---|---|
| `POST /api/v1/auth/register` | Público | Registra un usuario. |
| `POST /api/v1/auth/login` | Público | Inicia sesión. |
| `POST /api/v1/auth/refresh-token` | Público con refresh token | Renueva los tokens. |
| `GET /api/v1/identity/me` | JWT de acceso | Devuelve el usuario autenticado. |

Las rutas equivalentes `/api/auth/*` y `GET /api/usuarios/me` se mantienen temporalmente para compatibilidad. Los errores usan `{ "error": { "code": "...", "message": "..." } }`.
