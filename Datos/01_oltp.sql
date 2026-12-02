/* 01 - Base transaccional BienestarOLTP (25 tablas, trigger, índices y catálogos)
   Origen: Datos_Scripts_Base.sql (sección del informe). Ejecutar en orden 01 -> 06 con sqlcmd -I -f 65001. */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- necesario para el índice filtrado de DimTiempo
GO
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
  tipo        VARCHAR(14)  NOT NULL CHECK (tipo IN ('SUFICIENCIA','ALERTA','CAMBIO','RECOMENDACION')),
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
 ('ALR_CAIDA',     'ALERTA','Alerta si el PuntajeSWLS cae este número de puntos o más respecto de la ola anterior',4),
 ('CAMBIO_RELEVANTE','CAMBIO','Mejora o deterioro si el PuntajeSWLS cambia este número de puntos o más respecto de la ola anterior',4),
 ('REC_HORAS',     'RECOMENDACION','Se sugiere interacción si las horas semanales significativas son menores que este valor',5),
 ('REC_VALORACION','RECOMENDACION','Se sugiere interacción si la valoración promedio de las interacciones es menor que este valor',3),
 ('REC_DIAS',      'RECOMENDACION','Se sugiere actividad si los días semanales de actividad física son menores que este valor',1);
GO
