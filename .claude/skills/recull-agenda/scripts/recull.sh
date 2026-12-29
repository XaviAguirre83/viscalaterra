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

curl -sS --fail-with-body --max-time 600 -H "@$CLAU" "${cos[@]}" "$PORTA/$comarca/$ordre"
