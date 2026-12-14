# Facturación y pagos

**Estado:** límite definido; implementación prevista en la fase 7.

Este módulo será dueño de cargos, facturas, pagos y ajustes, además de sus integraciones financieras. Referenciará pacientes y atenciones por identificador, sin consultar sus bases.

Estructura al implementarse: `http/`, `application/` e `infrastructure/`. Los procesos distribuidos deberán ser idempotentes y definir compensaciones cuando corresponda.
