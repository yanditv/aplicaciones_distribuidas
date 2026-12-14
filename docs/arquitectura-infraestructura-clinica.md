# Propuesta de infraestructura para la clínica multisucursal

**Audiencia:** equipo de desarrollo y responsables técnicos del sistema. Este documento describe una arquitectura objetivo para gestionar una clínica con varias sucursales y acceso compartido, pero controlado, a los datos de pacientes. No describe una infraestructura ya desplegada.

## Objetivo y alcance

La propuesta permite que especialistas y personal autorizado consulten la ficha de un paciente desde distintas sucursales de la misma clínica. Cada dominio conserva la propiedad exclusiva de sus datos. Las consultas entre dominios pasan por contratos de API o por eventos; ningún servicio accede directamente a la base de datos de otro.

El proyecto observado contiene una API Express, autenticación JWT y PostgreSQL. El esquema Prisma consultado define `Usuario`; aún no se observan módulos clínicos, permisos por sucursal, broker de eventos ni despliegue de microservicios. Por ello, los componentes siguientes son una arquitectura propuesta.

## Diagrama de arquitectura

```mermaid
flowchart LR
    subgraph Clientes
        WEB[Portal web / aplicación clínica]
    end

    WEB --> GW[API Gateway<br/>REST /api/v1<br/>JWT · límites · correlation ID]

    GW --> ID[Identidad y acceso]
    GW --> PAC[Pacientes]
    GW --> AGE[Agenda y citas]
    GW --> CLI[Atención clínica]
    GW --> SUC[Sucursales y recursos]
    GW --> FAC[Facturación y pagos]

    ID --- IDDB[(BD identidad)]
    PAC --- PACDB[(BD pacientes)]
    AGE --- AGEDB[(BD agenda)]
    CLI --- CLIDB[(BD clínica)]
    SUC --- SUCDB[(BD sucursales)]
    FAC --- FACDB[(BD facturación)]

    ID -->|roles y permisos| GW
    GW -->|autorización por rol y sucursal| PAC
    GW -->|autorización clínica reforzada| CLI

    PAC -->|PacienteCreado / PacienteActualizado| BUS[(Broker de eventos)]
    AGE -->|CitaReservada / CitaCancelada| BUS
    CLI -->|AtencionFinalizada| BUS
    FAC -->|FacturaEmitida / PagoConfirmado| BUS
    BUS --> NOT[Notificaciones]
    NOT --- NOTDB[(BD notificaciones)]
    BUS --> REP[Proyecciones de lectura / reportes]
    REP --- REPDB[(BD de reportes)]

    GW -. métricas, logs y trazas .-> OBS[Observabilidad<br/>OpenTelemetry · métricas · logs]
    ID -. métricas, logs y trazas .-> OBS
    PAC -. métricas, logs y trazas .-> OBS
    AGE -. métricas, logs y trazas .-> OBS
    CLI -. métricas, logs y trazas .-> OBS
    SUC -. métricas, logs y trazas .-> OBS
    FAC -. métricas, logs y trazas .-> OBS
    NOT -. métricas, logs y trazas .-> OBS
```

El diagrama muestra límites lógicos y propiedad de datos. En la primera etapa, varios módulos pueden ejecutarse dentro del backend actual; las bases separadas y el broker corresponden a la evolución objetivo, no a componentes que ya existan en el repositorio.

## Servicios y propiedad de datos

| Servicio | Datos que administra | Responsabilidad |
|---|---|---|
| Identidad y acceso | Usuarios, credenciales, roles, permisos y membresías por sucursal | Autenticar usuarios y responder qué acciones pueden realizar. |
| Pacientes | Identificador global del paciente, datos de identidad y contacto, consentimientos | Mantener el registro maestro visible entre sucursales para personal autorizado. |
| Agenda y citas | Horarios, disponibilidad, citas y estados | Reservar, modificar y cancelar citas evitando doble reserva. |
| Atención clínica | Atenciones, notas, diagnósticos, tratamientos y documentos | Gestionar la información clínica con acceso y auditoría reforzados. |
| Sucursales y recursos | Sucursales, consultorios y recursos | Administrar la estructura física y los recursos de la clínica. |
| Facturación y pagos | Facturas, cargos, pagos y ajustes | Gestionar el ciclo financiero e integraciones de pago. |
| Notificaciones | Preferencias y estado de entregas | Enviar avisos de forma asíncrona y reintentar entregas fallidas. |
| Reportes | Proyecciones derivadas de eventos | Consultar indicadores sin leer bases de datos de otros servicios. |

Cada servicio escribe y consulta su propia base. En desarrollo se pueden usar bases o esquemas aislados en una misma instancia PostgreSQL; el aislamiento de producción debe impedir credenciales o consultas cruzadas. No se recomienda desplegar un servicio independiente por tabla.

## Acceso a pacientes entre sucursales

El servicio de Pacientes mantiene un identificador global y único, no uno distinto por sucursal. Un usuario autenticado puede consultar la ficha desde otra sede solo si su rol y política de acceso lo permiten. La sucursal desde la que opera se incluye en el contexto de autorización y auditoría.

La autorización debe aplicar mínimo privilegio:

- Personal de recepción puede consultar los datos administrativos necesarios para gestionar una cita.
- Especialistas autorizados pueden acceder a datos clínicos según su rol, relación asistencial y política institucional.
- La consulta de la historia clínica requiere permisos más estrictos que la consulta de identidad o contacto.
- Cada lectura o modificación sensible registra usuario, paciente, sucursal, acción, fecha y resultado.
- Los tokens no deben ser la única fuente de permisos vigentes por largos períodos. Para decisiones sensibles, validar permisos actuales o usar tokens de corta duración y revocables.
- No incluir contraseñas, tokens ni detalles clínicos en logs, métricas o eventos que no los necesiten.

