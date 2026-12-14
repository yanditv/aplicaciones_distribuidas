# Plan de implementación del backend en 10 fases

**Audiencia:** equipo de desarrollo de la clínica multisucursal. Usa este plan para implementar el backend en orden y verificar cada entrega antes de avanzar.

Este plan sigue la arquitectura de [Propuesta de infraestructura para la clínica multisucursal](./arquitectura-infraestructura-clinica.md). La solución empieza como un backend Express modular con PostgreSQL; los límites de dominio y propiedad de datos se establecen desde el inicio, pero los microservicios se extraen solo si existe una necesidad comprobable. El plan no presupone que las fases tengan una duración fija.

## Estado de ejecución

| Fase | Estado | Evidencia |
|---|---|---|
| 1. Preparar la base del backend | Completada | Configuración validada al iniciar, documentación local y cinco pruebas HTTP automatizadas. |
| 2. Definir dominios y límites de datos | Completada | Catálogo y scaffolds de dominios, contrato HTTP de Identidad, capas por responsabilidad, versión `/api/v1`, pruebas de casos de uso y guardia automatizada de dependencias entre módulos. |
| 3. Implementar identidad, roles y sucursales | Implementada; activación pendiente | Código, migración, seed y pruebas por rol/sucursal completados. Aplicar migraciones y ejecutar seed en la base objetivo antes de habilitarlo. |
| 4–10 | Pendientes | Sin iniciar. |

## Principios de ejecución

- Mantén la implementación inicial como una aplicación modular, no como servicios distribuidos desde el primer día.
- Asigna a cada dominio la propiedad exclusiva de sus datos. No permitas consultas entre esquemas o bases de otros dominios.
- Protege los datos de pacientes por identidad, rol, sucursal y propósito de acceso. Aplica controles en el servicio que posee los datos, no solo en el gateway.
- Prioriza pruebas, migraciones seguras y observabilidad antes de introducir comunicación asíncrona o extraer servicios.
- Usa datos sintéticos o anonimizados en ambientes de desarrollo y pruebas.
- Trata privacidad, consentimiento, auditoría y retención conforme a las políticas institucionales y normativa aplicable, que deben confirmarse antes de producción.

## Fase 1: Preparar la base del backend

**Objetivo:** tener una base repetible para desarrollar, probar y ejecutar la API existente.

**Trabajo:**

- Revisar la configuración actual de Express, Prisma, PostgreSQL, autenticación y scripts disponibles.
- Definir configuración por ambiente y validar variables requeridas al iniciar.
- Separar configuración, aplicación y arranque del servidor; conservar el estilo actual de módulos ES.
- Definir manejo consistente de errores, validación de entrada y respuestas HTTP.
- Añadir pruebas automatizadas para los flujos de autenticación existentes antes de modificarlos.

**Entregables:** configuración documentada, arranque reproducible local y pruebas de regresión para registro, inicio de sesión y renovación de token.

**Criterio de salida:** el backend inicia contra una base local configurada por ambiente y las pruebas existentes pasan sin credenciales ni secretos incluidos en el repositorio.

## Fase 2: Definir dominios y límites de datos

**Objetivo:** estructurar el código para que los dominios puedan evolucionar independientemente sin crear microservicios prematuros.

**Trabajo:**

- Crear módulos para Identidad y acceso, Pacientes, Agenda, Atención clínica, Sucursales y recursos, Facturación, Notificaciones y Reportes.
- Mantener dentro de cada módulo sus rutas, casos de uso, validaciones y acceso a datos.
- Definir qué módulo es propietario de cada entidad y prohibir importaciones que permitan saltarse sus interfaces.
- Definir identificadores estables, convenciones de auditoría y política de versionado `/api/v1`.
- Escribir decisiones de arquitectura que aclaren qué se mantiene modular y qué condiciones justificarían extraer un servicio.

**Entregables:** estructura modular, mapa de propiedad de datos y contratos iniciales de los dominios.

**Criterio de salida:** los módulos tienen dependencias explícitas y no comparten acceso directo a repositorios de otros dominios.

## Fase 3: Implementar identidad, roles y sucursales

**Objetivo:** autorizar acciones según el usuario y su relación con las sucursales.

**Trabajo:**

- Ampliar el modelo de usuarios con roles, estado de cuenta y membresías a una o varias sucursales.
- Definir permisos diferenciados para administración, recepción, especialistas y otras funciones aprobadas por la institución.
- Añadir middleware de autenticación y autorización reutilizable, incluyendo validación del estado actual del usuario.
- Definir cómo se selecciona la sucursal activa y cómo se valida que el usuario tiene acceso a ella.
- Mantener JWT de acceso de duración limitada; no tratar claims antiguos como fuente definitiva para permisos sensibles.

