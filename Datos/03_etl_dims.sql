/* 03 - ETL de dimensiones (vistas + MERGE)
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 07 con sqlcmd -I -f 65001.
   C2: DimTiempo incluye las fechas de seguimientos y recomendaciones (si caían fuera del periodo, el hecho se perdía). */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
GO
USE Mart_Bienestar;
GO
-- Vistas de extracción y limpieza (leen el OLTP)
CREATE OR ALTER VIEW v_datosTiempo AS
SELECT DISTINCT
  Anual            = YEAR(f.fecha),
  Semestre         = CAST(YEAR(f.fecha) AS VARCHAR(4)) + '-' + IIF(MONTH(f.fecha) < 7, 'S1', 'S2'),
  Trimestre        = CAST(YEAR(f.fecha) AS VARCHAR(4)) + '-T' + CAST(DATEPART(QUARTER, f.fecha) AS VARCHAR(1)),
  Mes              = DATENAME(MONTH, f.fecha),
  Semana           = DATEPART(ISO_WEEK, f.fecha),
  InicioSemana     = DATEADD(DAY, -(DATEDIFF(DAY, '19000101', f.fecha) % 7), f.fecha),   -- lunes
  DiaSemana        = DATENAME(WEEKDAY, f.fecha),
  PeriodoAcademico = pa.codigo,
  OlaMedicion      = CAST(om.numero AS VARCHAR(10)),
  idfecha          = CAST(f.fecha AS DATE)
FROM (
  SELECT DATEADD(DAY, n.n, p.fecha_inicio) AS fecha
  FROM BienestarOLTP.dbo.PERIODO_ACADEMICO p
  CROSS APPLY (SELECT TOP (DATEDIFF(DAY, p.fecha_inicio, p.fecha_fin) + 1)
                      ROW_NUMBER() OVER (ORDER BY (SELECT 1)) - 1 AS n
               FROM sys.all_objects a CROSS JOIN sys.all_objects b) n
  UNION SELECT fecha_aplicacion FROM BienestarOLTP.dbo.ENCUESTA_BIENESTAR
  UNION SELECT fecha            FROM BienestarOLTP.dbo.REGISTRO_INTERACCION
  UNION SELECT fecha            FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD
  UNION SELECT semana_inicio    FROM BienestarOLTP.dbo.REGISTRO_SEMANAL
  UNION SELECT fecha_apertura   FROM BienestarOLTP.dbo.SEGUIMIENTO       -- C2
  UNION SELECT fecha            FROM BienestarOLTP.dbo.RECOMENDACION     -- C2
) f
LEFT JOIN BienestarOLTP.dbo.PERIODO_ACADEMICO pa ON f.fecha BETWEEN pa.fecha_inicio AND pa.fecha_fin
LEFT JOIN BienestarOLTP.dbo.OLA_MEDICION om ON om.id_periodo = pa.id_periodo
                                           AND f.fecha BETWEEN om.fecha_inicio AND om.fecha_fin;
GO
CREATE OR ALTER VIEW v_datosEstudiante AS
SELECT
  RangoEdad = CASE WHEN x.edad BETWEEN 18 AND 20 THEN '18 a 20'
                   WHEN x.edad BETWEEN 21 AND 23 THEN '21 a 23'
                   ELSE '24 o más' END,
  Sexo           = e.sexo,
  CicloEstudios  = x.ciclo,
  RangoIngreso   = ISNULL(ri.descripcion, 'No informa'),
  cod_estudiante = e.cod_estudiante
