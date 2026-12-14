# Atención clínica

**Estado:** límite definido; implementación prevista en las fases 5 y 7.

Este módulo será dueño de atenciones, notas, diagnósticos, tratamientos y documentos clínicos. Aplicará permisos reforzados, relación asistencial y auditoría de consultas y cambios. No será dueño de los datos de identidad del paciente.

Estructura al implementarse: `http/`, `application/` e `infrastructure/`. No expondrá datos clínicos a otros módulos sin un caso de uso autorizado.
