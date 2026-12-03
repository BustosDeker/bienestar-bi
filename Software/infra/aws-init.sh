#!/bin/bash
# Carga las bases en una instancia RDS for SQL Server (AWS). Se ejecuta desde tu equipo: la contraseña maestra no sale de él.
#
# Uso (Git Bash):
#   export RDS_HOST="bienestar-db.xxxxxxxx.us-east-1.rds.amazonaws.com"
#   export RDS_USER="admin"
#   read -s -p "Contraseña maestra: " RDS_PASSWORD; export RDS_PASSWORD; echo
#   bash aws-init.sh
#
# Opcional: DB_API_PASSWORD, DB_ETL_PASSWORD y DB_LAB_PASSWORD para fijar las contraseñas de los tres usuarios de la aplicación;
# si no se definen se generan al azar y se imprimen al final (cópialas al .env de la API).
set -euo pipefail
: "${RDS_HOST:?Falta RDS_HOST}" "${RDS_USER:?Falta RDS_USER}" "${RDS_PASSWORD:?Falta RDS_PASSWORD}"
cd "$(dirname "$0")/../../Datos"

gen() { python -c "import secrets,string; a=string.ascii_letters+string.digits; print(''.join(secrets.choice(a) for _ in range(20))+'#1aA')"; }
API_PW="${DB_API_PASSWORD:-$(gen)}"; ETL_PW="${DB_ETL_PASSWORD:-$(gen)}"; LAB_PW="${DB_LAB_PASSWORD:-$(gen)}"

export SQLCMDPASSWORD="$RDS_PASSWORD"
SQL=(sqlcmd -C -S "$RDS_HOST,1433" -U "$RDS_USER" -b -f 65001 -I)

echo ">> Conectando a $RDS_HOST"
"${SQL[@]}" -Q "SELECT @@VERSION" | head -3

TMP="$(mktemp -d ./.tmp.XXXXXX)"; trap 'rm -rf "$TMP"' EXIT
for f in 01_oltp seed/01_seed_oltp 02_mart 03_etl 04_kpi 05_app seed/02_seed_acompanamiento 06_security; do
  echo ">> $f.sql"
  # las contraseñas por defecto del repositorio se reemplazan antes de ejecutar 06_security
  sed -e "s/Api#Bienestar2026/$API_PW/g" -e "s/Etl#Bienestar2026/$ETL_PW/g" -e "s/Lab#Bienestar2026/$LAB_PW/g" "$f.sql" > "$TMP/x.sql"
  "${SQL[@]}" -i "$TMP/x.sql" > "$TMP/salida.txt" || { tail -30 "$TMP/salida.txt"; exit 1; }
  grep -E '^(Msg|Seed)' "$TMP/salida.txt" || true
done
# SQL Server 2019 (RDS) estima peor que el 2022 de desarrollo; el estimador clásico mejora varios planes. La lentitud por falta de memoria de la
# instancia pequeña se corrige en la API (DB_QUERY_OPTIONS y DB_POOL_MAX, ver docs/despliegue.md)
echo ">> Estimador de cardinalidad clásico en Mart_Bienestar"
"${SQL[@]}" -d Mart_Bienestar -Q "ALTER DATABASE SCOPED CONFIGURATION SET LEGACY_CARDINALITY_ESTIMATION = ON"
echo ">> ETL inicial"; "${SQL[@]}" -Q "EXEC Mart_Bienestar.dbo.usp_ETL_Completo"

cat <<EOF

Listo. Variables para Software/api/.env (no las subas al repositorio):
DB_HOST=$RDS_HOST
DB_PORT=1433
DB_ENCRYPT=true
DB_TRUST_CERT=true
APP_TODAY=2026-12-07
AUTH_DEMO=true
DB_API_USER=bienestar_api
DB_API_PASSWORD=$API_PW
DB_ETL_USER=bienestar_etl
DB_ETL_PASSWORD=$ETL_PW
DB_LAB_USER=bienestar_sqllab
DB_LAB_PASSWORD=$LAB_PW
AUTH_SECRET=$(gen)$(gen)
EOF