FROM BienestarOLTP.dbo.ESTUDIANTE e
LEFT JOIN BienestarOLTP.dbo.RANGO_INGRESO ri ON ri.id_rango = e.id_rango
OUTER APPLY (            -- matrícula más reciente y edad a la fecha de inicio del periodo
  SELECT TOP 1 m.ciclo,
         edad = DATEDIFF(YEAR, e.fecha_nacimiento, p.fecha_inicio)
              - IIF(DATEADD(YEAR, DATEDIFF(YEAR, e.fecha_nacimiento, p.fecha_inicio), e.fecha_nacimiento) > p.fecha_inicio, 1, 0)
  FROM BienestarOLTP.dbo.MATRICULA m
  JOIN BienestarOLTP.dbo.PERIODO_ACADEMICO p ON p.id_periodo = m.id_periodo
  WHERE m.cod_estudiante = e.cod_estudiante
  ORDER BY p.fecha_inicio DESC
) x;
GO
CREATE OR ALTER VIEW v_datosProgramaAcademico AS
SELECT Escuela = esc.nombre, Facultad = fac.nombre, id_escuela = esc.id_escuela
FROM BienestarOLTP.dbo.ESCUELA esc
JOIN BienestarOLTP.dbo.FACULTAD fac ON fac.id_facultad = esc.id_facultad;
GO
CREATE OR ALTER VIEW v_datosInteraccion AS
SELECT TipoInteraccion = ti.descripcion, TipoVinculo = tv.nombre, Modalidad = mo.nombre, id_tipo_inter = ti.id_tipo_inter
FROM BienestarOLTP.dbo.TIPO_INTERACCION ti
JOIN BienestarOLTP.dbo.TIPO_VINCULO tv ON tv.id_vinculo = ti.id_vinculo
JOIN BienestarOLTP.dbo.MODALIDAD   mo ON mo.id_modalidad = ti.id_modalidad;
GO
CREATE OR ALTER VIEW v_datosActividad AS
SELECT Actividad = a.nombre, TipoActividad = ta.nombre, Intensidad = i.nombre, id_actividad = a.id_actividad
FROM BienestarOLTP.dbo.ACTIVIDAD a
JOIN BienestarOLTP.dbo.TIPO_ACTIVIDAD ta ON ta.id_tipo_act = a.id_tipo_act
JOIN BienestarOLTP.dbo.INTENSIDAD i ON i.id_intensidad = a.id_intensidad;
GO
-- Dimensiones de catálogo cerrado: se generan a partir de los valores permitidos
CREATE OR ALTER VIEW v_datosNivel AS
SELECT CategoriaBienestar = IIF(d.n >= (SELECT valor FROM BienestarOLTP.dbo.REGLA_BIENESTAR WHERE codigo = 'MIN_DOMINIOS'), 'Suficiente', 'No suficiente'),
       DominiosSuficientes = d.n
