#!/bin/bash
# Llança una ordre de la recollida de l'Agenda a staging (backend/src/routes/recull.ts).
#
#   recull.sh <comarca> estat|recull|publica|pregunta
#   recull.sh <comarca> resol <decisions.json>
#
# La clau és en un fitxer del portàtil que només pot llegir l'usuari: curl l'agafa d'allà i no surt
# mai per pantalla. Si l'ordre falla, l'script també.
set -euo pipefail

CLAU="$HOME/.config/viscalaterra/agenda.txt"
PORTA='https://staging.viscalaterra.cat/api/recull'

comarca=${1:?falta la comarca}
ordre=${2:?falta l’ordre}
cos=(-X POST)
[ "$ordre" != resol ] || cos=(--json "@${3:?falta el fitxer de decisions}")

# cerdanya.org bloqueja el servidor: la baixa aquest ordinador, i la hi envia.
if [ "$comarca $ordre" = 'cerdanya recull' ]; then
  baixada=$(mktemp)
  trap 'rm -f "$baixada"' EXIT
  arrel=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
  if docker compose --project-directory "$arrel" exec -T backend \
    npm run -s recull-agenda -- cerdanya --baixa turisme < /dev/null > "$baixada"; then
    cos=(--json "@$baixada")
  else
    echo '⚠ No s’ha pogut baixar cerdanya.org des d’aquí: la recollida segueix sense.' >&2
  fi
fi

curl -sS --fail-with-body --max-time 600 -H "@$CLAU" "${cos[@]}" "$PORTA/$comarca/$ordre"
