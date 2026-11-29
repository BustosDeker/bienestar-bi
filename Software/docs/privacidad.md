# Privacidad, seguridad y límites

Los datos de bienestar son **sensibles**.

## Medidas aplicadas
- Código seudonimizado; la base no guarda nombres.
- Consentimiento informado (Anexo F) antes de participar; el seguimiento solo se abre y se muestra si el consentimiento **más reciente** lo autoriza.
- El código del estudiante sale de la sesión firmada (cookie `httpOnly`, `SameSite=Strict`), nunca de un parámetro.
- Permisos por rol en cada endpoint; usuarios de base de datos con mínimos privilegios.
- Consultas parametrizadas, validación con `zod`, cabeceras de seguridad, límite de solicitudes y registros del servidor sin cuerpos ni datos personales.
- k-anonimato (k = 5) en KPI, reportes, explorador, drivers y recomendaciones agregadas.
- La IA recibe solo puntajes, semáforo y variación: ni código, ni correo, ni nombre.

## Riesgos y límites (antes de usar datos reales)
- **El ingreso de demostración no autentica.** Cualquiera que conozca un correo entra con él. Antes de producción hay que usar autenticación real (por ejemplo, Amazon Cognito o el inicio de sesión institucional) y mantener `AUTH_DEMO=false`.
- Un código seudonimizado **no es anónimo**: quien tenga la tabla de correspondencia puede identificar a la persona.
- El k-anonimato no impide deducir un grupo pequeño restando totales (no hay supresión complementaria).
- El **Laboratorio SQL** no aplica k-anonimato: no ve códigos ni el OLTP, pero con filtros finos puede aislar grupos pequeños por sus claves sustitutas. Debe limitarse a personal autorizado.
- La observación de un seguimiento es texto libre: no registrar datos clínicos.
- El límite de solicitudes vive en memoria (no se comparte entre instancias).
- Cifrado en reposo y en tránsito, copias de seguridad y retención dependen del despliegue, que no se ha hecho.
- La herramienta no diagnostica ni predice; las asociaciones son descriptivas.
