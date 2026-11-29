/* 02 - Data mart Mart_Bienestar (8 dimensiones, 6 hechos, CONFIG_KPI, AUDITORIA_ETL)
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 07 con sqlcmd -I -f 65001. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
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