Los servicios consumidores obtienen los datos mediante endpoints autorizados del servicio de Pacientes. Para vistas frecuentes que combinen varios dominios, se puede construir una proyección de lectura mediante eventos, limitando los datos copiados a los estrictamente necesarios.

## Comunicación y consistencia

Usar REST versionado (`/api/v1`) para solicitudes que necesitan respuesta inmediata, como consultar una ficha o reservar una cita. Limitar los saltos síncronos para evitar que la indisponibilidad de un servicio secundario bloquee la operación principal.

Publicar eventos versionados para acciones que otros servicios procesan después, por ejemplo:

- `PacienteCreado` y `PacienteActualizado`.
- `CitaReservada` y `CitaCancelada`.
- `AtencionFinalizada`.
- `FacturaEmitida` y `PagoConfirmado`.

Las reservas y cambios que requieren invariantes de agenda se validan transaccionalmente dentro de Agenda. Las notificaciones, los reportes y las proyecciones aceptan consistencia eventual. Los consumidores deben ser idempotentes, manejar duplicados y enviar fallos persistentes a una cola de mensajes fallidos. Para un proceso que coordine varios servicios y necesite compensaciones, usar una saga persistente; no usar transacciones distribuidas como mecanismo habitual.

## Seguridad y protección de datos

- Exigir TLS en las comunicaciones externas e internas.
- Validar el JWT, el estado del usuario, el rol y el alcance de sucursal en las rutas protegidas.
- Aplicar autorización en el servicio propietario de datos, además de los controles del gateway.
- Cifrar copias de seguridad y almacenamiento sensible; gestionar secretos fuera del código fuente.
- Mantener auditoría protegida contra modificaciones ordinarias y definir retención según las políticas aplicables.
- Usar datos sintéticos o anonimizados en desarrollo y pruebas.
- Establecer políticas de respaldo, restauración y retención para expedientes clínicos.

La normativa aplicable, los plazos de retención y los requisitos de consentimiento deben confirmarse con la institución y la jurisdicción antes de producción.

## Resiliencia y operación

Toda llamada remota define timeout, límite de reintentos y circuit breaker. Reintentar solo errores transitorios, con backoff y jitter; usar claves de idempotencia para comandos que pueden duplicarse. Cuando Notificaciones o Reportes fallen, conservar el evento para reprocesarlo y mantener disponible la operación clínica principal.

Cada servicio expone comprobaciones de vida y disponibilidad (`/health/live` y `/health/ready`). La disponibilidad debe reflejar que el servicio puede operar con sus dependencias esenciales; una dependencia opcional no debe retirar todo el servicio del tráfico.

Propagar `X-Correlation-ID` en solicitudes y eventos. Instrumentar servicios y broker con OpenTelemetry, logs estructurados y métricas de latencia, volumen, errores, saturación y retraso de consumidores. Definir alertas accionables y runbooks antes de una migración a producción.

## Infraestructura de despliegue

### Etapa inicial

- Backend Express modular, desplegado como una aplicación.
- PostgreSQL con límites claros de propiedad; al separar módulos, usar bases o esquemas y credenciales distintos.
- Contenedores para desarrollo y pruebas; configuración y secretos por entorno.
- Pruebas automatizadas, migraciones controladas, health checks y logs con correlation ID.
- No introducir Kubernetes, service mesh ni un broker distribuido hasta que el equipo y la necesidad operativa lo justifiquen.

### Etapa de extracción de servicios

- Crear pipeline de construcción, pruebas y despliegue independiente por servicio.
- Separar almacenamiento y credenciales del servicio extraído.
- Incorporar broker con entrega durable, reintentos y cola de mensajes fallidos.
- Añadir gateway o proxy de entrada, gestión centralizada de secretos, métricas, logs y trazas.
- Desplegar con réplicas, límites de recursos, health checks y estrategia de rollback. Usar orquestador de contenedores cuando el número de servicios y las necesidades de disponibilidad lo ameriten.
- Proteger las API internas con autenticación de servicio a servicio y políticas de red.

## Plan de evolución

1. Modularizar el backend en dominios y agregar roles, membresías por sucursal y políticas de autorización.
2. Incorporar el modelo de paciente con ID global y endpoints que validen permisos de alcance multisucursal. Añadir pruebas de acceso permitido y denegado.
3. Separar Atención clínica de los datos administrativos del paciente y definir auditoría para lecturas y escrituras sensibles.
4. Añadir eventos y un servicio de Notificaciones como primera extracción, si existe necesidad de despliegue independiente.
5. Extraer otros dominios solo ante necesidades comprobables de escalado, autonomía o aislamiento de fallos. Migrar de forma gradual y retirar el código anterior después de verificar equivalencia.

## Criterios de aceptación

- Un especialista autorizado en una sucursal puede encontrar el mismo paciente desde otra sucursal permitida.
- Un usuario sin permiso recibe una respuesta de acceso denegado y el intento queda auditado según la política.
- Ningún servicio accede directamente a tablas de otro servicio.
- Las fallas de notificación no cancelan una cita confirmada.
- Las solicitudes y mensajes relacionados se pueden seguir mediante correlation ID o trace ID.
- Cada servicio desplegado de manera independiente tiene health checks, límites de tiempo, métricas y una estrategia de recuperación.
