/* 04 - KPI: fn_Semaforo y vistas vw_KPI_*
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 06 con sqlcmd -I -f 65001.
   C4: vw_KPI_Acompanamiento usa FULL JOIN (perdía el KPI-10 de las escuelas sin seguimientos). Añade vw_Calendario. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
GO
USE Mart_Bienestar;
GO
-- Semáforo: lee los umbrales de CONFIG_KPI (el sentido MENOR aplica al KPI-08)
CREATE OR ALTER FUNCTION fn_Semaforo (@kpi VARCHAR(10), @valor DECIMAL(9,2))
RETURNS VARCHAR(8) AS
BEGIN
  RETURN (SELECT CASE
            WHEN @valor IS NULL THEN NULL
            WHEN c.sentido = 'MAYOR' THEN CASE WHEN @valor >= c.umbral_bueno THEN 'Bueno'
                                               WHEN @valor >= c.umbral_regular THEN 'Regular' ELSE 'Malo' END
            ELSE CASE WHEN @valor < c.umbral_bueno THEN 'Bueno'
                      WHEN @valor <= c.umbral_regular THEN 'Regular' ELSE 'Malo' END END
          FROM CONFIG_KPI c WHERE c.kpi = @kpi);
END;
GO
-- KPI-01 a KPI-05 y KPI-08: la suma de una medida dividida entre la suma de NroEncuestas
CREATE OR ALTER VIEW vw_KPI_Bienestar AS
SELECT t.PeriodoAcademico, t.OlaMedicion, p.Facultad, p.Escuela,
  KPI01 = CAST(SUM(h.PuntajeSWLS)          * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI02 = CAST(SUM(h.BalanceAfectivo)      * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI03 = CAST(SUM(h.PuntajeFlorecimiento) * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI04 = CAST(SUM(h.BienestarSuficiente)  * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI05 = CAST(SUM(h.CambioSWLS)           * 1.0 / NULLIF(SUM(h.NroConVariacion), 0) AS DECIMAL(9,2)),   -- cambio neto
  KPI08 = CAST(SUM(h.AlertaBienestar)      * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  Encuestas = SUM(h.NroEncuestas)
FROM Hecho_Bienestar h
JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma
GROUP BY t.PeriodoAcademico, t.OlaMedicion, p.Facultad, p.Escuela;
GO
-- KPI-06 y KPI-07: sobre el hecho semanal (las semanas sin registros entran con valor 0)
CREATE OR ALTER VIEW vw_KPI_Habitos AS
SELECT t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela,
  KPI06 = CAST(SUM(h.HorasSemana)         * 1.0 / NULLIF(SUM(h.NroRegistrosSemana), 0) AS DECIMAL(9,2)),
  KPI07 = CAST(SUM(h.DiasActividadFisica) * 1.0 / NULLIF(SUM(h.NroRegistrosSemana), 0) AS DECIMAL(9,2)),
  Semanas = SUM(h.NroRegistrosSemana)
FROM Hecho_HabitoSemanal h
JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma
GROUP BY t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela;
GO
-- KPI-09: calidad de las interacciones = valoración media (1 a 5) = ΣValoracionInteraccion ÷ ΣNroInteracciones
CREATE OR ALTER VIEW vw_KPI_Relaciones AS
SELECT t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela,
  KPI09 = CAST(SUM(h.ValoracionInteraccion) * 1.0 / NULLIF(SUM(h.NroInteracciones), 0) AS DECIMAL(9,2)),
  Interacciones = SUM(h.NroInteracciones)
FROM Hecho_Interaccion h
JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma
GROUP BY t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela;
GO
-- Calendario del mart con la medición que le corresponde a cada fecha (vista añadida; no cambia tablas)
--   MedicionHabitos: la ola con la que termina el tramo (hábitos previos a la encuesta)
--   MedicionAcompanamiento: la ola desde la que se cuenta (seguimientos y recomendaciones posteriores a la encuesta)
CREATE OR ALTER VIEW vw_Calendario AS
SELECT KeyTiempo, idfecha, PeriodoAcademico, Mes, InicioSemana, OlaMedicion,
  MedicionHabitos = MIN(CAST(OlaMedicion AS INT)) OVER (PARTITION BY PeriodoAcademico ORDER BY idfecha
                    ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING),
  MedicionAcompanamiento = MAX(CAST(OlaMedicion AS INT)) OVER (PARTITION BY PeriodoAcademico ORDER BY idfecha
                    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
FROM DimTiempo;
GO
-- Ejemplo de consulta con semáforo
SELECT Escuela, OlaMedicion, KPI01, dbo.fn_Semaforo('KPI-01', KPI01) AS Estado01,
       KPI08, dbo.fn_Semaforo('KPI-08', KPI08) AS Estado08
FROM vw_KPI_Bienestar
WHERE PeriodoAcademico = '2026-II' AND OlaMedicion = '3';
GO
