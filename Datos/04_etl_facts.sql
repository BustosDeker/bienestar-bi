/* 04 - ETL de hechos (vistas, usp_ETL_Hechos, usp_ETL_Completo)
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 07 con sqlcmd -I -f 65001.
   C3: Hecho_Bienestar se actualiza al re-ejecutar el ETL después de cambiar REGLA_BIENESTAR.
   C8: los MERGE de estado solo actualizan las filas que cambiaron (la auditoría no cuenta filas sin cambios). */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
GO
USE Mart_Bienestar;
GO
-- Umbrales de suficiencia y alerta: una sola fila, leída de REGLA_BIENESTAR
CREATE OR ALTER VIEW v_umbrales AS
SELECT SufSWLS     = MAX(IIF(codigo = 'SUF_SWLS',      valor, NULL)),
       SufAfecto   = MAX(IIF(codigo = 'SUF_AFECTO',    valor, NULL)),
       SufFlor     = MAX(IIF(codigo = 'SUF_FLOR',      valor, NULL)),
       MinDominios = MAX(IIF(codigo = 'MIN_DOMINIOS',  valor, NULL)),
       AlrSWLS     = MAX(IIF(codigo = 'ALR_SWLS_BAJO', valor, NULL)),
       AlrDominios = MAX(IIF(codigo = 'ALR_DOMINIOS',  valor, NULL)),
       AlrCaida    = MAX(IIF(codigo = 'ALR_CAIDA',     valor, NULL))
FROM BienestarOLTP.dbo.REGLA_BIENESTAR;
GO
-- Una fila por encuesta completa (25 respuestas: 5 SWLS + 12 SPANE + 8 Florecimiento)
CREATE OR ALTER VIEW v_hechoBienestar AS
WITH r AS (
  SELECT e.id_encuesta, e.cod_estudiante, e.id_ola, e.fecha_aplicacion,
         SWLS = SUM(CASE WHEN s.codigo = 'SWLS'  THEN x.valor END),
         AP   = SUM(CASE WHEN s.codigo = 'SPANE' AND it.subescala = 'P' THEN x.valor END),
         AN   = SUM(CASE WHEN s.codigo = 'SPANE' AND it.subescala = 'N' THEN x.valor END),
         FLOR = SUM(CASE WHEN s.codigo = 'FLOR'  THEN x.valor END)
  FROM BienestarOLTP.dbo.ENCUESTA_BIENESTAR e
  JOIN BienestarOLTP.dbo.RESPUESTA x     ON x.id_encuesta = e.id_encuesta
  JOIN BienestarOLTP.dbo.ITEM it         ON it.id_item = x.id_item
  JOIN BienestarOLTP.dbo.INSTRUMENTO s   ON s.id_instrumento = it.id_instrumento
  GROUP BY e.id_encuesta, e.cod_estudiante, e.id_ola, e.fecha_aplicacion
  HAVING COUNT(*) = 25
), c AS (
  SELECT r.*, Balance = r.AP - r.AN,
         Dom = IIF(r.SWLS >= u.SufSWLS, 1, 0) + IIF(r.AP - r.AN >= u.SufAfecto, 1, 0) + IIF(r.FLOR >= u.SufFlor, 1, 0),
         Previo = LAG(r.SWLS) OVER (PARTITION BY r.cod_estudiante ORDER BY o.fecha_inicio)
  FROM r
  JOIN BienestarOLTP.dbo.OLA_MEDICION o ON o.id_ola = r.id_ola
  CROSS JOIN v_umbrales u
)
SELECT c.id_encuesta, c.cod_estudiante, c.fecha_aplicacion, es.id_escuela,
       PuntajeSWLS          = c.SWLS,
       AfectoPositivo       = c.AP,
       AfectoNegativo       = c.AN,
       BalanceAfectivo      = c.Balance,
       PuntajeFlorecimiento = c.FLOR,
       DominiosSuficientes  = c.Dom,           -- se usa para buscar KeyNivel; no se guarda como medida
       BienestarSuficiente  = IIF(c.Dom >= u.MinDominios, 1, 0),
       VariacionPuntajeSWLS = c.SWLS - c.Previo,
       AlertaBienestar      = IIF(c.SWLS < u.AlrSWLS OR c.Dom <= u.AlrDominios OR (c.Previo - c.SWLS) >= u.AlrCaida, 1, 0),
       NroEncuestas         = 1