**Entregables:** migraciones Prisma, reglas de autorización y pruebas positivas y negativas por rol y sucursal.

**Criterio de salida:** el usuario puede realizar solo las acciones y operar en las sucursales autorizadas; los intentos no autorizados devuelven `403` y no exponen datos.

## Fase 4: Crear el registro maestro de pacientes

**Objetivo:** mantener una única ficha de paciente visible desde las sucursales autorizadas.

**Trabajo:**

- Definir el registro administrativo mínimo del paciente y asignarle un identificador global único.
- Evitar que cada sucursal cree una ficha independiente para la misma persona; definir búsqueda y prevención de duplicados.
- Implementar operaciones autorizadas de alta, búsqueda, consulta y actualización mediante API versionada.
- Aplicar permisos por rol y sucursal en el módulo de Pacientes; permitir el acceso multisucursal solo conforme a la política de clínica.
- Separar datos administrativos del paciente de notas, diagnósticos y otros datos clínicos.

**Entregables:** modelo y migraciones de pacientes, endpoints documentados y pruebas de visibilidad entre sucursales.

**Criterio de salida:** un especialista con permiso en otra sucursal consulta el mismo paciente; un usuario sin permiso no puede encontrar ni leer la ficha.

## Fase 5: Implementar auditoría y protección de información clínica

**Objetivo:** hacer trazable el acceso a datos sensibles y limitar la exposición de información.

**Trabajo:**

- Crear registro de auditoría para consultas y cambios sensibles con actor, paciente, sucursal, acción, fecha y resultado.
- Proteger la historia clínica con permisos más estrictos que los datos de contacto y administración.
- Diseñar los casos de uso de Atención clínica sin almacenar notas o diagnósticos en el módulo de Pacientes.
- Excluir contraseñas, tokens y contenido clínico de logs y mensajes que no lo requieran.
- Acordar con la institución consentimiento, retención, acceso de emergencia y tratamiento de datos según normativa aplicable.

**Entregables:** auditoría, políticas verificables y pruebas de acceso y registro de eventos de lectura/escritura.

**Criterio de salida:** toda operación sensible autorizada queda auditada y los intentos denegados se registran conforme a la política definida, sin filtrar contenido clínico.

## Fase 6: Implementar sucursales, recursos y agenda

**Objetivo:** permitir gestionar disponibilidad y citas evitando conflictos entre sucursales y recursos.

**Trabajo:**

- Modelar sucursales, profesionales, consultorios y recursos bajo la propiedad del dominio correspondiente.
- Implementar horarios, disponibilidad, reserva, reprogramación y cancelación de citas.
- Validar permisos de operación por sucursal y las reglas de disponibilidad dentro de una transacción de Agenda.
- Aplicar restricciones de base de datos e idempotencia para evitar dobles reservas y duplicación ante reintentos.
- Referenciar pacientes por identificador; no copiar la ficha completa del paciente a Agenda.

**Entregables:** APIs de sucursales y agenda, migraciones y pruebas concurrentes de reserva.

**Criterio de salida:** dos solicitudes concurrentes no pueden reservar el mismo espacio; la operación respeta la sucursal y mantiene consistencia dentro de Agenda.

## Fase 7: Implementar atención clínica y facturación

**Objetivo:** completar los flujos principales de una atención sin mezclar propiedad de datos.

**Trabajo:**

- Implementar apertura y cierre de atenciones, notas y diagnósticos dentro de Atención clínica.
- Validar el acceso del especialista y la relación asistencial requerida por la política institucional.
- Implementar cargos y facturas en Facturación, referenciando la atención y al paciente mediante identificadores.
- Definir estados y reglas de transición, además de claves de idempotencia en operaciones que puedan repetirse.
- Mantener las transacciones dentro de cada dominio; documentar compensaciones si un flujo cruza dominios.

**Entregables:** APIs clínicas y financieras, pruebas de autorización, reglas de estados y auditoría.

**Criterio de salida:** cada módulo administra sus escrituras y no consulta tablas ajenas; los flujos fallidos no dejan estados ambiguos sin registro.

## Fase 8: Añadir eventos y notificaciones

**Objetivo:** desacoplar tareas posteriores y habilitar integración gradual sin bloquear las operaciones principales.

