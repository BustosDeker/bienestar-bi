# Guion del video general (10 minutos)

Preparación: BD recién creada, API y web en marcha, `APP_TODAY=2026-12-07`, idioma ES, tema claro. Una ventana con **Bienestar** y otra privada para el **Estudiante**.

| Min | Pantalla | Qué se muestra y se dice |
|---|---|---|
| 0:00–0:40 | Ingreso | Título del proyecto: variable problema (bienestar subjetivo) y variables solución (interacción social significativa y actividad física), con recomendaciones de IA. Plataforma AWS; sin Power BI, Qlik ni Tableau. Dos perfiles. Datos sintéticos. |
| 0:40–1:30 | Manual técnico | OLTP de 25 tablas → ETL → data mart en constelación (9 dimensiones, 7 hechos, 24 medidas) → API → web/PWA. |
| 1:30–2:15 | Estudiante 1360 | Consentimiento informado; la autorización de contacto es opcional. |
| 2:15–3:15 | Encuesta | SWLS (5), SPANE (12), Florecimiento (8): 25 respuestas. Enviar y ver resultados: dominios suficientes, alerta y apoyo. |
| 3:15–4:00 | Estudiante 1001 | En *Mis resultados* pulsar **Interpretar con IA**: explica los indicadores y da un nivel orientativo de atención (no es un diagnóstico). Registrar interacción y actividad; cerrar la semana (también vacía: cuenta como cero). Recomendaciones: marcar una como aplicada. |
| 4:00–5:15 | Bienestar: Resumen | 9 KPI = Σmedida ÷ Σconteo, semáforo; KPI-08 menor es mejor; KPI-05 mide quién mejora y quién empeora. **Ver consulta SQL** de KPI-01 → abrir en el laboratorio → ejecutar → mismo valor. **Interpretar con IA** lee el resumen sobre datos agregados. |
| 5:15–6:45 | Reportes 1–8 | R1 y R2 (subtotales, variación); R3, R4 y R5 con totales que coinciden (drill-across); R6 semáforo; R7 niveles; R8 acompañamiento. Exportar CSV. |
| 6:45–7:30 | Explorador | Arrastrar dimensiones, Facultad → Escuela, filtro cruzado, dimensión no válida apagada. |
| 7:30–8:15 | Seguimientos y recomendaciones | Seguimientos solo con consentimiento. En *Recomendaciones*, **¿Ayudan las recomendaciones?**: cambio neto de quienes las aplicaron (+0.38) frente a quienes no (+0.03), con su SQL y la lectura de la IA. Es una asociación sobre datos simulados con ese efecto incorporado, no una prueba. |
| 8:15–9:00 | ETL y calidad, Reglas | Ejecutar `usp_ETL_Completo` (ver auditoría) y comprobar que los indicadores se actualizaron. Umbrales editables, propuestos y por calibrar. |
| 9:00–9:30 | Drivers y Evidencia | SWLS promedio según el semáforo de horas, calidad de la interacción y días de actividad física (KPI-06, KPI-09, KPI-07) con su correlación; correlación no es causalidad; cuatro antecedentes y marco de referencia separados. |
| 9:30–10:00 | Cierre | IA no predictiva, interpretativa: el proveedor (reglas, Gemini, Groq, OpenAI, Anthropic, Bedrock…) se elige en Configuración > Asistente de IA; solo recibe indicadores o datos agregados y, si falla, responden las reglas. Límites: encuesta piloto y despliegue pendientes. El análisis de recomendaciones (Reporte 8) es descriptivo, no causal. |

No presentar las cifras como resultados reales sobre estudiantes.