FROM c
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = c.cod_estudiante
CROSS JOIN v_umbrales u;
GO
-- Una fila por interacción registrada
CREATE OR ALTER VIEW v_hechoInteraccion AS
SELECT r.id_registro, r.cod_estudiante, r.id_tipo_inter, r.fecha, es.id_escuela,
       HorasSignificativas   = IIF(r.valoracion >= 4, r.duracion_horas, 0),
       ValoracionInteraccion = r.valoracion,
       NroInteracciones      = 1
FROM BienestarOLTP.dbo.REGISTRO_INTERACCION r
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = r.cod_estudiante;
GO
-- Una fila por actividad registrada
CREATE OR ALTER VIEW v_hechoActividad AS
SELECT r.id_registro, r.cod_estudiante, r.id_actividad, r.fecha, es.id_escuela,
       MinutosActividad = r.duracion_min
FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD r
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = r.cod_estudiante;
GO
-- Una fila por semana cerrada por el estudiante (incluye las semanas sin registros)
CREATE OR ALTER VIEW v_hechoHabitoSemanal AS
SELECT s.id_registro_semanal, s.cod_estudiante, s.semana_inicio, es.id_escuela,
       HorasSemana = ISNULL((SELECT SUM(i.duracion_horas)
                             FROM BienestarOLTP.dbo.REGISTRO_INTERACCION i
                             WHERE i.cod_estudiante = s.cod_estudiante AND i.valoracion >= 4
                               AND i.fecha BETWEEN s.semana_inicio AND DATEADD(DAY, 6, s.semana_inicio)), 0),
       DiasActividadFisica = (SELECT COUNT(DISTINCT a.fecha)
                              FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD a
                              JOIN BienestarOLTP.dbo.ACTIVIDAD ac      ON ac.id_actividad = a.id_actividad
                              JOIN BienestarOLTP.dbo.TIPO_ACTIVIDAD ta ON ta.id_tipo_act = ac.id_tipo_act
                              WHERE a.cod_estudiante = s.cod_estudiante AND ta.nombre = 'Actividad física'
                                AND a.duracion_min >= 10
                                AND a.fecha BETWEEN s.semana_inicio AND DATEADD(DAY, 6, s.semana_inicio)),
       NroRegistrosSemana = 1
FROM BienestarOLTP.dbo.REGISTRO_SEMANAL s
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = s.cod_estudiante;
GO
-- Un seguimiento por fila; el estado cambia con el tiempo, por lo que el hecho se actualiza
CREATE OR ALTER VIEW v_hechoSeguimiento AS
SELECT s.id_seguimiento, s.cod_estudiante, s.fecha_apertura, es.id_escuela, s.id_regla,
       Estado = CASE s.estado WHEN 'ABIERTO' THEN 'Abierto' WHEN 'EN_CONTACTO' THEN 'En contacto'
                              WHEN 'DERIVADO' THEN 'Derivado' ELSE 'Cerrado' END,
       NroSeguimientos         = 1,
       NroSeguimientosCerrados = IIF(s.estado = 'CERRADO', 1, 0)
FROM BienestarOLTP.dbo.SEGUIMIENTO s
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = s.cod_estudiante;
GO
-- Una recomendación por fila
CREATE OR ALTER VIEW v_hechoRecomendacion AS
SELECT r.id_recomendacion, r.cod_estudiante, r.fecha, es.id_escuela,
       Categoria = CASE r.categoria WHEN 'INTERACCION' THEN 'Interacción' WHEN 'ACTIVIDAD' THEN 'Actividad'
                                    WHEN 'AUTOCUIDADO' THEN 'Autocuidado' ELSE 'Apoyo' END,
       Origen    = IIF(r.origen = 'IA', 'IA', 'Regla'),
       Estado    = CASE r.estado WHEN 'NUEVA' THEN 'Nueva' WHEN 'VISTA' THEN 'Vista'
                                 WHEN 'APLICADA' THEN 'Aplicada' ELSE 'Descartada' END,
       NroRecomendaciones          = 1,
       NroRecomendacionesAplicadas = IIF(r.estado = 'APLICADA', 1, 0)
