CREATE DATABASE BienestarOLTP;
GO
USE BienestarOLTP;
GO
-- Estudiante y programa
CREATE TABLE FACULTAD (
  id_facultad INT IDENTITY(1,1) PRIMARY KEY,
  nombre      VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE ESCUELA (
  id_escuela  INT IDENTITY(1,1) PRIMARY KEY,
  id_facultad INT NOT NULL REFERENCES FACULTAD(id_facultad),
  nombre      VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE RANGO_INGRESO (
  id_rango    INT IDENTITY(1,1) PRIMARY KEY,
  descripcion VARCHAR(60) NOT NULL UNIQUE          -- incluye 'No informa'
);
CREATE TABLE ESTUDIANTE (
  cod_estudiante   INT PRIMARY KEY,                -- código seudonimizado
  id_escuela       INT NOT NULL REFERENCES ESCUELA(id_escuela),
  id_rango         INT NULL REFERENCES RANGO_INGRESO(id_rango),
  sexo             CHAR(1) NOT NULL CHECK (sexo IN ('F','M')),
  fecha_nacimiento DATE NOT NULL
);
-- Tiempo
CREATE TABLE PERIODO_ACADEMICO (
  id_periodo   INT IDENTITY(1,1) PRIMARY KEY,
  codigo       VARCHAR(10) NOT NULL UNIQUE,        -- p. ej. 2026-II
  fecha_inicio DATE NOT NULL,
  fecha_fin    DATE NOT NULL,
  CHECK (fecha_fin > fecha_inicio)
);
CREATE TABLE MATRICULA (
  id_matricula   INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  id_periodo     INT NOT NULL REFERENCES PERIODO_ACADEMICO(id_periodo),
  ciclo          INT NOT NULL CHECK (ciclo BETWEEN 1 AND 10),
  CONSTRAINT UQ_MATRICULA UNIQUE (cod_estudiante, id_periodo)
);
CREATE TABLE OLA_MEDICION (
  id_ola       INT IDENTITY(1,1) PRIMARY KEY,
  id_periodo   INT NOT NULL REFERENCES PERIODO_ACADEMICO(id_periodo),
  numero       INT NOT NULL CHECK (numero BETWEEN 1 AND 3),
  fecha_inicio DATE NOT NULL,
  fecha_fin    DATE NOT NULL,
  CHECK (fecha_fin >= fecha_inicio),
  CONSTRAINT UQ_OLA UNIQUE (id_periodo, numero)
);
-- Bienestar: instrumentos, encuesta y respuestas
CREATE TABLE INSTRUMENTO (
  id_instrumento INT IDENTITY(1,1) PRIMARY KEY,
  codigo         VARCHAR(10)  NOT NULL UNIQUE,     -- SWLS, SPANE, FLOR
  nombre         VARCHAR(120) NOT NULL,
  escala_min     INT NOT NULL,
  escala_max     INT NOT NULL
);
CREATE TABLE ITEM (
  id_item        INT IDENTITY(1,1) PRIMARY KEY,
  id_instrumento INT NOT NULL REFERENCES INSTRUMENTO(id_instrumento),
  numero         INT NOT NULL,
  enunciado      VARCHAR(250) NOT NULL,
  subescala      CHAR(1) NULL CHECK (subescala IN ('P','N')),   -- solo SPANE
  CONSTRAINT UQ_ITEM UNIQUE (id_instrumento, numero)
);
CREATE TABLE ENCUESTA_BIENESTAR (
  id_encuesta      INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante   INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  id_ola           INT NOT NULL REFERENCES OLA_MEDICION(id_ola),
  fecha_aplicacion DATE NOT NULL,
  CONSTRAINT UQ_ENCUESTA UNIQUE (cod_estudiante, id_ola)       -- una encuesta por ola
);
CREATE TABLE RESPUESTA (
  id_encuesta INT NOT NULL REFERENCES ENCUESTA_BIENESTAR(id_encuesta),
  id_item     INT NOT NULL REFERENCES ITEM(id_item),
  valor       INT NOT NULL CHECK (valor BETWEEN 1 AND 7),
  CONSTRAINT PK_RESPUESTA PRIMARY KEY (id_encuesta, id_item)
);
GO
CREATE TRIGGER trg_RESPUESTA_rango ON RESPUESTA AFTER INSERT, UPDATE AS
BEGIN
  IF EXISTS (SELECT 1 FROM inserted i
             JOIN ITEM it ON it.id_item = i.id_item
             JOIN INSTRUMENTO s ON s.id_instrumento = it.id_instrumento
             WHERE i.valor NOT BETWEEN s.escala_min AND s.escala_max)
  BEGIN
    RAISERROR('Valor fuera del rango del instrumento.', 16, 1);
    ROLLBACK TRANSACTION;
  END
END;
GO
-- Interacción social
CREATE TABLE TIPO_VINCULO (
  id_vinculo INT IDENTITY(1,1) PRIMARY KEY,
  nombre     VARCHAR(50) NOT NULL UNIQUE
);
CREATE TABLE MODALIDAD (
  id_modalidad INT IDENTITY(1,1) PRIMARY KEY,
  nombre       VARCHAR(50) NOT NULL UNIQUE
);
CREATE TABLE TIPO_INTERACCION (
  id_tipo_inter INT IDENTITY(1,1) PRIMARY KEY,
  id_vinculo    INT NOT NULL REFERENCES TIPO_VINCULO(id_vinculo),
  id_modalidad  INT NOT NULL REFERENCES MODALIDAD(id_modalidad),
  descripcion   VARCHAR(100) NOT NULL,
  CONSTRAINT UQ_TIPO_INTER UNIQUE (id_vinculo, id_modalidad)
);
CREATE TABLE REGISTRO_INTERACCION (
  id_registro    INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  id_tipo_inter  INT NOT NULL REFERENCES TIPO_INTERACCION(id_tipo_inter),
  fecha          DATE NOT NULL,
  duracion_horas DECIMAL(5,2) NOT NULL CHECK (duracion_horas > 0 AND duracion_horas <= 24),
  valoracion     TINYINT NOT NULL CHECK (valoracion BETWEEN 1 AND 5)
);
-- Actividad física y autocuidado
CREATE TABLE INTENSIDAD (
  id_intensidad INT IDENTITY(1,1) PRIMARY KEY,
  nombre        VARCHAR(30) NOT NULL UNIQUE        -- leve, moderada, vigorosa
);
CREATE TABLE TIPO_ACTIVIDAD (
  id_tipo_act INT IDENTITY(1,1) PRIMARY KEY,
  nombre      VARCHAR(50) NOT NULL UNIQUE          -- actividad física, autocuidado
);
CREATE TABLE ACTIVIDAD (
  id_actividad  INT IDENTITY(1,1) PRIMARY KEY,
  id_tipo_act   INT NOT NULL REFERENCES TIPO_ACTIVIDAD(id_tipo_act),
  id_intensidad INT NOT NULL REFERENCES INTENSIDAD(id_intensidad),
  nombre        VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE REGISTRO_ACTIVIDAD (
  id_registro    INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  id_actividad   INT NOT NULL REFERENCES ACTIVIDAD(id_actividad),
  fecha          DATE NOT NULL,
  duracion_min   INT NOT NULL CHECK (duracion_min > 0 AND duracion_min <= 600)
);
-- Cierre semanal: permite contar también las semanas sin interacciones ni actividad
CREATE TABLE REGISTRO_SEMANAL (
  id_registro_semanal INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante      INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  semana_inicio       DATE NOT NULL,                -- lunes de la semana
  fecha_cierre        DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
  CHECK (DATEDIFF(DAY, '19000101', semana_inicio) % 7 = 0),
  CONSTRAINT UQ_REG_SEMANAL UNIQUE (cod_estudiante, semana_inicio)
);
-- Reglas de suficiencia y de alerta (los valores no se escriben en el código)
CREATE TABLE REGLA_BIENESTAR (
  id_regla    INT IDENTITY(1,1) PRIMARY KEY,
  codigo      VARCHAR(20)  NOT NULL UNIQUE,
  tipo        VARCHAR(12)  NOT NULL CHECK (tipo IN ('SUFICIENCIA','ALERTA')),
  descripcion VARCHAR(200) NOT NULL,
  valor       DECIMAL(6,2) NOT NULL
);
-- Perfiles de acceso, consentimiento, seguimiento y recomendaciones
CREATE TABLE USUARIO (
  id_usuario     INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante INT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  correo         VARCHAR(120) NOT NULL UNIQUE,
  rol            VARCHAR(12)  NOT NULL CHECK (rol IN ('ESTUDIANTE','BIENESTAR','ADMIN')),
  activo         BIT NOT NULL DEFAULT 1,
  CHECK ((rol = 'ESTUDIANTE' AND cod_estudiante IS NOT NULL)
      OR (rol <> 'ESTUDIANTE' AND cod_estudiante IS NULL))
);
CREATE TABLE CONSENTIMIENTO (
  id_consentimiento  INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante     INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  version            VARCHAR(10) NOT NULL,
  acepta_seguimiento BIT NOT NULL,
  fecha_aceptacion   DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
CREATE TABLE SEGUIMIENTO (
  id_seguimiento INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  id_encuesta    INT NOT NULL REFERENCES ENCUESTA_BIENESTAR(id_encuesta),
  id_regla       INT NOT NULL REFERENCES REGLA_BIENESTAR(id_regla),
  estado         VARCHAR(12) NOT NULL DEFAULT 'ABIERTO'
                 CHECK (estado IN ('ABIERTO','EN_CONTACTO','DERIVADO','CERRADO')),
  fecha_apertura DATE NOT NULL DEFAULT CAST(SYSDATETIME() AS DATE),
  fecha_cierre   DATE NULL,
  id_responsable INT NULL REFERENCES USUARIO(id_usuario),
  observacion    VARCHAR(500) NULL,
  CONSTRAINT UQ_SEGUIMIENTO UNIQUE (id_encuesta, id_regla)
);
CREATE TABLE RECOMENDACION (
  id_recomendacion INT IDENTITY(1,1) PRIMARY KEY,
  cod_estudiante   INT NOT NULL REFERENCES ESTUDIANTE(cod_estudiante),
  id_seguimiento   INT NULL REFERENCES SEGUIMIENTO(id_seguimiento),
  fecha            DATE NOT NULL DEFAULT CAST(SYSDATETIME() AS DATE),
  categoria        VARCHAR(12) NOT NULL CHECK (categoria IN ('INTERACCION','ACTIVIDAD','AUTOCUIDADO','APOYO')),
  texto            VARCHAR(600) NOT NULL,
  origen           VARCHAR(6)  NOT NULL CHECK (origen IN ('REGLA','IA')),
  estado           VARCHAR(12) NOT NULL DEFAULT 'NUEVA' CHECK (estado IN ('NUEVA','VISTA','APLICADA','DESCARTADA'))
);
GO
CREATE INDEX IX_MATRICULA_est      ON MATRICULA(cod_estudiante);
CREATE INDEX IX_ENCUESTA_est_ola   ON ENCUESTA_BIENESTAR(cod_estudiante, id_ola);
CREATE INDEX IX_REG_INTER_est_fec  ON REGISTRO_INTERACCION(cod_estudiante, fecha);
CREATE INDEX IX_REG_ACT_est_fec    ON REGISTRO_ACTIVIDAD(cod_estudiante, fecha);
CREATE INDEX IX_SEGUIMIENTO_estado ON SEGUIMIENTO(estado, cod_estudiante);
GO
-- Catálogos base
INSERT INTO FACULTAD(nombre) VALUES ('Ingeniería'),('Ciencias Sociales');
INSERT INTO ESCUELA(id_facultad,nombre) VALUES
 (1,'Ing. de Sistemas'),(1,'Ing. Industrial'),(1,'Ing. Civil'),(2,'Psicología'),(2,'Educación');
INSERT INTO RANGO_INGRESO(descripcion) VALUES ('Bajo'),('Medio'),('Alto'),('No informa');
INSERT INTO TIPO_VINCULO(nombre) VALUES ('Familia'),('Pareja'),('Amistades'),('Compañeros de estudio');
INSERT INTO MODALIDAD(nombre) VALUES ('Presencial'),('Virtual');
INSERT INTO TIPO_INTERACCION(id_vinculo,id_modalidad,descripcion)
SELECT v.id_vinculo, m.id_modalidad, v.nombre + ' (' + LOWER(m.nombre) + ')'
FROM TIPO_VINCULO v CROSS JOIN MODALIDAD m;
INSERT INTO INTENSIDAD(nombre) VALUES ('Leve'),('Moderada'),('Vigorosa');
INSERT INTO TIPO_ACTIVIDAD(nombre) VALUES ('Actividad física'),('Autocuidado');
INSERT INTO ACTIVIDAD(id_tipo_act,id_intensidad,nombre) VALUES
 (1,1,'Caminata'),(1,3,'Deporte colectivo'),(1,3,'Gimnasio'),
 (2,1,'Yoga o estiramiento'),(2,1,'Meditación o respiración');
INSERT INTO PERIODO_ACADEMICO(codigo,fecha_inicio,fecha_fin) VALUES ('2026-II','2026-08-17','2026-12-18');
INSERT INTO OLA_MEDICION(id_periodo,numero,fecha_inicio,fecha_fin) VALUES
 (1,1,'2026-08-17','2026-08-30'),(1,2,'2026-10-05','2026-10-18'),(1,3,'2026-12-01','2026-12-14');
INSERT INTO INSTRUMENTO(codigo,nombre,escala_min,escala_max) VALUES
 ('SWLS','Escala de Satisfacción con la Vida',1,7),
 ('SPANE','Escala de Experiencia Positiva y Negativa',1,5),
 ('FLOR','Escala de Florecimiento',1,7);
INSERT INTO ITEM(id_instrumento,numero,enunciado,subescala) VALUES
 (1,1,'En la mayoría de los aspectos, mi vida es como yo quiero que sea.',NULL),
 (1,2,'Las condiciones de mi vida son excelentes.',NULL),
 (1,3,'Estoy satisfecho/a con mi vida.',NULL),
 (1,4,'Hasta ahora, he conseguido las cosas importantes que quiero en la vida.',NULL),
 (1,5,'Si pudiera vivir mi vida de nuevo, no cambiaría casi nada.',NULL),
 (2,1,'Positivo','P'),(2,2,'Negativo','N'),(2,3,'Bien','P'),(2,4,'Mal','N'),
 (2,5,'Agradable','P'),(2,6,'Desagradable','N'),(2,7,'Feliz','P'),(2,8,'Triste','N'),
 (2,9,'Con miedo','N'),(2,10,'Alegre','P'),(2,11,'Enojado/a','N'),(2,12,'Satisfecho/a','P'),
 (3,1,'Llevo una vida con propósito y significado.',NULL),
 (3,2,'Mis relaciones sociales son de apoyo y me hacen sentir bien.',NULL),
 (3,3,'Estoy comprometido/a e interesado/a en mis actividades diarias.',NULL),
 (3,4,'Contribuyo activamente a la felicidad y al bienestar de otras personas.',NULL),
 (3,5,'Soy competente y capaz en las actividades que son importantes para mí.',NULL),
 (3,6,'Soy una buena persona y vivo una buena vida.',NULL),
 (3,7,'Soy optimista sobre mi futuro.',NULL),
 (3,8,'Las demás personas me respetan.',NULL);
INSERT INTO REGLA_BIENESTAR(codigo,tipo,descripcion,valor) VALUES
 ('SUF_SWLS',      'SUFICIENCIA','Satisfacción suficiente si PuntajeSWLS es mayor o igual a este valor',20),
 ('SUF_AFECTO',    'SUFICIENCIA','Afecto suficiente si BalanceAfectivo es mayor o igual a este valor',0),
 ('SUF_FLOR',      'SUFICIENCIA','Florecimiento suficiente si PuntajeFlorecimiento es mayor o igual a este valor',35),
 ('MIN_DOMINIOS',  'SUFICIENCIA','Bienestar suficiente si se alcanzan al menos estos dominios de 3',2),
 ('ALR_SWLS_BAJO', 'ALERTA','Alerta si PuntajeSWLS es menor que este valor',20),
 ('ALR_DOMINIOS',  'ALERTA','Alerta si los dominios suficientes son menores o iguales a este valor',1),
 ('ALR_CAIDA',     'ALERTA','Alerta si el PuntajeSWLS cae este número de puntos o más respecto de la ola anterior',4);
GO
CREATE DATABASE Mart_Bienestar;
GO
USE Mart_Bienestar;
GO
CREATE TABLE DimTiempo (
  KeyTiempo        INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  Anual            INT NULL,
  Semestre         VARCHAR(50) NULL,        -- semestre calendario (S1 o S2)
  Trimestre        VARCHAR(50) NULL,
  Mes              VARCHAR(50) NULL,
  Semana           INT NULL,                -- semana ISO
  InicioSemana     DATE NULL,               -- lunes de la semana
  DiaSemana        VARCHAR(50) NULL,
  PeriodoAcademico VARCHAR(50) NULL,        -- p. ej. 2026-II (puede llegar hasta enero)
  OlaMedicion      VARCHAR(50) NULL,
  idfecha          DATE NULL
);
CREATE UNIQUE INDEX UX_DimTiempo_fecha ON DimTiempo(idfecha) WHERE idfecha IS NOT NULL;
CREATE TABLE DimEstudiante (
  KeyEstudiante  INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  RangoEdad      VARCHAR(50) NULL,
  Sexo           CHAR(1) NULL,
  CicloEstudios  INT NULL,
  RangoIngreso   VARCHAR(50) NULL,
  cod_estudiante INT NULL
);
CREATE UNIQUE INDEX UX_DimEstudiante_cod ON DimEstudiante(cod_estudiante);
CREATE TABLE DimProgramaAcademico (
  KeyPrograma INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  Escuela     VARCHAR(100) NULL,
  Facultad    VARCHAR(100) NULL,
  id_escuela  INT NULL
);
CREATE TABLE DimInteraccionSocial (
  KeyInteraccion  INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  TipoInteraccion VARCHAR(100) NULL,
  TipoVinculo     VARCHAR(50) NULL,
  Modalidad       VARCHAR(50) NULL,
  id_tipo_inter   INT NULL
);
CREATE TABLE DimActividad (
  KeyActividad  INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  Actividad     VARCHAR(100) NULL,
  TipoActividad VARCHAR(50) NULL,
  Intensidad    VARCHAR(50) NULL,
  id_actividad  INT NULL
);
CREATE TABLE DimNivelBienestar (
  KeyNivel            INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  CategoriaBienestar  VARCHAR(20) NULL,           -- Suficiente / No suficiente
  DominiosSuficientes TINYINT NULL                -- 0 a 3
);
CREATE TABLE DimSeguimiento (
  KeySeguimiento INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  Estado         VARCHAR(20) NULL,                -- Abierto, En contacto, Derivado, Cerrado
  MotivoAlerta   VARCHAR(200) NULL,
  id_regla       INT NULL
);
CREATE TABLE DimRecomendacion (
  KeyRecomendacion INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  Categoria        VARCHAR(20) NULL,              -- Interacción, Actividad, Autocuidado, Apoyo
  Origen           VARCHAR(10) NULL,              -- Regla o IA
  Estado           VARCHAR(20) NULL               -- Nueva, Vista, Aplicada, Descartada
);
CREATE TABLE Hecho_Bienestar (
  KeyEstudiante        INT NOT NULL REFERENCES DimEstudiante(KeyEstudiante),
  KeyTiempo            INT NOT NULL REFERENCES DimTiempo(KeyTiempo),
  KeyPrograma          INT NOT NULL REFERENCES DimProgramaAcademico(KeyPrograma),
  KeyNivel             INT NOT NULL REFERENCES DimNivelBienestar(KeyNivel),
  id_encuesta          INT NOT NULL UNIQUE,           -- dimensión degenerada
  PuntajeSWLS          INT NOT NULL,                  -- 5 a 35
  AfectoPositivo       INT NOT NULL,                  -- 6 a 30
  AfectoNegativo       INT NOT NULL,                  -- 6 a 30
  BalanceAfectivo      INT NOT NULL,                  -- -24 a +24
  PuntajeFlorecimiento INT NOT NULL,                  -- 8 a 56
  BienestarSuficiente  TINYINT NOT NULL,              -- 0 o 1
  AlertaBienestar      TINYINT NOT NULL,              -- 0 o 1
  VariacionPuntajeSWLS INT NULL,                      -- nula en la primera ola
  NroEncuestas         TINYINT NOT NULL DEFAULT 1
);
CREATE TABLE Hecho_Interaccion (
  KeyEstudiante         INT NOT NULL REFERENCES DimEstudiante(KeyEstudiante),
  KeyTiempo             INT NOT NULL REFERENCES DimTiempo(KeyTiempo),
  KeyPrograma           INT NOT NULL REFERENCES DimProgramaAcademico(KeyPrograma),
  KeyInteraccion        INT NOT NULL REFERENCES DimInteraccionSocial(KeyInteraccion),
  id_registro           INT NOT NULL UNIQUE,
  HorasSignificativas   DECIMAL(9,2) NOT NULL,
  ValoracionInteraccion TINYINT NOT NULL,             -- 1 a 5
  NroInteracciones      TINYINT NOT NULL DEFAULT 1
);
CREATE TABLE Hecho_Actividad (
  KeyEstudiante    INT NOT NULL REFERENCES DimEstudiante(KeyEstudiante),
  KeyTiempo        INT NOT NULL REFERENCES DimTiempo(KeyTiempo),
  KeyPrograma      INT NOT NULL REFERENCES DimProgramaAcademico(KeyPrograma),
  KeyActividad     INT NOT NULL REFERENCES DimActividad(KeyActividad),
  id_registro      INT NOT NULL UNIQUE,
  MinutosActividad INT NOT NULL
);
CREATE TABLE Hecho_HabitoSemanal (
  KeyEstudiante       INT NOT NULL REFERENCES DimEstudiante(KeyEstudiante),
  KeyTiempo           INT NOT NULL REFERENCES DimTiempo(KeyTiempo),    -- lunes de la semana
  KeyPrograma         INT NOT NULL REFERENCES DimProgramaAcademico(KeyPrograma),
  id_registro_semanal INT NOT NULL UNIQUE,
  HorasSemana         DECIMAL(9,2) NOT NULL,          -- horas de interacciones valoradas con 4 o 5
  DiasActividadFisica TINYINT NOT NULL,               -- 0 a 7
  NroRegistrosSemana  TINYINT NOT NULL DEFAULT 1
);
CREATE TABLE Hecho_Seguimiento (
  KeyEstudiante           INT NOT NULL REFERENCES DimEstudiante(KeyEstudiante),
  KeyTiempo               INT NOT NULL REFERENCES DimTiempo(KeyTiempo),      -- fecha de apertura
  KeyPrograma             INT NOT NULL REFERENCES DimProgramaAcademico(KeyPrograma),
  KeySeguimiento          INT NOT NULL REFERENCES DimSeguimiento(KeySeguimiento),
  id_seguimiento          INT NOT NULL UNIQUE,
  NroSeguimientos         TINYINT NOT NULL DEFAULT 1,
  NroSeguimientosCerrados TINYINT NOT NULL                                    -- 1 si el estado es Cerrado
);
CREATE TABLE Hecho_Recomendacion (
  KeyEstudiante               INT NOT NULL REFERENCES DimEstudiante(KeyEstudiante),
  KeyTiempo                   INT NOT NULL REFERENCES DimTiempo(KeyTiempo),
  KeyPrograma                 INT NOT NULL REFERENCES DimProgramaAcademico(KeyPrograma),
  KeyRecomendacion            INT NOT NULL REFERENCES DimRecomendacion(KeyRecomendacion),
  id_recomendacion            INT NOT NULL UNIQUE,
  NroRecomendaciones          TINYINT NOT NULL DEFAULT 1,
  NroRecomendacionesAplicadas TINYINT NOT NULL                                -- 1 si el estado es Aplicada
);
CREATE INDEX IX_HB ON Hecho_Bienestar(KeyEstudiante, KeyTiempo);
CREATE INDEX IX_HI ON Hecho_Interaccion(KeyEstudiante, KeyTiempo);
CREATE INDEX IX_HA ON Hecho_Actividad(KeyEstudiante, KeyTiempo);
CREATE INDEX IX_HH ON Hecho_HabitoSemanal(KeyEstudiante, KeyTiempo);
CREATE INDEX IX_HS ON Hecho_Seguimiento(KeyEstudiante, KeyTiempo);
CREATE INDEX IX_HR ON Hecho_Recomendacion(KeyEstudiante, KeyTiempo);
GO
CREATE TABLE CONFIG_KPI (
  kpi            VARCHAR(10) PRIMARY KEY,
  nombre         VARCHAR(100) NOT NULL,
  sentido        VARCHAR(5)   NOT NULL CHECK (sentido IN ('MAYOR','MENOR')),
  umbral_bueno   DECIMAL(6,2) NOT NULL,
  umbral_regular DECIMAL(6,2) NOT NULL
);
INSERT INTO CONFIG_KPI VALUES
 ('KPI-01','Nivel de satisfacción con la vida','MAYOR',26,20),
 ('KPI-02','Balance afectivo','MAYOR',6,0),
 ('KPI-03','Nivel de florecimiento','MAYOR',44,35),
 ('KPI-04','Índice de bienestar suficiente','MAYOR',0.70,0.50),
 ('KPI-05','Horas semanales de interacción significativa','MAYOR',10,5),
 ('KPI-06','Calidad relacional','MAYOR',4,3),
 ('KPI-07','Días semanales de actividad física','MAYOR',3,1),
 ('KPI-08','Índice de seguimiento','MENOR',0.10,0.20),
 ('KPI-09','Índice de cierre de seguimientos','MAYOR',0.60,0.30),
 ('KPI-10','Índice de aplicación de recomendaciones','MAYOR',0.50,0.25);
CREATE TABLE AUDITORIA_ETL (
  id_run     INT IDENTITY(1,1) PRIMARY KEY,
  paso       VARCHAR(60)  NOT NULL,
  inicio     DATETIME2    NOT NULL DEFAULT SYSDATETIME(),
  fin        DATETIME2    NULL,
  leidas     INT          NULL,
  insertadas INT          NULL,
  rechazadas INT          NULL,
  estado     VARCHAR(12)  NOT NULL DEFAULT 'EN CURSO',
  mensaje    VARCHAR(500) NULL
);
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
    WHEN MATCHED THEN UPDATE SET KeySeguimiento = o.KeySeguimiento, NroSeguimientosCerrados = o.NroSeguimientosCerrados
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
    WHEN MATCHED THEN UPDATE SET KeyRecomendacion = o.KeyRecomendacion, NroRecomendacionesAplicadas = o.NroRecomendacionesAplicadas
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
-- KPI-01 a KPI-04 y KPI-08: la suma de una medida dividida entre la suma de NroEncuestas
CREATE OR ALTER VIEW vw_KPI_Bienestar AS
SELECT t.PeriodoAcademico, t.OlaMedicion, p.Facultad, p.Escuela,
  KPI01 = CAST(SUM(h.PuntajeSWLS)          * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI02 = CAST(SUM(h.BalanceAfectivo)      * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI03 = CAST(SUM(h.PuntajeFlorecimiento) * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI04 = CAST(SUM(h.BienestarSuficiente)  * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  KPI08 = CAST(SUM(h.AlertaBienestar)      * 1.0 / NULLIF(SUM(h.NroEncuestas), 0) AS DECIMAL(9,2)),
  Encuestas = SUM(h.NroEncuestas)
FROM Hecho_Bienestar h
JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma
GROUP BY t.PeriodoAcademico, t.OlaMedicion, p.Facultad, p.Escuela;
GO
-- KPI-05 y KPI-07: sobre el hecho semanal (las semanas sin registros entran con valor 0)
CREATE OR ALTER VIEW vw_KPI_Habitos AS
SELECT t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela,
  KPI05 = CAST(SUM(h.HorasSemana)         * 1.0 / NULLIF(SUM(h.NroRegistrosSemana), 0) AS DECIMAL(9,2)),
  KPI07 = CAST(SUM(h.DiasActividadFisica) * 1.0 / NULLIF(SUM(h.NroRegistrosSemana), 0) AS DECIMAL(9,2)),
  Semanas = SUM(h.NroRegistrosSemana)
FROM Hecho_HabitoSemanal h
JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma
GROUP BY t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela;
GO
-- KPI-06: suma de valoraciones entre número de interacciones
CREATE OR ALTER VIEW vw_KPI_Interaccion AS
SELECT t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela, i.TipoVinculo, i.Modalidad,
  KPI06 = CAST(SUM(h.ValoracionInteraccion) * 1.0 / NULLIF(SUM(h.NroInteracciones), 0) AS DECIMAL(9,2)),
  Interacciones = SUM(h.NroInteracciones)
FROM Hecho_Interaccion h
JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma
JOIN DimInteraccionSocial i ON i.KeyInteraccion = h.KeyInteraccion
GROUP BY t.PeriodoAcademico, t.Mes, p.Facultad, p.Escuela, i.TipoVinculo, i.Modalidad;
GO
-- KPI-09 y KPI-10: sobre los hechos de seguimiento y de recomendación
CREATE OR ALTER VIEW vw_KPI_Acompanamiento AS
SELECT s.PeriodoAcademico, s.Facultad, s.Escuela,
  KPI09 = s.Cerrados * 1.0 / NULLIF(s.Seguimientos, 0),
  KPI10 = r.Aplicadas * 1.0 / NULLIF(r.Emitidas, 0)
FROM (SELECT t.PeriodoAcademico, p.Facultad, p.Escuela, SUM(h.NroSeguimientosCerrados) AS Cerrados, SUM(h.NroSeguimientos) AS Seguimientos
      FROM Hecho_Seguimiento h JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
      JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma GROUP BY t.PeriodoAcademico, p.Facultad, p.Escuela) s
LEFT JOIN (SELECT t.PeriodoAcademico, p.Facultad, p.Escuela, SUM(h.NroRecomendacionesAplicadas) AS Aplicadas, SUM(h.NroRecomendaciones) AS Emitidas
           FROM Hecho_Recomendacion h JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
           JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma GROUP BY t.PeriodoAcademico, p.Facultad, p.Escuela) r
  ON r.PeriodoAcademico = s.PeriodoAcademico AND r.Escuela = s.Escuela;
GO
-- Ejemplo de consulta con semáforo
SELECT Escuela, OlaMedicion, KPI01, dbo.fn_Semaforo('KPI-01', KPI01) AS Estado01,
       KPI08, dbo.fn_Semaforo('KPI-08', KPI08) AS Estado08
FROM vw_KPI_Bienestar
WHERE PeriodoAcademico = '2026-II' AND OlaMedicion = '3';
GO
USE BienestarOLTP;
GO
-- Abre un seguimiento por cada encuesta con alerta (solo si el estudiante lo aceptó)
CREATE OR ALTER PROCEDURE usp_GenerarSeguimiento AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO SEGUIMIENTO (cod_estudiante, id_encuesta, id_regla)
  SELECT m.cod_estudiante, m.id_encuesta,
         id_regla = (SELECT id_regla FROM REGLA_BIENESTAR WHERE codigo =
                     CASE WHEN m.PuntajeSWLS < u.AlrSWLS THEN 'ALR_SWLS_BAJO'
                          WHEN m.VariacionPuntajeSWLS <= -u.AlrCaida THEN 'ALR_CAIDA'
                          ELSE 'ALR_DOMINIOS' END)
  FROM Mart_Bienestar.dbo.v_hechoBienestar m
  CROSS JOIN Mart_Bienestar.dbo.v_umbrales u
  WHERE m.AlertaBienestar = 1
    AND EXISTS (SELECT 1 FROM CONSENTIMIENTO c WHERE c.cod_estudiante = m.cod_estudiante AND c.acepta_seguimiento = 1)
    AND NOT EXISTS (SELECT 1 FROM SEGUIMIENTO s WHERE s.id_encuesta = m.id_encuesta);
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
