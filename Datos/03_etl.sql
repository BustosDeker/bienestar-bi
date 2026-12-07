/*==============================================================================
 03 - ETL  (POBLAMIENTO DEL DATA MART Mart_Bienestar DESDE BienestarOLTP)
   Un solo archivo, con la misma estructura del ETL del curso:
   - Dimensiones: «Preparando datos» (SELECT con JOIN sobre el OLTP) y
     MERGE ... WHEN NOT MATCHED THEN INSERT. Donde un atributo puede cambiar
     (estudiante, tiempo, nivel de bienestar, motivo de alerta) el MERGE también
     lleva WHEN MATCHED ... UPDATE.
   - Hechos: DELETE + INSERT ... SELECT, uniendo cada tabla transaccional con su
     dimensión por el id original para obtener las Key.
   - Verificación: filas y totales del mart contra el OLTP.

 Ejecutar después de 01_oltp, seed/01_seed_oltp y 02_mart. Se puede ejecutar
 las veces que se quiera: los MERGE no duplican dimensiones y los hechos se recargan.

 Todo el ETL queda dentro de dbo.usp_ETL_Completo (la aplicación lo llama con
 EXEC). Al ejecutar este archivo se crea el procedimiento y se ejecuta de inmediato.
==============================================================================*/

USE Mart_Bienestar;
GO
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;  -- requerido por el índice filtrado de DimTiempo
GO