**Trabajo:**

- Definir esquemas versionados para eventos como `PacienteCreado`, `CitaReservada`, `AtencionFinalizada` y `FacturaEmitida`.
- Introducir una interfaz de publicación y consumo para poder iniciar con una implementación simple y cambiar el broker sin alterar reglas de dominio.
- Persistir eventos pendientes de publicar junto con la transacción del dominio mediante un patrón outbox antes de depender de entrega durable.
- Implementar consumidores idempotentes, reintentos con backoff y cola de mensajes fallidos.
- Implementar Notificaciones como módulo aislado; extraerlo a servicio independiente solo si despliegue o escalado separados lo justifican.

**Entregables:** contratos de eventos, publicación confiable, consumidor de notificaciones y pruebas de duplicados/reintentos.

**Criterio de salida:** una caída de notificaciones no revierte una cita ni una atención; los mensajes pendientes se recuperan y no producen envíos duplicados por reentrega.

## Fase 9: Endurecer resiliencia y observabilidad

**Objetivo:** detectar fallas y limitar su impacto antes de desplegar servicios separados.

**Trabajo:**

- Añadir `X-Correlation-ID` a cada solicitud y propagarlo en llamadas y eventos.
- Incorporar logs estructurados y métricas de latencia, tráfico, errores, saturación y retraso de consumidores.
- Instrumentar trazas distribuidas con OpenTelemetry en las fronteras HTTP y de mensajería.
- Añadir `/health/live` y `/health/ready`, apagado ordenado y límites explícitos de llamadas remotas.
- Configurar timeouts, reintentos acotados con jitter, circuit breakers y degradación para dependencias opcionales.
- Definir alertas, runbooks, respaldo y una prueba de restauración de base de datos.

**Entregables:** telemetría consultable, health checks, políticas de resiliencia y procedimiento de recuperación.

**Criterio de salida:** es posible seguir una solicitud completa por trace/correlation ID, detectar errores operativos y restaurar la base desde un respaldo probado.

## Fase 10: Preparar producción y extraer servicios cuando corresponda

**Objetivo:** desplegar una versión segura y establecer una ruta de extracción gradual, sin convertir el monolito modular en un sistema distribuido por defecto.

**Trabajo:**

- Automatizar integración y despliegue, pruebas de migración y rollback.
- Configurar TLS, gestión de secretos, cifrado de respaldos, límites de recursos y políticas de red.
- Ejecutar pruebas funcionales, de autorización, carga, concurrencia, recuperación y seguridad.
- Desplegar primero la aplicación modular como una unidad, con PostgreSQL y límites de propiedad de datos.
- Evaluar cada candidato a extracción con criterios de autonomía de despliegue, escalado, aislamiento de fallos y capacidad de operación.
- Si se aprueba una extracción, separar almacenamiento y credenciales, publicar contrato de API, instrumentar el servicio y migrar tráfico gradualmente detrás del gateway.

**Entregables:** pipeline, checklist de producción, estrategia de rollback y decisión documentada para cada servicio candidato.

**Criterio de salida:** la aplicación supera pruebas de seguridad y operación, tiene respaldo/restauración, health checks y observabilidad; cualquier servicio extraído se despliega independientemente y no comparte tablas con otros.

## Dependencias y orden

Las fases se ejecutan en el orden indicado, porque las posteriores dependen de contratos, autorización y propiedad de datos. Las fases 4 y 5 deben completarse antes de habilitar acceso real a pacientes o expedientes clínicos. La fase 8 puede desarrollarse en paralelo con funcionalidades de dominio después de acordar los contratos, pero no debe convertirse en requisito síncrono para registrar citas o atenciones.

## Validación final

Antes de dar por terminado el plan, confirma que:

- Un paciente tiene un ID global y puede consultarse desde sucursales permitidas.
- Identidad, rol, sucursal y política de acceso se validan en el dominio propietario.
- La historia clínica está separada de los datos administrativos y sus accesos quedan auditados.
- Ningún módulo o servicio accede directamente a la base de otro.
- Agenda conserva sus invariantes; notificaciones y reportes toleran consistencia eventual.
- Los consumidores de eventos son idempotentes y los mensajes fallidos se pueden recuperar.
- Las llamadas remotas tienen timeout y estrategia ante fallos; el sistema cuenta con health checks.
- Logs, métricas y trazas no exponen información clínica innecesaria.
- El despliegue inicial no introduce Kubernetes, service mesh ni servicios independientes sin justificación operativa.
