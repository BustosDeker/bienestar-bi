/* Datos de demostración del acompañamiento. Se ejecuta DESPUÉS de 05_app.sql: los seguimientos los abre
   el propio procedimiento usp_GenerarSeguimiento y aquí solo se reparten fechas y estados (determinista). */
SET QUOTED_IDENTIFIER ON;
GO
USE BienestarOLTP;
GO
SET NOCOUNT ON;
DECLARE @hoy DATE = '2026-12-07';
EXEC usp_GenerarSeguimiento @hoy = @hoy;

DECLARE @resp INT = (SELECT id_usuario FROM USUARIO WHERE correo = 'bienestar@demo.edu');
;WITH x AS (
  SELECT s.id_seguimiento, o.numero AS ola,
         apertura = DATEADD(DAY, 1 + s.id_seguimiento % 2, e.fecha_aplicacion),
         azar = (s.id_seguimiento * 37 + 11) % 100
  FROM SEGUIMIENTO s
  JOIN ENCUESTA_BIENESTAR e ON e.id_encuesta = s.id_encuesta
  JOIN OLA_MEDICION o ON o.id_ola = e.id_ola
), y AS (
  SELECT x.*, estado = CASE ola
      WHEN 1 THEN CASE WHEN azar < 62 THEN 'CERRADO' WHEN azar < 76 THEN 'EN_CONTACTO' WHEN azar < 89 THEN 'DERIVADO' ELSE 'ABIERTO' END
      WHEN 2 THEN CASE WHEN azar < 46 THEN 'CERRADO' WHEN azar < 70 THEN 'EN_CONTACTO' WHEN azar < 87 THEN 'DERIVADO' ELSE 'ABIERTO' END
      ELSE        CASE WHEN azar < 18 THEN 'CERRADO' WHEN azar < 48 THEN 'EN_CONTACTO' WHEN azar < 62 THEN 'DERIVADO' ELSE 'ABIERTO' END END
  FROM x
)
UPDATE s SET fecha_apertura = IIF(y.apertura > @hoy, @hoy, y.apertura),
       estado = y.estado,
       fecha_cierre = IIF(y.estado = 'CERRADO',
                          IIF(DATEADD(DAY, 5 + s.id_seguimiento % 20, y.apertura) > @hoy, @hoy, DATEADD(DAY, 5 + s.id_seguimiento % 20, y.apertura)), NULL),
       id_responsable = IIF(y.estado = 'ABIERTO', NULL, @resp),
       observacion = CASE y.estado WHEN 'CERRADO' THEN N'Acompañamiento concluido (dato de demostración).'
                                   WHEN 'DERIVADO' THEN N'Derivado a atención especializada (dato de demostración).'
                                   WHEN 'EN_CONTACTO' THEN N'Primer contacto realizado (dato de demostración).' END
FROM SEGUIMIENTO s JOIN y ON y.id_seguimiento = s.id_seguimiento;

/* Una recomendación de apoyo por cada encuesta con seguimiento */
INSERT INTO RECOMENDACION (cod_estudiante, id_seguimiento, fecha, categoria, texto, origen, estado)
SELECT s.cod_estudiante, MIN(s.id_seguimiento), MIN(s.fecha_apertura), 'APOYO',
       N'Puedes acudir a la oficina de bienestar universitario para conversar sobre cómo te sientes.',
       IIF(MIN(s.id_seguimiento) % 5 < 2, 'IA', 'REGLA'),
       CASE WHEN MIN(s.id_seguimiento) % 10 < 4 THEN 'APLICADA' WHEN MIN(s.id_seguimiento) % 10 < 6 THEN 'VISTA'
            WHEN MIN(s.id_seguimiento) % 10 = 6 THEN 'DESCARTADA' ELSE 'NUEVA' END
FROM SEGUIMIENTO s
GROUP BY s.cod_estudiante, s.id_encuesta;
PRINT 'Seed de acompañamiento listo.';
GO
