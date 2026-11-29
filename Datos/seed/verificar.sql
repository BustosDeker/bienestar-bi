/* Comprobaciones de la carga: KPI desde el mart, conciliación OLTP-mart y consistencia entre hechos. */
SET NOCOUNT ON;
USE Mart_Bienestar;
SELECT paso, leidas, insertadas, rechazadas, estado, mensaje FROM AUDITORIA_ETL;
SELECT OlaMedicion, Encuestas = SUM(NroEncuestas), SWLS = AVG(PuntajeSWLS*1.0), Balance = AVG(BalanceAfectivo*1.0),
       Flor = AVG(PuntajeFlorecimiento*1.0), KPI04 = AVG(BienestarSuficiente*1.0), KPI08 = AVG(AlertaBienestar*1.0)
FROM Hecho_Bienestar h JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo GROUP BY OlaMedicion ORDER BY 1;
SELECT KPI05 = SUM(HorasSemana)/SUM(NroRegistrosSemana), KPI07 = SUM(DiasActividadFisica)*1.0/SUM(NroRegistrosSemana),
       Semanas = SUM(NroRegistrosSemana), SemanasVacias = SUM(IIF(HorasSemana = 0 AND DiasActividadFisica = 0, 1, 0)) FROM Hecho_HabitoSemanal;
SELECT KPI06 = SUM(ValoracionInteraccion)*1.0/SUM(NroInteracciones) FROM Hecho_Interaccion;
SELECT c.MedicionAcompanamiento AS Med, Seg = SUM(NroSeguimientos), KPI09 = SUM(NroSeguimientosCerrados)*1.0/SUM(NroSeguimientos)
FROM Hecho_Seguimiento h JOIN vw_Calendario c ON c.KeyTiempo = h.KeyTiempo GROUP BY c.MedicionAcompanamiento ORDER BY 1;
SELECT c.MedicionAcompanamiento AS Med, Rec = SUM(NroRecomendaciones), KPI10 = SUM(NroRecomendacionesAplicadas)*1.0/SUM(NroRecomendaciones)
FROM Hecho_Recomendacion h JOIN vw_Calendario c ON c.KeyTiempo = h.KeyTiempo GROUP BY c.MedicionAcompanamiento ORDER BY 1;
-- Conciliación: HorasSignificativas de semanas cerradas = HorasSemana
SELECT HorasInteraccionCerradas = (SELECT SUM(i.HorasSignificativas) FROM Hecho_Interaccion i
         JOIN DimTiempo t ON t.KeyTiempo = i.KeyTiempo
         WHERE EXISTS (SELECT 1 FROM Hecho_HabitoSemanal s JOIN DimTiempo ts ON ts.KeyTiempo = s.KeyTiempo
                       WHERE s.KeyEstudiante = i.KeyEstudiante AND ts.idfecha = t.InicioSemana)),
       HorasSemana = (SELECT SUM(HorasSemana) FROM Hecho_HabitoSemanal);
SELECT p.Escuela, SWLS = CAST(AVG(PuntajeSWLS*1.0) AS DECIMAL(5,2)), KPI08 = CAST(AVG(AlertaBienestar*1.0) AS DECIMAL(5,2))
FROM Hecho_Bienestar h JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma GROUP BY p.Escuela;
SELECT ds.id_regla, ds.MotivoAlerta, n = COUNT(*) FROM Hecho_Seguimiento h JOIN DimSeguimiento ds ON ds.KeySeguimiento = h.KeySeguimiento GROUP BY ds.id_regla, ds.MotivoAlerta;
