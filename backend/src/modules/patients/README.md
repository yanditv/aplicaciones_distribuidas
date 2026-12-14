# Pacientes

**Estado:** límite definido; implementación prevista en la fase 4.

Este módulo será dueño del identificador global del paciente, datos administrativos, contacto y consentimientos. No almacenará historia clínica. Publicará casos de uso para alta, búsqueda y consulta autorizada, con acceso multisucursal controlado.

Estructura al implementarse: `http/`, `application/` y `infrastructure/`. Ningún otro módulo leerá o escribirá sus tablas directamente.
