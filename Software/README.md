# Bienestar BI · G3 (Unidad 3, Inteligencia de Negocios)

**Evaluación del Bienestar Subjetivo en Estudiantes Universitarios y de su Mejora con Interacción Social Significativa y Actividad Física: Solución de Inteligencia de Negocios con Recomendaciones de Inteligencia Artificial, 2026**

## Instalación local

Requisitos: Docker Desktop, Node.js 20 o superior (Python 3 solo para regenerar los datos).

```bash
# 1) SQL Server + scripts de Datos/ + datos sintéticos + ETL (la primera vez descarga ~1,5 GB)
cd Software/infra
cp .env.example .env            # Windows: copy .env.example .env
docker compose up -d            # espera a que el contenedor bienestar-init termine ("Listo.")

# 2) API (puerto 8787)
cd ../api
cp .env.example .env
npm install
npm run dev

# 3) Web (puerto 5173)
cd ../web
npm install
npm run dev                     # http://localhost:5173
```

Producción local: `npm run build && npm run preview` en `web/` (puerto 4173, con proxy a la API).

- SQL Server queda en `localhost:14330` (cámbialo con `DB_PORT`).
- Reiniciar los datos: `docker compose down -v && docker compose up -d`.
- Si venías de la versión anterior, su volumen `infra_sqldata` no se toca; la versión nueva usa `infra_sqldata_v2`. Copia de nuevo `api/.env.example` a `api/.env`.

## Cuentas de demostración

El ingreso pide **correo y perfil**, sin contraseña (`AUTH_DEMO=true`).

| Perfil | Correo | Qué puede hacer |
|---|---|---|
| Estudiante | `estudiante1001@demo.edu` (1001 a 1360) | Solo lo suyo: consentimiento, encuesta, registros, cierre semanal, resultados, recomendaciones y seguimiento |
| Bienestar | `bienestar@demo.edu` | Resumen, reportes, explorador, seguimientos, recomendaciones, drivers, ETL, reglas, laboratorio SQL y evidencia |

Casos preparados: **1001** a **1012** tienen la medición 3 y la semana del 30-nov pendientes (1001 muestra una caída del SWLS y seguimientos); **1359** y **1360** son nuevos (ven el consentimiento).

**Fecha de la demostración:** `APP_TODAY=2026-12-07` (la medición 3 está abierta). Déjala vacía para usar la fecha del sistema; la semilla está fechada en 2026-II.

## Variables de entorno (`api/.env.example`)

| Variable | Para qué | Local |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_ENCRYPT`, `DB_TRUST_CERT` | Conexión a SQL Server | `localhost`, `14330`, `false`, `true` |
| `DB_API_USER/PASSWORD` | API: lee mart y OLTP; escribe solo registros, consentimiento, seguimiento, recomendaciones y configuración | `bienestar_api` |
| `DB_ETL_USER/PASSWORD` | Ejecuta `usp_ETL_Completo` | `bienestar_etl` |
| `DB_LAB_USER/PASSWORD` | Laboratorio SQL: solo lectura del mart, sin `cod_estudiante` | `bienestar_sqllab` |
| `AUTH_SECRET` | Firma de la sesión (obligatoria en producción, 16+ caracteres) | valor de desarrollo |
| `AUTH_DEMO` | Ingreso sin contraseña. En producción es `false` por defecto | `true` |
| `APP_TODAY` | Fecha "de hoy" para la demostración | `2026-12-07` |
| IA | **Se configura en la aplicación** (Configuración > Asistente de IA, rol Bienestar): proveedor, modelo y clave, con botón *Probar conexión*. Por defecto, solo reglas. | `rules` |

## Pruebas

```bash
cd Software/api && npm run db:test && npm test     # BD de prueba aislada (puerto 14331), unitarias + integración
cd ../web && npm test                              # traducciones ES/EN
npm run build && npm run e2e                       # Playwright (antes: npm run db:test en api/)
npm run capturas                                   # 80 capturas en docs/capturas
bash scripts/lighthouse.sh                         # requiere API y preview en marcha
```

`npm run db:test` recrea la base de prueba; ejecútalo antes de cada corrida de E2E. Para borrarla: `bash infra/test-db.sh down`.

## Documentación

[Manual de usuario](docs/manual_usuario.md) · [Manual técnico](docs/manual_tecnico.md) · [API](docs/api.md) · [Decisiones y correcciones](docs/decisiones.md) · [Cambios para el informe](docs/cambios_informe.md) · [Privacidad y límites](docs/privacidad.md) · [Despliegue en AWS](docs/despliegue.md) (no ejecutado).
