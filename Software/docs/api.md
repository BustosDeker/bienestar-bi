# API

Base `http://localhost:8787`. JSON; sesión en cookie. Roles: **E** estudiante, **B** bienestar, **D** docente (`ADMIN`).
Filtros comunes (query): `periodo`, `ola` (1–3), `facultad`, `escuela`, `lang` (`es`/`en`).

| Método y ruta | Roles | Descripción |
|---|---|---|
| `POST /api/auth/login` `{correo, rol}` | público | Ingreso de demostración |
| `GET /api/auth/me`, `POST /api/auth/logout` | E B D | Sesión |
| `GET /api/health` | público | Estado |
| `GET /api/meta` | E B D | Catálogos, olas, KPI, medidas, dimensiones, jerarquías |
| `GET /api/kpis` | B D | Los 8 KPI con semáforo, variación, series y escuela × medición |
| `GET /api/kpis/:id/sql` | B D | Consulta que demuestra el KPI |
| `GET /api/reports/:n` (1–8) | B D | Reporte con bloques, filas, celdas y su SQL |
| `POST /api/explore` `{measure, denominator, rows, cols, slicers, filters}` | B D | Explorador; 422 si el cruce no es válido |
| `GET /api/explore/values?dim=` | B D | Valores de una dimensión |
| `GET /api/drivers` | B D | Rankings y correlación de Spearman |
| `GET /api/seguimientos?estado=&escuela=` | B | Solo con consentimiento vigente |
| `PATCH /api/seguimientos/:id` `{estado, observacion, id_responsable, fecha_cierre}` | B | Solo avanza de estado |
| `POST /api/seguimientos/generar` | B | `usp_GenerarSeguimiento` |
| `GET /api/recomendaciones` | E: propias · B D: agregado + índice de aplicación | |
| `PATCH /api/recomendaciones` `{id_recomendacion, estado}` | E | Solo las propias |
| `POST /api/recomendaciones/generar` | E | Recomendaciones por regla |
| `POST /api/ai/recommend` | E | Proveedor `rules` o `bedrock`; guarda el resultado |
| `GET/POST /api/consentimiento` | E | Texto y registro `{acepta_seguimiento}` |
| `GET/POST /api/encuesta` `{respuestas: [{id_item, valor}] × 25}` | E | Formulario y envío |
| `POST /api/interaccion` · `POST /api/actividad` | E | Registros (semana abierta, fecha no futura) |
| `GET /api/semana` · `POST /api/semana/cerrar` `{semana_inicio}` | E | Semanas y cierre |
| `GET /api/mis-resultados` | E | Puntajes, hábitos, semáforo, seguimientos |
| `GET /api/config/reglas` · `PUT` | B D · B | `REGLA_BIENESTAR` |
| `GET /api/config/kpi` · `PUT` | B D · B | `CONFIG_KPI` |
| `GET /api/config/ia` · `PUT` · `POST /api/config/ia/probar` | B D · B · B | `CONFIG_IA`: proveedor, modelo y clave de la IA (clave cifrada, nunca devuelta) |
| `POST /api/etl/run` · `GET /api/etl/runs` · `GET /api/dq` | B D | ETL, auditoría y calidad |
| `POST /api/sql` `{sql}` · `GET /api/sql/examples` | B D | Un `SELECT` sobre el mart (500 filas, 8 s) |

Errores: `400` parámetros, `401` sin sesión, `403` sin permiso o sin consentimiento, `404`, `409` duplicado o semana cerrada, `422` regla de negocio, `429` demasiadas solicitudes.