FROM (VALUES (0),(1),(2),(3)) d(n);
GO
CREATE OR ALTER VIEW v_datosSeguimiento AS
SELECT Estado = e.nombre, MotivoAlerta = r.descripcion, id_regla = r.id_regla
FROM (VALUES ('Abierto'),('En contacto'),('Derivado'),('Cerrado')) e(nombre)
CROSS JOIN BienestarOLTP.dbo.REGLA_BIENESTAR r
WHERE r.tipo = 'ALERTA';
GO
CREATE OR ALTER VIEW v_datosRecomendacion AS
SELECT Categoria = c.nombre, Origen = o.nombre, Estado = e.nombre
FROM (VALUES ('Interacción'),('Actividad'),('Autocuidado'),('Apoyo')) c(nombre)
CROSS JOIN (VALUES ('Regla'),('IA')) o(nombre)
CROSS JOIN (VALUES ('Nueva'),('Vista'),('Aplicada'),('Descartada')) e(nombre);
GO
-- Poblamiento de las dimensiones: MERGE evita duplicados y actualiza los cambios
CREATE OR ALTER PROCEDURE usp_ETL_Dimensiones AS
BEGIN
  SET NOCOUNT ON; SET LANGUAGE Spanish;
  DECLARE @run INT, @n INT = 0;
  INSERT AUDITORIA_ETL(paso) VALUES ('Dimensiones'); SET @run = SCOPE_IDENTITY();
  BEGIN TRY
    BEGIN TRAN;
    MERGE DimTiempo AS d USING v_datosTiempo AS o ON d.idfecha = o.idfecha
    WHEN MATCHED THEN UPDATE SET Anual=o.Anual, Semestre=o.Semestre, Trimestre=o.Trimestre, Mes=o.Mes,
         Semana=o.Semana, InicioSemana=o.InicioSemana, DiaSemana=o.DiaSemana,
         PeriodoAcademico=o.PeriodoAcademico, OlaMedicion=o.OlaMedicion
    WHEN NOT MATCHED THEN INSERT (Anual,Semestre,Trimestre,Mes,Semana,InicioSemana,DiaSemana,PeriodoAcademico,OlaMedicion,idfecha)
         VALUES (o.Anual,o.Semestre,o.Trimestre,o.Mes,o.Semana,o.InicioSemana,o.DiaSemana,o.PeriodoAcademico,o.OlaMedicion,o.idfecha);
    SET @n += @@ROWCOUNT;
    MERGE DimEstudiante AS d USING v_datosEstudiante AS o ON d.cod_estudiante = o.cod_estudiante
    WHEN MATCHED THEN UPDATE SET RangoEdad=o.RangoEdad, Sexo=o.Sexo, CicloEstudios=o.CicloEstudios, RangoIngreso=o.RangoIngreso
    WHEN NOT MATCHED THEN INSERT (RangoEdad,Sexo,CicloEstudios,RangoIngreso,cod_estudiante)
         VALUES (o.RangoEdad,o.Sexo,o.CicloEstudios,o.RangoIngreso,o.cod_estudiante);
    SET @n += @@ROWCOUNT;
    MERGE DimProgramaAcademico AS d USING v_datosProgramaAcademico AS o ON d.id_escuela = o.id_escuela
    WHEN MATCHED THEN UPDATE SET Escuela=o.Escuela, Facultad=o.Facultad
    WHEN NOT MATCHED THEN INSERT (Escuela,Facultad,id_escuela) VALUES (o.Escuela,o.Facultad,o.id_escuela);
    SET @n += @@ROWCOUNT;
    MERGE DimInteraccionSocial AS d USING v_datosInteraccion AS o ON d.id_tipo_inter = o.id_tipo_inter
    WHEN MATCHED THEN UPDATE SET TipoInteraccion=o.TipoInteraccion, TipoVinculo=o.TipoVinculo, Modalidad=o.Modalidad
    WHEN NOT MATCHED THEN INSERT (TipoInteraccion,TipoVinculo,Modalidad,id_tipo_inter)
         VALUES (o.TipoInteraccion,o.TipoVinculo,o.Modalidad,o.id_tipo_inter);
    SET @n += @@ROWCOUNT;
    MERGE DimActividad AS d USING v_datosActividad AS o ON d.id_actividad = o.id_actividad
    WHEN MATCHED THEN UPDATE SET Actividad=o.Actividad, TipoActividad=o.TipoActividad, Intensidad=o.Intensidad
    WHEN NOT MATCHED THEN INSERT (Actividad,TipoActividad,Intensidad,id_actividad)
         VALUES (o.Actividad,o.TipoActividad,o.Intensidad,o.id_actividad);
    SET @n += @@ROWCOUNT;
    MERGE DimNivelBienestar AS d USING v_datosNivel AS o ON d.DominiosSuficientes = o.DominiosSuficientes
    WHEN MATCHED THEN UPDATE SET CategoriaBienestar = o.CategoriaBienestar
    WHEN NOT MATCHED THEN INSERT (CategoriaBienestar, DominiosSuficientes) VALUES (o.CategoriaBienestar, o.DominiosSuficientes);
    SET @n += @@ROWCOUNT;
    MERGE DimSeguimiento AS d USING v_datosSeguimiento AS o ON d.Estado = o.Estado AND d.id_regla = o.id_regla
    WHEN MATCHED THEN UPDATE SET MotivoAlerta = o.MotivoAlerta
    WHEN NOT MATCHED THEN INSERT (Estado, MotivoAlerta, id_regla) VALUES (o.Estado, o.MotivoAlerta, o.id_regla);
    SET @n += @@ROWCOUNT;
    MERGE DimRecomendacion AS d USING v_datosRecomendacion AS o ON d.Categoria = o.Categoria AND d.Origen = o.Origen AND d.Estado = o.Estado
    WHEN NOT MATCHED THEN INSERT (Categoria, Origen, Estado) VALUES (o.Categoria, o.Origen, o.Estado);
    SET @n += @@ROWCOUNT;
    COMMIT;
    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), insertadas = @n, estado = 'OK' WHERE id_run = @run;
  END TRY
  BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), estado = 'ERROR', mensaje = LEFT(ERROR_MESSAGE(), 500) WHERE id_run = @run;
    THROW;
  END CATCH
END;
GO