CREATE OR ALTER PROCEDURE dbo.usp_ETL_Completo AS
BEGIN
  SET NOCOUNT ON;
  -- Si el cliente cancela (p. ej., la API corta por tiempo), la transacción se deshace en el acto.
  -- Sin esto quedaba abierta en la conexión, con los hechos bloqueados para el resto de la aplicación.
  SET XACT_ABORT ON;
  SET QUOTED_IDENTIFIER ON;
  SET LANGUAGE Spanish;      -- nombres de mes y día en español (DATENAME)
  DECLARE @run INT, @n INT = 0, @leidas INT, @tot INT;
  DECLARE @t DATETIME2, @tiempos VARCHAR(500) = '';   -- tiempo de cada sentencia de la Parte B (va a AUDITORIA_ETL.mensaje)

  INSERT AUDITORIA_ETL(paso) VALUES ('Dimensiones'); SET @run = SCOPE_IDENTITY();
  BEGIN TRY
    BEGIN TRAN;

    /*==========================================================================
     PARTE A. DIMENSIONES
    ==========================================================================*/

    ---------------------------------------------------------------- A.1 DimTiempo
    -- Preparando datos: calendario completo de los periodos con olas (para poder contar
    -- semanas con 0) + fechas de encuestas, interacciones, actividades, cierres,
    -- seguimientos y recomendaciones. El periodo y la ola se asignan por las fechas
    -- de PERIODO_ACADEMICO y OLA_MEDICION, no por el mes calendario.
    MERGE Mart_Bienestar.dbo.DimTiempo AS dim USING
    (SELECT DISTINCT
            Anual            = YEAR(f.fecha),
            Semestre         = CAST(YEAR(f.fecha) AS VARCHAR(4)) + '-' + IIF(MONTH(f.fecha) < 7, 'S1', 'S2'),
            Trimestre        = CAST(YEAR(f.fecha) AS VARCHAR(4)) + '-T' + CAST(DATEPART(QUARTER, f.fecha) AS VARCHAR(1)),
            Mes              = DATENAME(MONTH, f.fecha),
            Semana           = DATEPART(ISO_WEEK, f.fecha),
            InicioSemana     = DATEADD(DAY, -(DATEDIFF(DAY, '19000101', f.fecha) % 7), f.fecha),  -- lunes
            DiaSemana        = DATENAME(WEEKDAY, f.fecha),
            PeriodoAcademico = pa.codigo,
            OlaMedicion      = CAST(om.numero AS VARCHAR(10)),
            Fecha            = CAST(f.fecha AS DATE)
     FROM (SELECT fecha = DATEADD(DAY, n.n, p.fecha_inicio)
           FROM BienestarOLTP.dbo.PERIODO_ACADEMICO p
                INNER JOIN (SELECT DISTINCT id_periodo FROM BienestarOLTP.dbo.OLA_MEDICION) o ON o.id_periodo = p.id_periodo
                CROSS APPLY (SELECT TOP (DATEDIFF(DAY, p.fecha_inicio, p.fecha_fin) + 1)
                                    n = ROW_NUMBER() OVER (ORDER BY (SELECT 1)) - 1
                             FROM sys.all_objects a CROSS JOIN sys.all_objects b) n
           UNION SELECT fecha_aplicacion FROM BienestarOLTP.dbo.ENCUESTA_BIENESTAR
           UNION SELECT fecha            FROM BienestarOLTP.dbo.REGISTRO_INTERACCION
           UNION SELECT fecha            FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD
           UNION SELECT semana_inicio    FROM BienestarOLTP.dbo.REGISTRO_SEMANAL
           UNION SELECT fecha_apertura   FROM BienestarOLTP.dbo.SEGUIMIENTO
           UNION SELECT fecha            FROM BienestarOLTP.dbo.RECOMENDACION) AS f
          LEFT JOIN BienestarOLTP.dbo.PERIODO_ACADEMICO pa ON f.fecha BETWEEN pa.fecha_inicio AND pa.fecha_fin
          LEFT JOIN BienestarOLTP.dbo.OLA_MEDICION om      ON om.id_periodo = pa.id_periodo
                                                          AND f.fecha BETWEEN om.fecha_inicio AND om.fecha_fin) AS oltp
    ON oltp.Fecha = dim.idfecha
    WHEN MATCHED AND (ISNULL(dim.PeriodoAcademico, '') <> ISNULL(oltp.PeriodoAcademico, '')
                   OR ISNULL(dim.OlaMedicion, '')      <> ISNULL(oltp.OlaMedicion, '')) THEN
        UPDATE SET PeriodoAcademico = oltp.PeriodoAcademico, OlaMedicion = oltp.OlaMedicion
    WHEN NOT MATCHED THEN
        INSERT (Anual, Semestre, Trimestre, Mes, Semana, InicioSemana, DiaSemana, PeriodoAcademico, OlaMedicion, idfecha)
        VALUES (Anual, Semestre, Trimestre, Mes, Semana, InicioSemana, DiaSemana, PeriodoAcademico, OlaMedicion, Fecha);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.2 DimEstudiante
    -- Preparando datos: ESTUDIANTE + RANGO_INGRESO + matrícula más reciente (una fila por estudiante)
    MERGE Mart_Bienestar.dbo.DimEstudiante AS dim USING
    (SELECT RangoEdad = CASE WHEN x.edad BETWEEN 18 AND 20 THEN '18 a 20'
                             WHEN x.edad BETWEEN 21 AND 23 THEN '21 a 23'
                             ELSE '24 o más' END,
            Sexo           = e.sexo,
            CicloEstudios  = x.ciclo,
            RangoIngreso   = ISNULL(ri.descripcion, 'No informa'),
            cod_estudiante = e.cod_estudiante
     FROM BienestarOLTP.dbo.ESTUDIANTE e
          LEFT JOIN BienestarOLTP.dbo.RANGO_INGRESO ri ON ri.id_rango = e.id_rango
          OUTER APPLY (SELECT TOP 1 m.ciclo,
                              -- edad cumplida al inicio del periodo de la matrícula
                              edad = DATEDIFF(YEAR, e.fecha_nacimiento, p.fecha_inicio)
                                   - IIF(DATEADD(YEAR, DATEDIFF(YEAR, e.fecha_nacimiento, p.fecha_inicio), e.fecha_nacimiento) > p.fecha_inicio, 1, 0)
                       FROM BienestarOLTP.dbo.MATRICULA m
                            INNER JOIN BienestarOLTP.dbo.PERIODO_ACADEMICO p ON p.id_periodo = m.id_periodo
                       WHERE m.cod_estudiante = e.cod_estudiante
                       ORDER BY p.fecha_inicio DESC) x) AS oltp
    ON oltp.cod_estudiante = dim.cod_estudiante
    WHEN MATCHED AND (ISNULL(dim.RangoEdad, '') <> oltp.RangoEdad OR ISNULL(dim.CicloEstudios, 0) <> ISNULL(oltp.CicloEstudios, 0)
                   OR ISNULL(dim.RangoIngreso, '') <> oltp.RangoIngreso OR ISNULL(dim.Sexo, '') <> oltp.Sexo) THEN
        UPDATE SET RangoEdad = oltp.RangoEdad, Sexo = oltp.Sexo, CicloEstudios = oltp.CicloEstudios, RangoIngreso = oltp.RangoIngreso
    WHEN NOT MATCHED THEN
        INSERT (RangoEdad, Sexo, CicloEstudios, RangoIngreso, cod_estudiante)
        VALUES (RangoEdad, Sexo, CicloEstudios, RangoIngreso, cod_estudiante);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.3 DimProgramaAcademico
    -- Preparando datos: ESCUELA + FACULTAD
    MERGE Mart_Bienestar.dbo.DimProgramaAcademico AS dim USING
    (SELECT Escuela = esc.nombre, Facultad = fac.nombre, id_escuela = esc.id_escuela
     FROM BienestarOLTP.dbo.ESCUELA esc
          INNER JOIN BienestarOLTP.dbo.FACULTAD fac ON fac.id_facultad = esc.id_facultad) AS oltp
    ON oltp.id_escuela = dim.id_escuela
    WHEN NOT MATCHED THEN
        INSERT (Escuela, Facultad, id_escuela)
        VALUES (Escuela, Facultad, id_escuela);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.4 DimInteraccionSocial
    -- Preparando datos: TIPO_INTERACCION + TIPO_VINCULO + MODALIDAD
    MERGE Mart_Bienestar.dbo.DimInteraccionSocial AS dim USING
    (SELECT TipoInteraccion = ti.descripcion, TipoVinculo = tv.nombre, Modalidad = mo.nombre,
            id_tipo_inter = ti.id_tipo_inter
     FROM BienestarOLTP.dbo.TIPO_INTERACCION ti
          INNER JOIN BienestarOLTP.dbo.TIPO_VINCULO tv ON tv.id_vinculo = ti.id_vinculo
          INNER JOIN BienestarOLTP.dbo.MODALIDAD mo    ON mo.id_modalidad = ti.id_modalidad) AS oltp
    ON oltp.id_tipo_inter = dim.id_tipo_inter
    WHEN NOT MATCHED THEN
        INSERT (TipoInteraccion, TipoVinculo, Modalidad, id_tipo_inter)
        VALUES (TipoInteraccion, TipoVinculo, Modalidad, id_tipo_inter);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.5 DimActividad
    -- Preparando datos: ACTIVIDAD + TIPO_ACTIVIDAD + INTENSIDAD
    MERGE Mart_Bienestar.dbo.DimActividad AS dim USING
    (SELECT Actividad = a.nombre, TipoActividad = ta.nombre, Intensidad = i.nombre, id_actividad = a.id_actividad
     FROM BienestarOLTP.dbo.ACTIVIDAD a
          INNER JOIN BienestarOLTP.dbo.TIPO_ACTIVIDAD ta ON ta.id_tipo_act = a.id_tipo_act
          INNER JOIN BienestarOLTP.dbo.INTENSIDAD i      ON i.id_intensidad = a.id_intensidad) AS oltp
    ON oltp.id_actividad = dim.id_actividad
    WHEN NOT MATCHED THEN
        INSERT (Actividad, TipoActividad, Intensidad, id_actividad)
        VALUES (Actividad, TipoActividad, Intensidad, id_actividad);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.6 DimTrayectoria
    -- Preparando datos: dominios suficientes (0 a 3) x cambio respecto de la medición anterior x uso de recomendaciones.
    -- La categoría de bienestar sale de la regla MIN_DOMINIOS.
    MERGE Mart_Bienestar.dbo.DimTrayectoria AS dim USING
    (SELECT DominiosSuficientes = d.n,
            CategoriaBienestar  = IIF(d.n >= (SELECT valor FROM BienestarOLTP.dbo.REGLA_BIENESTAR WHERE codigo = 'MIN_DOMINIOS'), 'Suficiente', 'No suficiente'),
            CategoriaCambio     = c.nombre,
            UsoRecomendaciones  = u.nombre
     FROM (VALUES (0), (1), (2), (3)) d(n)
          CROSS JOIN (VALUES ('Primera medición'), ('Mejora'), ('Estable'), ('Deterioro')) c(nombre)
          CROSS JOIN (VALUES ('Aplicó'), ('No aplicó'), ('Sin recomendaciones')) u(nombre)) AS oltp
    ON oltp.DominiosSuficientes = dim.DominiosSuficientes AND oltp.CategoriaCambio = dim.CategoriaCambio
   AND oltp.UsoRecomendaciones = dim.UsoRecomendaciones
    WHEN MATCHED AND ISNULL(dim.CategoriaBienestar, '') <> oltp.CategoriaBienestar THEN
        UPDATE SET CategoriaBienestar = oltp.CategoriaBienestar
    WHEN NOT MATCHED THEN
        INSERT (DominiosSuficientes, CategoriaBienestar, CategoriaCambio, UsoRecomendaciones)
        VALUES (DominiosSuficientes, CategoriaBienestar, CategoriaCambio, UsoRecomendaciones);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.6b DimDominio
    -- Preparando datos: los tres dominios y la medida que se evalúa en cada uno
    MERGE Mart_Bienestar.dbo.DimDominio AS dim USING
    (SELECT Dominio = d.dominio, Instrumento = d.instrumento, Medida = d.medida
     FROM (VALUES ('Satisfacción', 'SWLS', 'PuntajeSWLS'),
                  ('Afecto', 'SPANE', 'BalanceAfectivo'),
                  ('Florecimiento', 'FLOR', 'PuntajeFlorecimiento')) d(dominio, instrumento, medida)) AS oltp
    ON oltp.Dominio = dim.Dominio
    WHEN NOT MATCHED THEN
        INSERT (Dominio, Instrumento, Medida)
        VALUES (Dominio, Instrumento, Medida);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.7 DimSeguimiento
    -- Preparando datos: estados posibles x reglas de alerta (REGLA_BIENESTAR)
    MERGE Mart_Bienestar.dbo.DimSeguimiento AS dim USING
    (SELECT Estado = e.nombre, MotivoAlerta = r.descripcion, id_regla = r.id_regla
     FROM (VALUES ('Abierto'), ('En contacto'), ('Derivado'), ('Cerrado')) e(nombre)
          CROSS JOIN BienestarOLTP.dbo.REGLA_BIENESTAR r
     WHERE r.tipo = 'ALERTA') AS oltp
    ON oltp.Estado = dim.Estado AND oltp.id_regla = dim.id_regla
    WHEN MATCHED AND ISNULL(dim.MotivoAlerta, '') <> oltp.MotivoAlerta THEN
        UPDATE SET MotivoAlerta = oltp.MotivoAlerta
    WHEN NOT MATCHED THEN
        INSERT (Estado, MotivoAlerta, id_regla)
        VALUES (Estado, MotivoAlerta, id_regla);
    SET @n += @@ROWCOUNT;

    ---------------------------------------------------------------- A.8 DimRecomendacion
    -- Preparando datos: categoría x origen x estado (catálogo cerrado)
    MERGE Mart_Bienestar.dbo.DimRecomendacion AS dim USING
    (SELECT Categoria = c.nombre, Origen = o.nombre, Estado = e.nombre
     FROM (VALUES ('Interacción'), ('Actividad'), ('Autocuidado'), ('Apoyo')) c(nombre)
          CROSS JOIN (VALUES ('Regla'), ('IA')) o(nombre)
          CROSS JOIN (VALUES ('Nueva'), ('Vista'), ('Aplicada'), ('Descartada')) e(nombre)) AS oltp
    ON oltp.Categoria = dim.Categoria AND oltp.Origen = dim.Origen AND oltp.Estado = dim.Estado
    WHEN NOT MATCHED THEN
        INSERT (Categoria, Origen, Estado)
        VALUES (Categoria, Origen, Estado);
    SET @n += @@ROWCOUNT;

    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), insertadas = @n, estado = 'OK' WHERE id_run = @run;

    /*==========================================================================
     PARTE B. HECHOS
     Nota de memoria: en RDS db.t3.micro (1 GB para Windows y SQL Server Express) el servidor
     dispone de unos 4 MB para las consultas. Los INSERT que unen con las dimensiones mediante
     hash pedían más, esperaban 25 s cada uno y el ETL completo tardaba unos 40 minutos.
     OPTION (LOOP JOIN, MAXDOP 1) une por índice sin pedir esa memoria; el resultado es el mismo.
     Los DELETE llevan WITH (TABLOCK): un solo bloqueo de tabla y el montón libera sus páginas.
     Al borrar, SQL Server ordena las filas para quitarlas de los dos índices de cada hecho; con
     38 727 filas ese orden no cabía en la memoria y vaciar Hecho_Interaccion tardaba 2-3 minutos.
     Por eso las tablas grandes se vacían por tandas de 5 000 filas (dentro de la misma transacción).
    ==========================================================================*/
    INSERT AUDITORIA_ETL(paso) VALUES ('Hechos'); SET @run = SCOPE_IDENTITY(); SET @n = 0; SET @t = SYSDATETIME();

    ---------------------------------------------------------------- B.1 Hecho_Bienestar y Hecho_Dominio
    -- Preparando datos: una fila por encuesta completa (25 respuestas: 5 SWLS + 12 SPANE + 8 Florecimiento).
    -- Los umbrales se leen de REGLA_BIENESTAR; la variación usa LAG entre las olas del estudiante; el cambio es
    -- relevante a partir de CAMBIO_RELEVANTE puntos; "Aplicó" = recomendaciones aplicadas entre la encuesta
    -- anterior (o el inicio del periodo) y esta encuesta.
    DELETE FROM Mart_Bienestar.dbo.Hecho_Dominio WITH (TABLOCK);
    SET @tiempos += 'del_dominio ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    DELETE FROM Mart_Bienestar.dbo.Hecho_Bienestar WITH (TABLOCK);
    SET @tiempos += 'del_bienestar ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    IF OBJECT_ID('tempdb..#enc') IS NOT NULL DROP TABLE #enc;
    WITH u AS (
      SELECT SufSWLS     = MAX(IIF(codigo = 'SUF_SWLS',        valor, NULL)),
             SufAfecto   = MAX(IIF(codigo = 'SUF_AFECTO',      valor, NULL)),
             SufFlor     = MAX(IIF(codigo = 'SUF_FLOR',        valor, NULL)),
             MinDominios = MAX(IIF(codigo = 'MIN_DOMINIOS',    valor, NULL)),
             AlrSWLS     = MAX(IIF(codigo = 'ALR_SWLS_BAJO',   valor, NULL)),
             AlrDominios = MAX(IIF(codigo = 'ALR_DOMINIOS',    valor, NULL)),
             AlrCaida    = MAX(IIF(codigo = 'ALR_CAIDA',       valor, NULL)),
             Relevante   = MAX(IIF(codigo = 'CAMBIO_RELEVANTE', valor, NULL))
      FROM BienestarOLTP.dbo.REGLA_BIENESTAR),
    r AS (
      SELECT eb.id_encuesta, eb.cod_estudiante, eb.id_ola, eb.fecha_aplicacion,
             SWLS = SUM(CASE WHEN s.codigo = 'SWLS'  THEN x.valor END),
             AP   = SUM(CASE WHEN s.codigo = 'SPANE' AND it.subescala = 'P' THEN x.valor END),
             AN   = SUM(CASE WHEN s.codigo = 'SPANE' AND it.subescala = 'N' THEN x.valor END),
             FLOR = SUM(CASE WHEN s.codigo = 'FLOR'  THEN x.valor END)
      FROM BienestarOLTP.dbo.ENCUESTA_BIENESTAR eb
           INNER JOIN BienestarOLTP.dbo.RESPUESTA x    ON x.id_encuesta = eb.id_encuesta
           INNER JOIN BienestarOLTP.dbo.ITEM it        ON it.id_item = x.id_item
           INNER JOIN BienestarOLTP.dbo.INSTRUMENTO s  ON s.id_instrumento = it.id_instrumento
      GROUP BY eb.id_encuesta, eb.cod_estudiante, eb.id_ola, eb.fecha_aplicacion
      HAVING COUNT(*) = 25),
    c AS (
      SELECT r.*, Balance = r.AP - r.AN,
             Dom    = IIF(r.SWLS >= u.SufSWLS, 1, 0) + IIF(r.AP - r.AN >= u.SufAfecto, 1, 0) + IIF(r.FLOR >= u.SufFlor, 1, 0),
             Previo = LAG(r.SWLS) OVER (PARTITION BY r.cod_estudiante ORDER BY o.fecha_inicio),
             FechaPrevia = LAG(r.fecha_aplicacion) OVER (PARTITION BY r.cod_estudiante ORDER BY o.fecha_inicio),
             u.SufSWLS, u.SufAfecto, u.SufFlor, u.MinDominios, u.AlrSWLS, u.AlrDominios, u.AlrCaida, u.Relevante
      FROM r
           INNER JOIN BienestarOLTP.dbo.OLA_MEDICION o ON o.id_ola = r.id_ola
           CROSS JOIN u)
    SELECT c.*,
           Cambio = CASE WHEN c.Previo IS NULL                  THEN 'Primera medición'
                         WHEN c.SWLS - c.Previo >= c.Relevante  THEN 'Mejora'
                         WHEN c.Previo - c.SWLS >= c.Relevante  THEN 'Deterioro'
                         ELSE 'Estable' END,
           Uso    = CASE WHEN EXISTS (SELECT 1 FROM BienestarOLTP.dbo.RECOMENDACION rc
                                      WHERE rc.cod_estudiante = c.cod_estudiante AND rc.estado = 'APLICADA'
                                        AND rc.fecha > ISNULL(c.FechaPrevia, '19000101') AND rc.fecha <= c.fecha_aplicacion) THEN 'Aplicó'
                         WHEN EXISTS (SELECT 1 FROM BienestarOLTP.dbo.RECOMENDACION rc
                                      WHERE rc.cod_estudiante = c.cod_estudiante
                                        AND rc.fecha > ISNULL(c.FechaPrevia, '19000101') AND rc.fecha <= c.fecha_aplicacion) THEN 'No aplicó'
                         ELSE 'Sin recomendaciones' END
    INTO #enc
    FROM c;
    SET @tiempos += 'enc ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();

    INSERT INTO Mart_Bienestar.dbo.Hecho_Bienestar
    (KeyEstudiante, KeyTiempo, KeyPrograma, KeyTrayectoria, id_encuesta, PuntajeSWLS, AfectoPositivo, AfectoNegativo, BalanceAfectivo,
     PuntajeFlorecimiento, BienestarSuficiente, AlertaBienestar, VariacionPuntajeSWLS, CambioSWLS, NroConVariacion, NroEncuestas)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, dy.KeyTrayectoria, e.id_encuesta,
           PuntajeSWLS          = e.SWLS,
           AfectoPositivo       = e.AP,
           AfectoNegativo       = e.AN,
           BalanceAfectivo      = e.Balance,
           PuntajeFlorecimiento = e.FLOR,
           BienestarSuficiente  = IIF(e.Dom >= e.MinDominios, 1, 0),
           AlertaBienestar      = IIF(e.SWLS < e.AlrSWLS OR e.Dom <= e.AlrDominios OR (e.Previo - e.SWLS) >= e.AlrCaida, 1, 0),
           VariacionPuntajeSWLS = e.SWLS - e.Previo,
           CambioSWLS           = CASE e.Cambio WHEN 'Mejora' THEN 1 WHEN 'Deterioro' THEN -1 ELSE 0 END,
           NroConVariacion      = IIF(e.Previo IS NULL, 0, 1),
           NroEncuestas         = 1
    FROM #enc e
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = e.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = e.fecha_aplicacion
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela
         INNER JOIN Mart_Bienestar.dbo.DimTrayectoria dy          ON dy.DominiosSuficientes = e.Dom AND dy.CategoriaCambio = e.Cambio
                                                                 AND dy.UsoRecomendaciones = e.Uso
    OPTION (LOOP JOIN, MAXDOP 1);   -- ver nota de memoria en la cabecera de la Parte B
    SET @n += @@ROWCOUNT;

    SET @tiempos += 'ins_bienestar ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    -- Hecho_Dominio: una fila por encuesta y dominio (3 por encuesta), con la suficiencia de cada dominio
    INSERT INTO Mart_Bienestar.dbo.Hecho_Dominio
    (KeyEstudiante, KeyTiempo, KeyPrograma, KeyDominio, id_encuesta, DominioSuficiente, NroEvaluaciones)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, dd.KeyDominio, e.id_encuesta,
           DominioSuficiente = v.suficiente,
           NroEvaluaciones   = 1
    FROM #enc e
         CROSS APPLY (VALUES ('Satisfacción',  IIF(e.SWLS >= e.SufSWLS, 1, 0)),
                             ('Afecto',        IIF(e.Balance >= e.SufAfecto, 1, 0)),
                             ('Florecimiento', IIF(e.FLOR >= e.SufFlor, 1, 0))) v(dominio, suficiente)
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = e.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = e.fecha_aplicacion
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela
         INNER JOIN Mart_Bienestar.dbo.DimDominio dd              ON dd.Dominio = v.dominio
    OPTION (LOOP JOIN, MAXDOP 1);   -- ver nota de memoria en la cabecera de la Parte B
    SET @n += @@ROWCOUNT;
    DROP TABLE #enc;

    SET @tiempos += 'ins_dominio ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    ---------------------------------------------------------------- B.2 Hecho_Interaccion
    -- Una fila por interacción. Horas significativas: solo valoración 4 o 5
    WHILE 1 = 1   -- por tandas: ver nota de memoria en la cabecera de la Parte B
    BEGIN
      DELETE TOP (5000) FROM Mart_Bienestar.dbo.Hecho_Interaccion WITH (TABLOCK);
      IF @@ROWCOUNT < 5000 BREAK;
    END
    SET @tiempos += 'del_interaccion ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    INSERT INTO Mart_Bienestar.dbo.Hecho_Interaccion
    (KeyEstudiante, KeyTiempo, KeyPrograma, KeyInteraccion, id_registro, HorasSignificativas, ValoracionInteraccion, NroInteracciones)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, di.KeyInteraccion, ri.id_registro,
           HorasSignificativas   = IIF(ri.valoracion >= 4, ri.duracion_horas, 0),
           ValoracionInteraccion = ri.valoracion,
           NroInteracciones      = 1
    FROM BienestarOLTP.dbo.REGISTRO_INTERACCION ri
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = ri.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = ri.fecha
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela
         INNER JOIN Mart_Bienestar.dbo.DimInteraccionSocial di    ON di.id_tipo_inter = ri.id_tipo_inter
    OPTION (LOOP JOIN, MAXDOP 1);   -- ver nota de memoria en la cabecera de la Parte B
    SET @n += @@ROWCOUNT;

    SET @tiempos += 'ins_interaccion ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    ---------------------------------------------------------------- B.3 Hecho_Actividad
    -- Una fila por actividad registrada
    WHILE 1 = 1   -- por tandas: ver nota de memoria en la cabecera de la Parte B
    BEGIN
      DELETE TOP (5000) FROM Mart_Bienestar.dbo.Hecho_Actividad WITH (TABLOCK);
      IF @@ROWCOUNT < 5000 BREAK;
    END
    SET @tiempos += 'del_actividad ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    INSERT INTO Mart_Bienestar.dbo.Hecho_Actividad
    (KeyEstudiante, KeyTiempo, KeyPrograma, KeyActividad, id_registro, MinutosActividad)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, da.KeyActividad, ra.id_registro,
           MinutosActividad = ra.duracion_min
    FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD ra
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = ra.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = ra.fecha
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela
         INNER JOIN Mart_Bienestar.dbo.DimActividad da            ON da.id_actividad = ra.id_actividad
    OPTION (LOOP JOIN, MAXDOP 1);   -- ver nota de memoria en la cabecera de la Parte B
    SET @n += @@ROWCOUNT;

    SET @tiempos += 'ins_actividad ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    ---------------------------------------------------------------- B.4 Hecho_HabitoSemanal
    -- Una fila por semana cerrada por el estudiante (incluye las semanas sin registros, con 0).
    -- DiasActividadFisica: fechas distintas con actividad física de 10 minutos o más (no es aditiva entre actividades).
    WHILE 1 = 1   -- por tandas: ver nota de memoria en la cabecera de la Parte B
    BEGIN
      DELETE TOP (5000) FROM Mart_Bienestar.dbo.Hecho_HabitoSemanal WITH (TABLOCK);
      IF @@ROWCOUNT < 5000 BREAK;
    END
    SET @tiempos += 'del_habito ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    INSERT INTO Mart_Bienestar.dbo.Hecho_HabitoSemanal
    (KeyEstudiante, KeyTiempo, KeyPrograma, id_registro_semanal, HorasSemana, DiasActividadFisica, NroRegistrosSemana)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, s.id_registro_semanal,
           HorasSemana = ISNULL((SELECT SUM(i.duracion_horas)
                                 FROM BienestarOLTP.dbo.REGISTRO_INTERACCION i
                                 WHERE i.cod_estudiante = s.cod_estudiante AND i.valoracion >= 4
                                   AND i.fecha BETWEEN s.semana_inicio AND DATEADD(DAY, 6, s.semana_inicio)), 0),
           DiasActividadFisica = (SELECT COUNT(DISTINCT a.fecha)
                                  FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD a
                                       INNER JOIN BienestarOLTP.dbo.ACTIVIDAD ac      ON ac.id_actividad = a.id_actividad
                                       INNER JOIN BienestarOLTP.dbo.TIPO_ACTIVIDAD ta ON ta.id_tipo_act = ac.id_tipo_act
                                  WHERE a.cod_estudiante = s.cod_estudiante AND ta.nombre = 'Actividad física'
                                    AND a.duracion_min >= 10
                                    AND a.fecha BETWEEN s.semana_inicio AND DATEADD(DAY, 6, s.semana_inicio)),
           NroRegistrosSemana  = 1
    FROM BienestarOLTP.dbo.REGISTRO_SEMANAL s
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = s.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = s.semana_inicio
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela;
    SET @n += @@ROWCOUNT;

    SET @tiempos += 'ins_habito ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    ---------------------------------------------------------------- B.5 Hecho_Seguimiento
    -- Hecho de estado: al recargarse refleja los cambios de estado hechos en la aplicación
    DELETE FROM Mart_Bienestar.dbo.Hecho_Seguimiento WITH (TABLOCK);
    SET @tiempos += 'del_seguimiento ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    INSERT INTO Mart_Bienestar.dbo.Hecho_Seguimiento
    (KeyEstudiante, KeyTiempo, KeyPrograma, KeySeguimiento, id_seguimiento, NroSeguimientos, NroSeguimientosCerrados)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, ds.KeySeguimiento, sg.id_seguimiento,
           NroSeguimientos         = 1,
           NroSeguimientosCerrados = IIF(sg.estado = 'CERRADO', 1, 0)
    FROM BienestarOLTP.dbo.SEGUIMIENTO sg
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = sg.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = sg.fecha_apertura
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela
         INNER JOIN Mart_Bienestar.dbo.DimSeguimiento ds          ON ds.id_regla = sg.id_regla
                                                                 AND ds.Estado = CASE sg.estado WHEN 'ABIERTO' THEN 'Abierto' WHEN 'EN_CONTACTO' THEN 'En contacto'
                                                                                                WHEN 'DERIVADO' THEN 'Derivado' ELSE 'Cerrado' END
    OPTION (LOOP JOIN, MAXDOP 1);   -- ver nota de memoria en la cabecera de la Parte B
    SET @n += @@ROWCOUNT;

    SET @tiempos += 'ins_seguimiento ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    ---------------------------------------------------------------- B.6 Hecho_Recomendacion
    -- Hecho de estado: al recargarse refleja lo que el estudiante marcó como vista, aplicada o descartada
    DELETE FROM Mart_Bienestar.dbo.Hecho_Recomendacion WITH (TABLOCK);
    SET @tiempos += 'del_recomendacion ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    INSERT INTO Mart_Bienestar.dbo.Hecho_Recomendacion
    (KeyEstudiante, KeyTiempo, KeyPrograma, KeyRecomendacion, id_recomendacion, NroRecomendaciones, NroRecomendacionesAplicadas)
    SELECT de.KeyEstudiante, dt.KeyTiempo, dp.KeyPrograma, dr.KeyRecomendacion, rc.id_recomendacion,
           NroRecomendaciones          = 1,
           NroRecomendacionesAplicadas = IIF(rc.estado = 'APLICADA', 1, 0)
    FROM BienestarOLTP.dbo.RECOMENDACION rc
         INNER JOIN BienestarOLTP.dbo.ESTUDIANTE est              ON est.cod_estudiante = rc.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimEstudiante de           ON de.cod_estudiante = est.cod_estudiante
         INNER JOIN Mart_Bienestar.dbo.DimTiempo dt               ON dt.idfecha = rc.fecha
         INNER JOIN Mart_Bienestar.dbo.DimProgramaAcademico dp    ON dp.id_escuela = est.id_escuela
         INNER JOIN Mart_Bienestar.dbo.DimRecomendacion dr        ON dr.Categoria = CASE rc.categoria WHEN 'INTERACCION' THEN 'Interacción' WHEN 'ACTIVIDAD' THEN 'Actividad'
                                                                                                     WHEN 'AUTOCUIDADO' THEN 'Autocuidado' ELSE 'Apoyo' END
                                                                 AND dr.Origen = IIF(rc.origen = 'IA', 'IA', 'Regla')
                                                                 AND dr.Estado = CASE rc.estado WHEN 'NUEVA' THEN 'Nueva' WHEN 'VISTA' THEN 'Vista'
                                                                                                WHEN 'APLICADA' THEN 'Aplicada' ELSE 'Descartada' END
    OPTION (LOOP JOIN, MAXDOP 1);   -- ver nota de memoria en la cabecera de la Parte B
    SET @n += @@ROWCOUNT;

    SET @tiempos += 'ins_recomendacion ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    COMMIT;
    SET @tiempos += 'commit ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();

    -- Auditoría: leídas del OLTP, cargadas en el mart y rechazadas (p. ej., encuestas incompletas)
    SELECT @leidas = (SELECT COUNT(*) FROM BienestarOLTP.dbo.ENCUESTA_BIENESTAR)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_INTERACCION)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_SEMANAL)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.SEGUIMIENTO)
                   + (SELECT COUNT(*) FROM BienestarOLTP.dbo.RECOMENDACION);
    SELECT @tot = (SELECT COUNT(*) FROM Hecho_Bienestar) + (SELECT COUNT(*) FROM Hecho_Interaccion)
                + (SELECT COUNT(*) FROM Hecho_Actividad) + (SELECT COUNT(*) FROM Hecho_HabitoSemanal)
                + (SELECT COUNT(*) FROM Hecho_Seguimiento) + (SELECT COUNT(*) FROM Hecho_Recomendacion);
    SET @tiempos += 'conteos ' + CAST(DATEDIFF(MILLISECOND, @t, SYSDATETIME()) AS VARCHAR(10)) + ' ms; '; SET @t = SYSDATETIME();
    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), leidas = @leidas, insertadas = @n, rechazadas = @leidas - @tot, estado = 'OK', mensaje = @tiempos WHERE id_run = @run;
    RAISERROR('Tiempos de la Parte B: %s', 0, 1, @tiempos) WITH NOWAIT;
  END TRY
  BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK;
    UPDATE AUDITORIA_ETL SET fin = SYSDATETIME(), estado = 'ERROR', mensaje = LEFT(ERROR_MESSAGE(), 500) WHERE id_run = @run;
    THROW;
  END CATCH
