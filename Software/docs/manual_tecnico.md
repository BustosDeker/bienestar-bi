# Manual técnico

## Arquitectura

```
React + Vite (PWA)  ──/api──►  Hono (Node 20, adaptador Lambda)  ──►  SQL Server
   ECharts, TanStack                 zod, mssql, JWT                    BienestarOLTP (25 tablas)
                                     proveedor IA: rules | bedrock      Mart_Bienestar (constelación)
```

## Base de datos (`Datos/`, ejecutar en este orden)

| Archivo | Contenido |
|---|---|
| `01_oltp.sql` | OLTP: 25 tablas, trigger de rango de respuestas, índices, catálogos y reglas |
| `seed/01_seed_oltp.sql` | Datos sintéticos (generados por `seed/generar_seed.py`, semilla fija) |
| `02_mart.sql` | 9 dimensiones, 7 hechos, `CONFIG_KPI`, `AUDITORIA_ETL` |
| `03_etl.sql` | **ETL único** `usp_ETL_Completo`: dimensiones con «Preparando datos» + `MERGE … WHEN NOT MATCHED` y hechos con `DELETE + INSERT … SELECT`. Al correr el archivo se crea y se ejecuta; incluye su verificación |
| `04_kpi.sql` | `fn_Semaforo`, `vw_KPI_*`, `vw_Calendario` |
| `05_app.sql` | Vistas en vivo (`v_umbrales`, `v_hechoBienestar`, `v_hechoHabitoSemanal`), `usp_GenerarSeguimiento` y consultas de los perfiles |
| `seed/02_seed_acompanamiento.sql` | Seguimientos y recomendaciones de apoyo de demostración |
| `06_security.sql` | Usuarios de mínimos privilegios |

`Software/infra/init-db.sh` los ejecuta y lanza el ETL. `seed/verificar.sql` muestra KPI, calibración y conciliación.

### Hechos y grano
`Hecho_Bienestar` (encuesta completa) · `Hecho_Dominio` (encuesta × dominio) · `Hecho_Interaccion` (interacción) · `Hecho_Actividad` (actividad) · `Hecho_HabitoSemanal` (semana cerrada) · `Hecho_Seguimiento` y `Hecho_Recomendacion` (estado actualizado con MERGE).

## API (`Software/api/src`)

| Archivo | Responsabilidad |
|---|---|
| `app.ts` | Rutas y matriz de permisos |
| `lib/model.ts` | Medidas, dimensiones, jerarquías y matriz de cruces válidos |
| `lib/kpi.ts` | Los 8 KPI y su consulta demostrativa |
| `lib/reports.ts` | Reportes 1–8 con `GROUPING SETS` y drill-across |
| `lib/explore.ts`, `lib/drivers.ts` | Explorador y asociaciones |
| `lib/student.ts`, `lib/bienestar.ts` | Perfiles |
| `lib/sqllab.ts` | Validación y ejecución de solo lectura |
| `ai/` | `RecommendationProvider`: `rules` y `bedrock` |

El perfil Estudiante lee las vistas `v_hecho*` (en vivo desde el OLTP), por lo que ve sus datos sin esperar al ETL. El perfil Bienestar lee los hechos: refleja los cambios al ejecutar el ETL.

## Web (`Software/web/src`)
`pages/` (perfil Bienestar), `pages/student/`, `components/`, `lib/`, `content/evidence.ts` (texto del informe). Las traducciones se editan en `scripts/i18n.py` (`npm run i18n`).

## Calidad
- Unitarias: semáforo (incluido sentido MENOR), KPI como cociente, matriz, k-anonimato, laboratorio SQL, IA, permisos.
- Integración (BD aislada): autorización, consentimiento, suficiencia, alerta y variación con `LAG`, cierre semanal, ETL idempotente, **consistencia de cada KPI entre resumen, reportes y consulta SQL**.
- E2E con Playwright y capturas a 1440 y 390 px, claro y oscuro.

## Cambiar reglas o umbrales
Se editan en la app (Bienestar). Los umbrales del semáforo actúan al instante; las reglas de suficiencia y alerta requieren ejecutar el ETL. Los seguimientos ya abiertos no se borran.
