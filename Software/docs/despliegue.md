# Guía de despliegue en AWS (nivel gratuito)

> **Estado:** el despliegue en AWS **no forma parte de este encargo y no se ejecutó ni se probó aquí**. Esta guía deja la aplicación lista para apuntar a RDS cambiando solo variables de entorno, y resume los pasos. Verifica precios y límites del nivel gratuito vigentes en la consola de AWS antes de crear recursos.

## Restricciones de costo
Un solo RDS. Nada de NAT Gateway, Multi-AZ, Aurora, QuickSight, OpenSearch, Elastic IP sin uso ni EC2 de más.

## 1. Base de datos (RDS for SQL Server Express)
1. Crea una instancia RDS SQL Server **Express**, clase `db.t3.micro`, sin Multi-AZ, con almacenamiento mínimo y acceso público restringido a tu IP (o dentro de una VPC con la Lambda).
2. Con `sqlcmd -I -f 65001`, ejecuta en el orden de `Software/infra/init-db.sh`: `01_oltp`, `02_mart`, `03_etl`, `04_kpi`, `05_app`, `06_security` (cambia antes las contraseñas) y `EXEC Mart_Bienestar.dbo.usp_ETL_Completo`. La semilla (`seed/`) solo para demostraciones.
3. En RDS no existe el login `sa`: usa el usuario maestro. Si el motor rechaza `CREATE DATABASE` con rutas por defecto, deja las rutas del servicio.

## 2. API
- Variables: `DB_HOST` (endpoint de RDS), `DB_PORT=1433`, `DB_ENCRYPT=true`, `DB_TRUST_CERT=false` (instala el certificado de RDS) o `true` en pruebas, `DB_API_*`, `DB_ETL_*`, `DB_LAB_*`, `AUTH_SECRET`, `CORS_ORIGINS` (URL de CloudFront). Deja `APP_TODAY` vacío.
- **El ingreso de demostración queda desactivado en producción** (`AUTH_DEMO=false`). Antes de usar datos reales hay que implementar autenticación (ver [privacidad.md](privacidad.md)); no actives `AUTH_DEMO` en una URL pública con datos reales.
- Guarda las credenciales en **SSM Parameter Store** (nivel estándar) o en variables cifradas de la función; nunca en el repositorio.
- **Lambda con Function URL**: empaqueta `api/` (`npm run build` genera `dist/`; el *handler* es `dist/src/lambda.handler`, adaptador `hono/aws-lambda`). Runtime Node.js 20. Requiere que la función alcance RDS (VPC con subredes públicas o RDS accesible; evita NAT Gateway).
- **Alternativa sin Lambda:** web y API en Vercel (plan gratuito) con la base en RDS; ver [despliegue_vercel.md](despliegue_vercel.md).
- Alternativa más simple para una sustentación: ejecutar la API en tu equipo con `npm start` y la BD en RDS.

### Rendimiento sobre RDS Express (db.t3.micro)
Medido contra una instancia real: SQL Server 2019 Express con 725 MB de memoria máxima. Con el plan por defecto varias consultas esperaban 25 s o más un permiso de memoria (`RESOURCE_SEMAPHORE`) aunque usaban solo unos cientos de milisegundos de CPU, y los reportes 1, 3, 4 y 7, Drivers y Seguimientos agotaban el tiempo. Lo corrige la API, sin cambiar resultados:
- `DB_QUERY_OPTIONS`: cláusula `OPTION` que se añade a cada SELECT. Por defecto, si `DB_HOST` no es local, `MAX_GRANT_PERCENT = 5, MERGE JOIN, LOOP JOIN`; en local, vacía (en Docker con SQL Server 2022 no hace falta y empeora Drivers). Hay que evitar `HASH JOIN` y `LOOP JOIN` solo: el primero provoca la espera y el segundo hace que el reporte 3 tarde minutos.
- `DB_POOL_MAX`: consultas simultáneas por pool (8 en local, 4 en RDS).
- Los bloques por estudiante de Drivers se guardan en tablas temporales dentro del mismo lote.
Con eso, todas las pantallas responden en 1–3 s (los KPI, unos 3 s). `aws-init.sh` además activa el estimador de cardinalidad clásico en `Mart_Bienestar`.

## 3. Web
`cd web && npm run build` y sube `dist/` a un bucket **S3** privado con **CloudFront** delante (acceso mediante OAC). Reglas de CloudFront:
- Comportamiento `/api/*` hacia la Function URL de la Lambda (sin caché), o define `VITE_API_PROXY` solo en desarrollo.
- Error 403/404 → `/index.html` con código 200 (rutas de la SPA).

## 4. IA con Bedrock (opcional)
Activa el acceso a un modelo económico en la región elegida, da a la función el permiso `bedrock:InvokeModel` sobre ese modelo y elige *Amazon Bedrock* en Configuración > Asistente de IA (región e ID del modelo). Solo se envía el estado de los indicadores del estudiante, sin identificadores. El proveedor Bedrock **no se ha probado contra AWS**. Si Bedrock falla o excede el tiempo, la app usa `rules`.

## 5. Verificación
`GET /api/health`, `GET /api/kpis` y comparar un KPI con su botón «Ver consulta SQL». Ejecuta `npm test` en `api/` apuntando a la BD de prueba (las pruebas de integración usan `sa`; en RDS créate un usuario equivalente para pruebas o sáltalas).