END;
GO

-- Ejecuta el ETL (también se puede lanzar desde la aplicación: Centro de ETL y calidad)
EXEC Mart_Bienestar.dbo.usp_ETL_Completo;
GO

/*==============================================================================
 PARTE C. VERIFICACIÓN — filas por tabla y totales contra la base transaccional
==============================================================================*/

-- Filas por tabla del data mart
SELECT t.name AS tabla, SUM(p.rows) AS filas
FROM sys.tables t INNER JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0,1)
GROUP BY t.name ORDER BY t.name;

-- Cada par de columnas «mart» y «oltp» debe coincidir (las encuestas incompletas no se cargan)
SELECT 'Hecho_Bienestar (encuestas completas)' AS hecho,
       mart = (SELECT COUNT(*) FROM Hecho_Bienestar),
       oltp = (SELECT COUNT(*) FROM (SELECT id_encuesta FROM BienestarOLTP.dbo.RESPUESTA GROUP BY id_encuesta HAVING COUNT(*) = 25) q)
UNION ALL
SELECT 'Hecho_Dominio (3 por encuesta)',
       (SELECT SUM(NroEvaluaciones) FROM Hecho_Dominio),
       3 * (SELECT COUNT(*) FROM (SELECT id_encuesta FROM BienestarOLTP.dbo.RESPUESTA GROUP BY id_encuesta HAVING COUNT(*) = 25) q)
