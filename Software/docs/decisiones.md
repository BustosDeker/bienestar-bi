# Decisiones y correcciones

## Correcciones al script base (`Datos_Scripts_Base.sql`)

No se cambió ningún nombre de tabla, columna ni medida.

| # | Archivo | Problema | Corrección |
|---|---|---|---|
| C1 | todos | Sin `QUOTED_IDENTIFIER ON` (valor por defecto de `sqlcmd`) falla el índice filtrado de `DimTiempo` y en cadena los KPI. Comprobado ejecutando el script original. | `SET QUOTED_IDENTIFIER ON` en cada archivo y `sqlcmd -I`. |
| C2 | 03 | Un seguimiento o recomendación con fecha fuera del periodo no tenía fila en `DimTiempo` y el hecho se perdía. | El calendario incluye esas fechas. |
| C3 | 03 | `Hecho_Bienestar` solo insertaba: cambiar reglas y re-ejecutar el ETL no recalculaba alertas ni suficiencia. | Los hechos se recargan (`DELETE + INSERT`). |
| C4 | 04 | `vw_KPI_Acompanamiento` perdía datos de escuelas sin seguimientos (`LEFT JOIN`). | Se añadió `vw_Calendario`; la vista de acompañamiento desapareció al dejar de ser KPI los índices de cierre y aplicación. |
| C5 | 05 | `usp_GenerarSeguimiento` abría un seguimiento por encuesta; el informe (Tablas 11, 20 y 22 y Reporte 8) indica uno por regla cumplida. **El listado SQL del informe todavía muestra la versión anterior.** | Uno por regla (`UNIQUE (id_encuesta, id_regla)`). |
| C6 | 05 | Quien retiraba el consentimiento seguía contando por su registro anterior. | Solo vale el consentimiento más reciente. |
| C7 | 05 | La fecha de apertura era siempre la del sistema. | Parámetro opcional `@hoy`. |
| C8 | 03 | Había dos procedimientos de ETL con vistas intermedias. | **Un solo ETL** (`03_etl.sql`) con la estructura del curso: «Preparando datos» + `MERGE … WHEN NOT MATCHED` en dimensiones (con `WHEN MATCHED … UPDATE` solo donde un atributo puede cambiar) y `DELETE + INSERT … SELECT` en hechos. |

## Decisiones de análisis

| Tema | Decisión |
|---|---|
| Qué es un KPI | Cociente de dos medidas fáciles de calcular e interpretar (Σmedida ÷ Σconteo, con denominador de conteo). KPI-09 (calidad de las interacciones, valoración media 1 a 5) complementa a KPI-06 (horas): cantidad y calidad del vínculo. |
| Marcador de salud física | Los días semanales de actividad física (KPI-07). No se mide ninguna variable clínica. |
| Hábitos frente al bienestar | Drivers agrupa a los estudiantes por el semáforo de cada hábito y compara su SWLS promedio; la correlación de Spearman acompaña la lectura. Es descriptivo, no causal. |
| Alcance por defecto | KPI de la encuesta (01–04 y 08): última medición, como los reportes 1 y 6. KPI de hábitos y acompañamiento (05–07, 09, 10): todo el periodo. El filtro de medición se aplica a todos. |
| Medición de un hábito | La ola con la que termina el tramo (lo vivido antes de responder). |
| Medición de un seguimiento o recomendación | La última ola iniciada en su fecha. |
| Reportes 3 y 4 (drill-across) | El numerador solo toma semanas cerradas, igual que el denominador; así el total del reporte 3 coincide con el KPI-05 y el reporte 5. |
| Reporte 2 | La variación es la diferencia de promedios entre las dos últimas mediciones (nota del informe). La media individual de `VariacionPuntajeSWLS` aparece al pasar el cursor. |
| Decimales | Dos en todos los KPI y reportes, para que el mismo dato se lea igual en el resumen, el reporte y la consulta. |
| k-anonimato | k = 5 fijo en el servidor. |
| Reglas de recomendación | Los umbrales de la Tabla 25 son reglas propias en `REGLA_BIENESTAR` (`REC_HORAS`, `REC_VALORACION`, `REC_DIAS`) más `SUF_AFECTO`. |
| Origen de una recomendación | `IA` solo si la redactó Bedrock; con el proveedor `rules` (o si Bedrock falla) se guarda `REGLA`. |
| Cierre semanal | Se cierra desde el domingo; una semana cerrada ya no admite registros. |

## Decisiones de aplicación

| Tema | Decisión |
|---|---|
| Acceso | Correo de `USUARIO` + selector de perfil, sin contraseña (el modelo de 25 tablas no guarda contraseñas). Sustituye el inicio de sesión con contraseña de la versión anterior. |
| Funciones que vuelven | «Ver consulta SQL» y Laboratorio SQL se habían quitado a pedido; la especificación nueva los exige. La pantalla Evidencia se retiró de la aplicación: los antecedentes y la trazabilidad quedan en el informe. |
| Funciones retiradas | Coach de IA como página aparte (ahora recomendaciones del estudiante), modo demostración sin API, densidad y selector de k en Ajustes, filtros de sexo y edad en la barra (disponibles como segmentadores en el Explorador). |
| Interfaz | Componentes propios sobre Radix y Tailwind (estilo shadcn/ui, sin su generador). Minigráficos en SVG. |
| Configuración | El usuario de la API puede actualizar solo `REGLA_BIENESTAR.valor` y los umbrales de `CONFIG_KPI` (excepción al «solo lectura» del mart). |
| Semilla | Fechada en 2026-II con «hoy» = 7-dic-2026; los estados de seguimientos se reparten en `seed/02_seed_acompanamiento.sql` después de que el procedimiento los abra. |

## Revisión de los KPI y del modelo dimensional (versión actual)

| Tema | Decisión |
|---|---|
| KPI | 8 en lugar de 10: salen calidad relacional, cierre de seguimientos y aplicación de recomendaciones; entra el **índice de cambio neto** (KPI-05). El «índice de seguimiento» pasa a llamarse **índice de alerta**. Detalle y fórmulas en [cambios_informe.md](cambios_informe.md). |
| Por qué | El objetivo es medir y explicar el bienestar subjetivo y recomendar acciones, no evaluar la gestión del equipo. Los tres indicadores que salen miden gestión o uso, no bienestar. |
| Recomendaciones | Se evalúan con un análisis, no con un KPI: el cambio neto desglosado por «uso de recomendaciones» (Reporte 8, bloque B). Es descriptivo y no causal. Los datos de demostración no tienen ningún efecto incorporado. |
| Dominios | `Hecho_Dominio` y `DimDominio` permiten ver en qué dominio falla la suficiencia (Reporte 7, bloques B y C). |
| Trayectoria | `DimTrayectoria` (dimensión combinada) sustituye a `DimNivelBienestar`. |
| Calidad relacional | Sigue como medida (`ValoracionInteraccion`) y en el Reporte 3; en el perfil Estudiante se muestra sin semáforo. |
| Aplicación de una recomendación | Solo se guarda su estado actual (no la fecha en que se aplicó): «Aplicó» usa la fecha en que se emitió. |
