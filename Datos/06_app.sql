/* 06 - Aplicación: usp_GenerarSeguimiento y consultas de los perfiles
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 07 con sqlcmd -I -f 65001.
   C5: un seguimiento por regla cumplida (antes uno por encuesta). C6: cuenta solo el último consentimiento. C7: parámetro @hoy. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
GO
USE BienestarOLTP;
GO
-- Abre un seguimiento por cada regla de alerta que cumple una encuesta (informe, Tablas 11, 20 y 22),
-- solo si el consentimiento MÁS RECIENTE del estudiante acepta el seguimiento.
CREATE OR ALTER PROCEDURE usp_GenerarSeguimiento @hoy DATE = NULL AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO SEGUIMIENTO (cod_estudiante, id_encuesta, id_regla, fecha_apertura)
  SELECT m.cod_estudiante, m.id_encuesta, r.id_regla, ISNULL(@hoy, CAST(SYSDATETIME() AS DATE))
  FROM Mart_Bienestar.dbo.v_hechoBienestar m
  CROSS JOIN Mart_Bienestar.dbo.v_umbrales u
  JOIN REGLA_BIENESTAR r ON r.tipo = 'ALERTA'
   AND ((r.codigo = 'ALR_SWLS_BAJO' AND m.PuntajeSWLS < u.AlrSWLS)
     OR (r.codigo = 'ALR_DOMINIOS'  AND m.DominiosSuficientes <= u.AlrDominios)
     OR (r.codigo = 'ALR_CAIDA'     AND m.VariacionPuntajeSWLS <= -u.AlrCaida))
  WHERE m.AlertaBienestar = 1
    AND (SELECT TOP 1 c.acepta_seguimiento FROM CONSENTIMIENTO c WHERE c.cod_estudiante = m.cod_estudiante
         ORDER BY c.fecha_aceptacion DESC, c.id_consentimiento DESC) = 1
    AND NOT EXISTS (SELECT 1 FROM SEGUIMIENTO s WHERE s.id_encuesta = m.id_encuesta AND s.id_regla = r.id_regla);
  SELECT generados = @@ROWCOUNT;
END;
GO
-- Perfil Bienestar: estudiantes en seguimiento, con su último puntaje y estado
SELECT s.id_seguimiento, s.cod_estudiante, s.estado, s.fecha_apertura, r.codigo AS motivo
FROM SEGUIMIENTO s
JOIN REGLA_BIENESTAR r ON r.id_regla = s.id_regla
WHERE s.estado <> 'CERRADO'
ORDER BY s.fecha_apertura;
GO
-- Perfil Estudiante: solo ve sus propios datos (el código sale de la sesión)
DECLARE @cod INT = 1001;
SELECT TOP 1 * FROM Mart_Bienestar.dbo.v_hechoBienestar WHERE cod_estudiante = @cod ORDER BY fecha_aplicacion DESC;
SELECT categoria, texto, estado FROM RECOMENDACION WHERE cod_estudiante = @cod ORDER BY fecha DESC;
GO
