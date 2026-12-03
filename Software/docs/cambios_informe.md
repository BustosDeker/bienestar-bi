# Cambios que debe recoger el informe Word

La aplicación y los scripts ya reflejan esta versión. El Word todavía describe la anterior: estas son las tablas y textos a actualizar.

## Resumen del cambio

| Antes | Ahora |
|---|---|
| 10 KPI | **9 KPI** (5 de medición, 3 de factores —horas y calidad de la interacción, días de actividad— y 1 de alerta) |
| 8 dimensiones, 6 hechos, 20 medidas | **9 dimensiones, 7 hechos, 24 medidas** |
| `DimNivelBienestar` | **`DimTrayectoria`** (nivel, cambio y uso de recomendaciones) |
| — | **`DimDominio`** y **`Hecho_Dominio`** |

## KPI (Tablas 12 y 14, trazabilidad de la Tabla 4)

| Código | KPI | Fórmula | Bueno / Regular / Malo |
|---|---|---|---|
| KPI-01 | Nivel de satisfacción con la vida | ΣPuntajeSWLS ÷ ΣNroEncuestas | ≥ 26 / 20 a < 26 / < 20 |
| KPI-02 | Balance afectivo | ΣBalanceAfectivo ÷ ΣNroEncuestas | ≥ +6 / 0 a < +6 / < 0 |
| KPI-03 | Nivel de florecimiento | ΣPuntajeFlorecimiento ÷ ΣNroEncuestas | ≥ 44 / 35 a < 44 / < 35 |
| KPI-04 | Índice de bienestar suficiente (0 a 1) | ΣBienestarSuficiente ÷ ΣNroEncuestas | ≥ 0.70 / 0.50 a < 0.70 / < 0.50 |
| **KPI-05** | **Índice de cambio neto (−1 a +1)** (nuevo) | **ΣCambioSWLS ÷ ΣNroConVariacion** | **≥ +0.10 / 0 a < +0.10 / < 0** |
| KPI-06 | Horas semanales de interacción significativa (antes KPI-05) | ΣHorasSemana ÷ ΣNroRegistrosSemana | ≥ 10 / 5 a < 10 / < 5 |
| KPI-07 | Días semanales de actividad física | ΣDiasActividadFisica ÷ ΣNroRegistrosSemana | ≥ 3 / 1 a < 3 / < 1 |
| KPI-09 | **Calidad de las interacciones** (1 a 5) | ΣValoracionInteraccion ÷ ΣNroInteracciones | ≥ 4 / 3 a < 4 / < 3 |
| KPI-08 | **Índice de alerta** (antes «índice de seguimiento») (0 a 1) | ΣAlertaBienestar ÷ ΣNroEncuestas | < 0.10 / 0.10 a 0.20 / > 0.20 (menor es mejor) |

**Salen como KPI:** índice de cierre de seguimientos (antes KPI-09) e índice de aplicación de recomendaciones (antes KPI-10). Siguen en el modelo y en el reporte 8; el de aplicación se declara como indicador de gestión que mide uso, no efecto.

**Vuelve como KPI-09:** la calidad relacional (antes KPI-06), ahora «Calidad de las interacciones» (valoración media de 1 a 5, ΣValoracionInteraccion ÷ ΣNroInteracciones). Es la medida de calidad del vínculo que pide el marco de Waldinger y Schulz (2023) y complementa a las horas del KPI-06; su valor coincide con el total del Reporte 3, bloque B.

Objetivos: OE1 → KPI-01 a 05; OE2 → KPI-06 y KPI-09; OE3 → KPI-07; OE4 → KPI-08 y las recomendaciones (que se evalúan con el análisis del Reporte 8, bloque B).

Respaldo para anotar en la Tabla 12: KPI-05 → Liu (2022) y Zaninotto et al. (2025), que estudian el cambio entre mediciones; los umbrales del cambio y de todo el semáforo siguen siendo propuestas a calibrar.

