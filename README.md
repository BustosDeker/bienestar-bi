# Bienestar BI

**Evaluación del Bienestar Subjetivo en Estudiantes Universitarios y de su Mejora con Interacción Social Significativa y Actividad Física: Solución de Inteligencia de Negocios con Recomendaciones de Inteligencia Artificial, 2026**

Aplicación web y móvil (PWA) de **Inteligencia de Negocios** para el seguimiento del **bienestar subjetivo de estudiantes universitarios**, construida según el informe `Informe_BI_Bienestar_Subjetivo_Final`: tres instrumentos (SWLS, SPANE y Florecimiento), 9 KPI con semáforo, 8 reportes de gestión, dos perfiles (Bienestar y Estudiante), seguimiento con consentimiento y recomendaciones con IA no predictiva.

Proyecto del curso de Inteligencia de Negocios (Unidad 3, tema G3: *La Ciencia de la Felicidad y el Bienestar Subjetivo*). Plataforma asignada: AWS. Sin Power BI, Qlik ni Tableau: los visualizadores son componentes propios (React + Apache ECharts).

| Carpeta | Contenido |
|---|---|
| [`Datos/`](Datos) | Scripts SQL Server `01_oltp.sql` … `06_security.sql` (OLTP de 25 tablas, data mart de 9 dimensiones y 7 hechos, ETL, KPI) y `seed/` (datos sintéticos reproducibles) |
| [`Software/`](Software) | `web/` (React + Vite), `api/` (Hono + Node), `infra/` (Docker), `docs/` (manuales y capturas) |
| [`Documento/`](Documento) | Informe en Word |
| [`Videos/`](Videos) | Guiones del video general (10 min) y del ejecutivo (3 min) |

**Para ejecutarlo:** [`Software/README.md`](Software/README.md).

`Datos_Scripts_Base.sql` es el script original del informe. Los scripts de `Datos/` salen de él, con las correcciones listadas en [`Software/docs/decisiones.md`](Software/docs/decisiones.md).

> Todos los datos son **sintéticos**. El ingreso es de demostración (sin contraseña) y las contraseñas de base de datos del repositorio son de desarrollo: cámbialas antes de cualquier despliegue.
