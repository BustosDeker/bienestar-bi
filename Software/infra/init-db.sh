#!/bin/bash
# Ejecuta los scripts de Datos/ en orden. Idempotente: si BienestarOLTP ya tiene el modelo, no recrea.
set -e
SQL="/opt/mssql-tools18/bin/sqlcmd -C -S db -U sa -b -f 65001 -I"
if $SQL -h -1 -W -Q "SET NOCOUNT ON; SELECT CASE WHEN OBJECT_ID('BienestarOLTP.dbo.REGISTRO_SEMANAL') IS NOT NULL THEN 'SI' ELSE 'NO' END" | grep -q SI; then
  echo "Bases ya inicializadas; para reiniciar: docker compose down -v"; exit 0
fi
for f in 01_oltp seed/01_seed_oltp 02_mart 03_etl_dims 04_etl_facts 05_kpi 06_app seed/02_seed_acompanamiento 07_security; do
  echo ">> $f.sql"; $SQL -i /datos/$f.sql > /tmp/salida.txt || { tail -30 /tmp/salida.txt; exit 1; }
  grep -E '^(Msg|Seed)' /tmp/salida.txt || true
done
echo ">> ETL inicial"; $SQL -Q "EXEC Mart_Bienestar.dbo.usp_ETL_Completo"
echo "Listo."
