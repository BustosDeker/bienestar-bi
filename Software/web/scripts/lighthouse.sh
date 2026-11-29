#!/bin/bash
# Auditoría Lighthouse. Requiere la API (8787) y la web compilada (npm run preview, 4173).
# Uso: bash scripts/lighthouse.sh   -> informes JSON en lighthouse/ y resumen por consola.
cd "$(dirname "$0")/.." && mkdir -p lighthouse
export CHROME_PATH="$(node -e "console.log(require('@playwright/test').chromium.executablePath())")"

cookie() {
  curl -s -i -X POST http://localhost:4173/api/auth/login -H 'content-type: application/json' -d "{\"correo\":\"$1\",\"rol\":\"$2\"}" \
    | grep -i '^set-cookie' | sed 's/^[^:]*: //; s/;.*//' | tr -d '\r'
}
audit() {   # nombre ruta cookie [preset]
  local headers=()
  [ -n "$3" ] && headers=(--extra-headers "{\"Cookie\":\"$3\"}")
  npx --yes lighthouse@12.2.1 "http://localhost:4173$2" "${headers[@]}" ${4:+--preset=$4} --quiet \
    --chrome-flags="--headless=new" --only-categories=performance,accessibility,best-practices,seo \
    --output=json --output-path="lighthouse/$1.json" >/dev/null 2>&1
  node -e "const r=require('./lighthouse/$1.json');console.log('$1', Object.values(r.categories).map(c=>c.id+'='+Math.round(c.score*100)).join(' '))" 2>/dev/null || echo "$1 sin resultado"
}
B=$(cookie bienestar@demo.edu BIENESTAR)
E=$(cookie estudiante1001@demo.edu ESTUDIANTE)
for preset in "" desktop; do
  s=${preset:-movil}
  audit "ingreso-$s" /login "" $preset
  audit "resumen-$s" / "$B" $preset
  audit "reportes-$s" "/reportes?r=1" "$B" $preset
  audit "mis-resultados-$s" /mi "$E" $preset
done
