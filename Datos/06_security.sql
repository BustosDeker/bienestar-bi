/* 06 - Usuarios de base de datos con mínimos privilegios (cambiar contraseñas fuera del desarrollo local)
   bienestar_api    : lee el mart y el OLTP; escribe solo en tablas de registro, consentimiento,
                      seguimiento y recomendación. Excepción documentada: puede editar los valores de
                      REGLA_BIENESTAR y los umbrales de CONFIG_KPI (pantalla de configuración).
   bienestar_etl    : solo ejecuta usp_ETL_* (el encadenamiento de propiedad cubre las escrituras del mart).
   bienestar_sqllab : Laboratorio SQL. Solo lectura de hechos, dimensiones y vistas de KPI del mart.
                      Sin acceso al OLTP ni a la columna cod_estudiante. */
USE master;
GO
IF SUSER_ID('bienestar_api') IS NULL CREATE LOGIN bienestar_api WITH PASSWORD = 'Api#Bienestar2026', CHECK_POLICY = OFF;
IF SUSER_ID('bienestar_etl') IS NULL CREATE LOGIN bienestar_etl WITH PASSWORD = 'Etl#Bienestar2026', CHECK_POLICY = OFF;
IF SUSER_ID('bienestar_sqllab') IS NULL CREATE LOGIN bienestar_sqllab WITH PASSWORD = 'Lab#Bienestar2026', CHECK_POLICY = OFF;
GO
USE BienestarOLTP;
GO
CREATE USER bienestar_api FOR LOGIN bienestar_api;
CREATE USER bienestar_etl FOR LOGIN bienestar_etl;
GRANT SELECT ON SCHEMA::dbo TO bienestar_api;
GRANT INSERT ON dbo.ENCUESTA_BIENESTAR   TO bienestar_api;
GRANT INSERT ON dbo.RESPUESTA            TO bienestar_api;
GRANT INSERT ON dbo.REGISTRO_INTERACCION TO bienestar_api;
GRANT INSERT ON dbo.REGISTRO_ACTIVIDAD   TO bienestar_api;
GRANT INSERT ON dbo.REGISTRO_SEMANAL     TO bienestar_api;
GRANT INSERT ON dbo.CONSENTIMIENTO       TO bienestar_api;
GRANT INSERT ON dbo.RECOMENDACION        TO bienestar_api;
GRANT UPDATE (estado) ON dbo.RECOMENDACION TO bienestar_api;
GRANT UPDATE (estado, fecha_cierre, id_responsable, observacion) ON dbo.SEGUIMIENTO TO bienestar_api;
GRANT UPDATE (valor) ON dbo.REGLA_BIENESTAR TO bienestar_api;
GRANT UPDATE ON dbo.CONFIG_IA TO bienestar_api;
GRANT EXECUTE ON dbo.usp_GenerarSeguimiento TO bienestar_api;
GRANT SELECT ON SCHEMA::dbo TO bienestar_etl;
GO
USE Mart_Bienestar;
GO
CREATE USER bienestar_api FOR LOGIN bienestar_api;
CREATE USER bienestar_etl FOR LOGIN bienestar_etl;
CREATE USER bienestar_sqllab FOR LOGIN bienestar_sqllab;
GRANT SELECT ON SCHEMA::dbo TO bienestar_api;
GRANT EXECUTE ON dbo.fn_Semaforo TO bienestar_api;
GRANT UPDATE (umbral_bueno, umbral_regular) ON dbo.CONFIG_KPI TO bienestar_api;
GRANT EXECUTE ON dbo.usp_ETL_Completo TO bienestar_etl;
GRANT SELECT ON SCHEMA::dbo TO bienestar_etl;
GRANT SELECT ON dbo.DimTiempo            TO bienestar_sqllab;
GRANT SELECT ON dbo.DimProgramaAcademico TO bienestar_sqllab;
GRANT SELECT ON dbo.DimInteraccionSocial TO bienestar_sqllab;
GRANT SELECT ON dbo.DimActividad         TO bienestar_sqllab;
GRANT SELECT ON dbo.DimTrayectoria        TO bienestar_sqllab;
GRANT SELECT ON dbo.DimDominio            TO bienestar_sqllab;
GRANT SELECT ON dbo.DimSeguimiento       TO bienestar_sqllab;
GRANT SELECT ON dbo.DimRecomendacion     TO bienestar_sqllab;
GRANT SELECT ON dbo.DimEstudiante (KeyEstudiante, RangoEdad, Sexo, CicloEstudios, RangoIngreso) TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_Bienestar      TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_Dominio        TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_Interaccion    TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_Actividad      TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_HabitoSemanal  TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_Seguimiento    TO bienestar_sqllab;
GRANT SELECT ON dbo.Hecho_Recomendacion  TO bienestar_sqllab;
GRANT SELECT ON dbo.vw_KPI_Bienestar      TO bienestar_sqllab;
GRANT SELECT ON dbo.vw_KPI_Habitos        TO bienestar_sqllab;
GRANT SELECT ON dbo.vw_Calendario         TO bienestar_sqllab;
GRANT SELECT ON dbo.CONFIG_KPI            TO bienestar_sqllab;
GRANT EXECUTE ON dbo.fn_Semaforo          TO bienestar_sqllab;
GO
