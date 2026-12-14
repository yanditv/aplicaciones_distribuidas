# Reportes

**Estado:** límite definido; implementación prevista en las fases 8 y 10.

Este módulo será dueño de proyecciones de lectura derivadas de eventos y métricas de negocio. No consultará directamente las bases transaccionales de otros módulos y aceptará la latencia de consistencia eventual.

Estructura al implementarse: `application/`, `infrastructure/` y proyecciones reconstruibles desde eventos cuando el diseño lo requiera.