FROM BienestarOLTP.dbo.RECOMENDACION r
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = r.cod_estudiante;
GO
-- Carga de hechos: solo inserta lo que aún no existe (id de origen como clave natural)
CREATE OR ALTER PROCEDURE usp_ETL_Hechos AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @run INT, @n INT = 0, @leidas INT, @tot INT = 0;
  INSERT AUDITORIA_ETL(paso) VALUES ('Hechos'); SET @run = SCOPE_IDENTITY();
  BEGIN TRY
    BEGIN TRAN;
    INSERT INTO Hecho_Bienestar (KeyEstudiante, KeyTiempo, KeyPrograma, KeyNivel, id_encuesta, PuntajeSWLS, AfectoPositivo, AfectoNegativo,
           BalanceAfectivo, PuntajeFlorecimiento, BienestarSuficiente, AlertaBienestar, VariacionPuntajeSWLS, NroEncuestas)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, dn.KeyNivel, v.id_encuesta, v.PuntajeSWLS, v.AfectoPositivo, v.AfectoNegativo,
           v.BalanceAfectivo, v.PuntajeFlorecimiento, v.BienestarSuficiente, v.AlertaBienestar, v.VariacionPuntajeSWLS, v.NroEncuestas
    FROM v_hechoBienestar v
    JOIN DimNivelBienestar dn ON dn.DominiosSuficientes = v.DominiosSuficientes
    JOIN DimEstudiante de ON de.cod_estudiante = v.cod_estudiante
    JOIN DimTiempo dt ON dt.idfecha = v.fecha_aplicacion
    JOIN DimProgramaAcademico dp ON dp.id_escuela = v.id_escuela
    WHERE NOT EXISTS (SELECT 1 FROM Hecho_Bienestar h WHERE h.id_encuesta = v.id_encuesta);
    SET @n += @@ROWCOUNT;

    -- C3: si cambian las reglas de suficiencia o de alerta, las encuestas ya cargadas se recalculan
    UPDATE h SET KeyNivel = dn.KeyNivel, BienestarSuficiente = v.BienestarSuficiente,
           AlertaBienestar = v.AlertaBienestar, VariacionPuntajeSWLS = v.VariacionPuntajeSWLS
    FROM Hecho_Bienestar h
    JOIN v_hechoBienestar v ON v.id_encuesta = h.id_encuesta
    JOIN DimNivelBienestar dn ON dn.DominiosSuficientes = v.DominiosSuficientes
    WHERE h.KeyNivel <> dn.KeyNivel OR h.BienestarSuficiente <> v.BienestarSuficiente OR h.AlertaBienestar <> v.AlertaBienestar
       OR ISNULL(h.VariacionPuntajeSWLS, 999) <> ISNULL(v.VariacionPuntajeSWLS, 999);
    SET @n += @@ROWCOUNT;

    INSERT INTO Hecho_Interaccion (KeyEstudiante, KeyTiempo, KeyPrograma, KeyInteraccion, id_registro,
           HorasSignificativas, ValoracionInteraccion, NroInteracciones)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, di.KeyInteraccion, v.id_registro,
           v.HorasSignificativas, v.ValoracionInteraccion, v.NroInteracciones
    FROM v_hechoInteraccion v
    JOIN DimEstudiante de ON de.cod_estudiante = v.cod_estudiante
    JOIN DimTiempo dt ON dt.idfecha = v.fecha
    JOIN DimProgramaAcademico dp ON dp.id_escuela = v.id_escuela
    JOIN DimInteraccionSocial di ON di.id_tipo_inter = v.id_tipo_inter
    WHERE NOT EXISTS (SELECT 1 FROM Hecho_Interaccion h WHERE h.id_registro = v.id_registro);
    SET @n += @@ROWCOUNT;

    INSERT INTO Hecho_Actividad (KeyEstudiante, KeyTiempo, KeyPrograma, KeyActividad, id_registro, MinutosActividad)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, da.KeyActividad, v.id_registro, v.MinutosActividad
    FROM v_hechoActividad v
    JOIN DimEstudiante de ON de.cod_estudiante = v.cod_estudiante
    JOIN DimTiempo dt ON dt.idfecha = v.fecha
    JOIN DimProgramaAcademico dp ON dp.id_escuela = v.id_escuela
    JOIN DimActividad da ON da.id_actividad = v.id_actividad
    WHERE NOT EXISTS (SELECT 1 FROM Hecho_Actividad h WHERE h.id_registro = v.id_registro);
    SET @n += @@ROWCOUNT;

    INSERT INTO Hecho_HabitoSemanal (KeyEstudiante, KeyTiempo, KeyPrograma, id_registro_semanal, HorasSemana, DiasActividadFisica, NroRegistrosSemana)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, v.id_registro_semanal, v.HorasSemana, v.DiasActividadFisica, v.NroRegistrosSemana
    FROM v_hechoHabitoSemanal v
    JOIN DimEstudiante de ON de.cod_estudiante = v.cod_estudiante
    JOIN DimTiempo dt ON dt.idfecha = v.semana_inicio
    JOIN DimProgramaAcademico dp ON dp.id_escuela = v.id_escuela
    WHERE NOT EXISTS (SELECT 1 FROM Hecho_HabitoSemanal h WHERE h.id_registro_semanal = v.id_registro_semanal);
    SET @n += @@ROWCOUNT;

    MERGE Hecho_Seguimiento AS h
    USING (SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, ds.KeySeguimiento, v.id_seguimiento, v.NroSeguimientos, v.NroSeguimientosCerrados
           FROM v_hechoSeguimiento v
           JOIN DimEstudiante de ON de.cod_estudiante = v.cod_estudiante
           JOIN DimTiempo dt ON dt.idfecha = v.fecha_apertura
           JOIN DimProgramaAcademico dp ON dp.id_escuela = v.id_escuela
           JOIN DimSeguimiento ds ON ds.Estado = v.Estado AND ds.id_regla = v.id_regla) AS o
      ON h.id_seguimiento = o.id_seguimiento
    WHEN MATCHED AND (h.KeySeguimiento <> o.KeySeguimiento OR h.NroSeguimientosCerrados <> o.NroSeguimientosCerrados)
         THEN UPDATE SET KeySeguimiento = o.KeySeguimiento, NroSeguimientosCerrados = o.NroSeguimientosCerrados
    WHEN NOT MATCHED THEN INSERT (KeyEstudiante, KeyTiempo, KeyPrograma, KeySeguimiento, id_seguimiento, NroSeguimientos, NroSeguimientosCerrados)
         VALUES (o.KeyEstudiante, o.KeyTiempo, o.KeyPrograma, o.KeySeguimiento, o.id_seguimiento, o.NroSeguimientos, o.NroSeguimientosCerrados);
    SET @n += @@ROWCOUNT;

    MERGE Hecho_Recomendacion AS h
    USING (SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, dr.KeyRecomendacion, v.id_recomendacion, v.NroRecomendaciones, v.NroRecomendacionesAplicadas
           FROM v_hechoRecomendacion v
           JOIN DimEstudiante de ON de.cod_estudiante = v.cod_estudiante
           JOIN DimTiempo dt ON dt.idfecha = v.fecha
           JOIN DimProgramaAcademico dp ON dp.id_escuela = v.id_escuela
           JOIN DimRecomendacion dr ON dr.Categoria = v.Categoria AND dr.Origen = v.Origen AND dr.Estado = v.Estado) AS o
      ON h.id_recomendacion = o.id_recomendacion
    WHEN MATCHED AND (h.KeyRecomendacion <> o.KeyRecomendacion OR h.NroRecomendacionesAplicadas <> o.NroRecomendacionesAplicadas)
         THEN UPDATE SET KeyRecomendacion = o.KeyRecomendacion, NroRecomendacionesAplicadas = o.NroRecomendacionesAplicadas
    WHEN NOT MATCHED THEN INSERT (KeyEstudiante, KeyTiempo, KeyPrograma, KeyRecomendacion, id_recomendacion, NroRecomendaciones, NroRecomendacionesAplicadas)
         VALUES (o.KeyEstudiante, o.KeyTiempo, o.KeyPrograma, o.KeyRecomendacion, o.id_recomendacion, o.NroRecomendaciones, o.NroRecomendacionesAplicadas);
    SET @n += @@ROWCOUNT;
    COMMIT;

    SELECT @leidas = (SELECT COUNT(*) FROM BienestarOLTP.dbo.ENCUESTA_BIENESTAR)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_INTERACCION)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_SEMANAL)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.SEGUIMIENTO)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.RECOMENDACION);
    SELECT @tot = (SELECT COUNT(*) FROM Hecho_Bienestar) + (SELECT COUNT(*) FROM Hecho_Interaccion)
                + (SELECT COUNT(*) FROM Hecho_Actividad) + (SELECT COUNT(*) FROM Hecho_HabitoSemanal)
                + (SELECT COUNT(*) FROM Hecho_Seguimiento) + (SELECT COUNT(*) FROM Hecho_Recomendacion);
    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), leidas = @leidas, insertadas = @n,
           rechazadas = @leidas - @tot, estado = 'OK' WHERE id_run = @run;   -- rechazadas: p. ej., encuestas incompletas
  END TRY
  BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), estado = 'ERROR', mensaje = LEFT(ERROR_MESSAGE(), 500) WHERE id_run = @run;
    THROW;
  END CATCH
END;
GO
CREATE OR ALTER PROCEDURE usp_ETL_Completo AS
BEGIN
  EXEC usp_ETL_Dimensiones;
  EXEC usp_ETL_Hechos;
END;
GO