UNION ALL
SELECT 'Hecho_Interaccion (horas significativas)',
       (SELECT SUM(HorasSignificativas) FROM Hecho_Interaccion),
       (SELECT SUM(duracion_horas) FROM BienestarOLTP.dbo.REGISTRO_INTERACCION WHERE valoracion >= 4)
UNION ALL
SELECT 'Hecho_Actividad (minutos)',
       (SELECT SUM(MinutosActividad) FROM Hecho_Actividad),
       (SELECT SUM(duracion_min) FROM BienestarOLTP.dbo.REGISTRO_ACTIVIDAD)
UNION ALL
SELECT 'Hecho_HabitoSemanal (semanas cerradas)',
       (SELECT SUM(NroRegistrosSemana) FROM Hecho_HabitoSemanal),
       (SELECT COUNT(*) FROM BienestarOLTP.dbo.REGISTRO_SEMANAL)
UNION ALL
SELECT 'Hecho_Seguimiento',
       (SELECT SUM(NroSeguimientos) FROM Hecho_Seguimiento),
       (SELECT COUNT(*) FROM BienestarOLTP.dbo.SEGUIMIENTO)
UNION ALL
SELECT 'Hecho_Recomendacion',
       (SELECT SUM(NroRecomendaciones) FROM Hecho_Recomendacion),
       (SELECT COUNT(*) FROM BienestarOLTP.dbo.RECOMENDACION);
GO
