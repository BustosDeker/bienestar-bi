/* 05 - Aplicación: vistas en vivo, usp_GenerarSeguimiento y consultas de los perfiles, CONFIG_IA
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 06 con sqlcmd -I -f 65001.
   C5: un seguimiento por regla cumplida (antes uno por encuesta). C6: cuenta solo el último consentimiento. C7: parámetro @hoy. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
GO
USE Mart_Bienestar;
GO
-- Vistas en vivo para la aplicación (leen el OLTP; el ETL del mart usa su propia lógica en 03_etl.sql)
-- Umbrales de suficiencia y de alerta: una sola fila, leída de REGLA_BIENESTAR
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
-- Una fila por encuesta completa (25 respuestas). La usan usp_GenerarSeguimiento y «Mis resultados»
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
       DominiosSuficientes  = c.Dom,           -- se usa para buscar la trayectoria; no se guarda como medida
       BienestarSuficiente  = IIF(c.Dom >= u.MinDominios, 1, 0),
       VariacionPuntajeSWLS = c.SWLS - c.Previo,
       AlertaBienestar      = IIF(c.SWLS < u.AlrSWLS OR c.Dom <= u.AlrDominios OR (c.Previo - c.SWLS) >= u.AlrCaida, 1, 0),
       NroEncuestas         = 1
FROM c
JOIN BienestarOLTP.dbo.ESTUDIANTE es ON es.cod_estudiante = c.cod_estudiante
CROSS JOIN v_umbrales u;
GO
-- Una fila por semana cerrada por el estudiante. La usa «Mis resultados»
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
USE BienestarOLTP;
GO
-- Configuración del asistente de IA (la elige Bienestar desde la aplicación). Fila única; no es parte del modelo analítico.
IF OBJECT_ID('dbo.CONFIG_IA') IS NULL
BEGIN
  CREATE TABLE CONFIG_IA (
    id           TINYINT      NOT NULL PRIMARY KEY CHECK (id = 1),
    proveedor    VARCHAR(20)  NOT NULL,                              -- rules, gemini, groq, openai, anthropic, ollama, bedrock, custom...
    tipo         VARCHAR(10)  NOT NULL CHECK (tipo IN ('rules','gemini','anthropic','openai','bedrock')),
    modelo       VARCHAR(100) NOT NULL DEFAULT '',
    base_url     VARCHAR(200) NOT NULL DEFAULT '',                   -- URL base del servicio (o región en Bedrock)
    api_key_enc  VARCHAR(600) NULL,                                  -- clave cifrada por la API (AES-256-GCM); nunca en texto plano
    actualizado  DATETIME2    NOT NULL DEFAULT SYSDATETIME()
  );
  INSERT INTO CONFIG_IA (id, proveedor, tipo) VALUES (1, 'rules', 'rules');
END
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
