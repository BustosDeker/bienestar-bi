# Despliegue en Vercel (plan gratuito Hobby) con la base en RDS

> **Estado:** los archivos de entrada están probados en local (la API responde y el login entrega la cookie); el despliegue en Vercel **todavía no se ejecutó**. Revisa los registros de la primera compilación y ajusta si Vercel cambió algo.

## Arquitectura
Dos proyectos de Vercel con el mismo repositorio de GitHub y la base de datos en **RDS**.

| Proyecto | Carpeta raíz (*Root Directory*) | Contenido |
|---|---|---|
| `bienestar-api` | `Software/api` | La API (Hono). `src/app.ts` exporta la aplicación por defecto (`export default app`), que es lo que Vercel detecta. |
| `bienestar-web` | `Software/web` | La web (Vite). `vercel.json` redirige `/api/*` a la API y deja las rutas de la SPA en `index.html`. |

La cookie de sesión es `SameSite=Strict`: el navegador solo habla con el dominio de la web y Vercel reenvía `/api/*` a la API, así no hay peticiones entre dominios.

## 1. Base de datos (RDS)
1. En el grupo de seguridad de la instancia, agrega una regla de entrada **MSSQL, puerto 1433, origen `0.0.0.0/0`**. Vercel no tiene IP fija en el plan gratuito. Es un riesgo: las contraseñas de la aplicación deben ser largas y aleatorias (las genera `infra/aws-init.sh`), y la regla se cierra y la instancia se elimina al terminar la presentación.
2. Las bases ya deben estar cargadas con `infra/aws-init.sh`.

## 2. Proyecto de la API
1. Vercel → **Add New → Project** → importa el repositorio → **Root Directory:** `Software/api` → nombre `bienestar-api`.
2. Antes de pulsar *Deploy*, en **Environment Variables** agrega (puedes pegar un bloque `.env` en el primer campo):

| Variable | Valor |
|---|---|
| `DB_HOST` | endpoint de RDS (`...us-east-2.rds.amazonaws.com`) |
| `DB_PORT` | `1433` |
| `DB_ENCRYPT` | `true` |
| `DB_TRUST_CERT` | `true` |
| `DB_API_USER`, `DB_API_PASSWORD` | los del bloque que imprimió `aws-init.sh` |
| `DB_ETL_USER`, `DB_ETL_PASSWORD` | ídem |
| `DB_LAB_USER`, `DB_LAB_PASSWORD` | ídem |
| `AUTH_SECRET` | el mismo del bloque (mínimo 16 caracteres) |
| `AUTH_DEMO` | `true` (sin esto no se puede ingresar: en producción está apagado por defecto) |
| `APP_TODAY` | `2026-12-07` (la fecha de la demostración, con la medición 3 abierta) |
| `CORS_ORIGINS` | la URL de la web, p. ej. `https://bienestar-web.vercel.app` |

   `NODE_ENV=production` lo pone Vercel solo. **No subas el `.env` al repositorio.**
3. **Deploy**. Cuando termine, abre `https://bienestar-api.vercel.app/api/health`: debe responder `{"ok":true}`.
4. Si el nombre `bienestar-api` estaba ocupado, Vercel te asigna otro dominio: anótalo para el paso siguiente.

## 3. Proyecto de la web
1. Si el dominio de la API no es `bienestar-api.vercel.app`, edita `Software/web/vercel.json` y cambia la URL de la primera regla; haz *commit* y *push*.
2. Vercel → **Add New → Project** → mismo repositorio → **Root Directory:** `Software/web` → nombre `bienestar-web`. El *preset* Vite se detecta solo (`npm run build`, salida `dist`). No requiere variables.
3. **Deploy**. Abre la URL, ingresa con `bienestar@demo.edu` y el perfil **Bienestar**.
4. Si el dominio de la web no es `bienestar-web.vercel.app`, actualiza `CORS_ORIGINS` en el proyecto de la API y vuelve a desplegar.

## 4. Verificación
- `/api/health` en el dominio de la API.
- Ingreso, Resumen con los 9 KPI, los 8 reportes, Drivers y Seguimientos en el dominio de la web.
- **Asistente de IA:** la clave se guarda en la base (tabla `CONFIG_IA`) y la de RDS está vacía; vuelve a elegir el proveedor y pegar la clave en Configuración.

## 5. Rendimiento
La API detecta que la base no es local y aplica `DB_QUERY_OPTIONS` y `DB_POOL_MAX` (ver [despliegue.md](despliegue.md)). Con eso las pantallas responden en 1–3 s. La primera petición tras un rato sin uso es más lenta (arranque en frío de la función).

## 6. Al terminar
Elimina la regla `0.0.0.0/0` del grupo de seguridad y elimina o detén la instancia RDS. En Vercel puedes borrar los dos proyectos.

## Si algo falla
- **`Invalid export found in module ".../src/app.js". The default export must be a function or server`:** Vercel eligió `src/app.ts` como entrada y no tenía exportación por defecto. Ya está corregido en `src/app.ts`; el tipo de `app` va anotado (`Hono<any>`) porque sin él TypeScript agota la memoria.
- **La compilación de la API no encuentra la aplicación:** en *Settings → General* revisa que el *Root Directory* sea `Software/api`.
- **`ERR_MODULE_NOT_FOUND` en los registros:** Vercel compila TypeScript con su propia configuración; se puede sustituir por `npm run build` y apuntar a `dist/index.js` (avísame y lo ajusto).
- **El ingreso funciona pero se cierra la sesión:** confirma que entras por el dominio de la **web** y no por el de la API.
- **Error de conexión a la base:** revisa la regla 1433 del grupo de seguridad y que `DB_HOST` no tenga espacios.