## Medidas nuevas (Tablas 9, 16, 19 y 22)

| Medida | Origen | Cálculo | Hecho |
|---|---|---|---|
| CambioSWLS | ENCUESTA_BIENESTAR, OLA_MEDICION, REGLA_BIENESTAR | +1 si el SWLS mejora `CAMBIO_RELEVANTE` puntos (4) o más respecto de la ola anterior; −1 si empeora esos puntos o más; 0 si se mantiene o es la primera ola | Hecho_Bienestar |
| NroConVariacion | ENCUESTA_BIENESTAR | 1 si hay una ola anterior con la que comparar; 0 en la primera | Hecho_Bienestar |
| DominioSuficiente | PuntajeSWLS, BalanceAfectivo, PuntajeFlorecimiento y REGLA_BIENESTAR | 1 si el dominio alcanza su umbral; 0 si no | Hecho_Dominio |
| NroEvaluaciones | ENCUESTA_BIENESTAR | 1 por dominio evaluado (3 por encuesta completa) | Hecho_Dominio |

Matriz de la Tabla 19: las dos primeras se analizan por Estudiante, Programa Académico, Tiempo y Trayectoria; las dos últimas por Estudiante, Programa Académico, Tiempo y Dominio.

## Dimensiones y hechos (Tablas 10, 18, 21 y 22 y figuras)

- **DimTrayectoria** sustituye a DimNivelBienestar: `DominiosSuficientes` (0 a 3), `CategoriaBienestar`, `CategoriaCambio` (Primera medición, Mejora, Estable, Deterioro) y `UsoRecomendaciones` (Aplicó, No aplicó, Sin recomendaciones). Jerarquía: DominiosSuficientes → CategoriaBienestar.
- **DimDominio:** `Dominio` (Satisfacción, Afecto, Florecimiento), `Instrumento` y `Medida`.
- **Hecho_Dominio:** una fila por encuesta completa y dominio; medidas DominioSuficiente y NroEvaluaciones; dimensiones Estudiante, Tiempo, Programa Académico y Dominio.
- **Hecho_Bienestar:** añade CambioSWLS y NroConVariacion y se relaciona con DimTrayectoria.
- **Regla de la trayectoria:** «Aplicó» = recomendación marcada como aplicada con fecha entre la encuesta anterior (o el inicio del periodo) y esta encuesta. Es una asociación, no una prueba de causalidad.

## Reglas (Tabla 25 y Anexo E)

`REGLA_BIENESTAR` admite dos tipos nuevos, `CAMBIO` y `RECOMENDACION`, y cuatro reglas nuevas: `CAMBIO_RELEVANTE` (4), `REC_HORAS` (5), `REC_VALORACION` (3) y `REC_DIAS` (1). Los umbrales de las recomendaciones dejan de leerse de los KPI y se editan como reglas. La columna `tipo` pasa a `VARCHAR(14)`.

## Reportes (Figuras 1 a 8)

- **Reporte 2:** nuevo bloque C, «Cambio del SWLS entre mediciones» (mejoraron, se mantuvieron, empeoraron, con medición previa y KPI-05).
- **Reporte 6:** nueva columna «Índice de cambio neto»; «Índice de seguimiento» pasa a «Índice de alerta».
- **Reporte 7:** nuevos bloques B y C, «Suficiencia por dominio» (por medición y por escuela).
- **Reporte 8:** los índices de cierre y de aplicación quedan sin semáforo; nuevo bloque B, «Cambio del SWLS según el uso de recomendaciones».

## Scripts (Anexo E y apartado de ETL)

Los scripts de `Datos/` reemplazan a `Datos_Scripts_Base.sql`. El ETL ahora es **un solo archivo** (`03_etl.sql`) con la estructura del curso. Además corrige los errores C1 a C8 de [decisiones.md](decisiones.md); en particular, `usp_GenerarSeguimiento` abre un seguimiento por regla cumplida y solo cuenta el consentimiento más reciente.
