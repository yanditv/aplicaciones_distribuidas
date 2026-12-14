# Agenda y citas

**Estado:** límite definido; implementación prevista en la fase 6.

Este módulo será dueño de disponibilidad, reservas, reprogramaciones y cancelaciones. Validará conflictos transaccionalmente y referenciará pacientes por ID global, sin copiar su ficha.

Estructura al implementarse: `http/`, `application/` e `infrastructure/`. Otros módulos no accederán directamente a sus tablas.
