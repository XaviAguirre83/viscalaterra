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

# Webs que bloquegen el servidor: les baixa aquest ordinador, i les hi envia. Surt de Casa no el bloqueja,
# però triga massa per a una petició (10 segons per fitxa), com Barberà i Cerdanyola.
case "$comarca $ordre" in
  'cerdanya recull') fonts=(turisme) ;;
  'ripolles recull') fonts=(ripoll) ;;
  'baix-camp recull') fonts=(reus cambrils cambrils-noticies hospitalet fira-reus femturisme surtdecasa) ;;
  'maresme recull')
    fonts=(arenys-munt cabrils calella calella-pdf dosrius malgrat masnou montgat orrius sant-iscle
      sant-cebria vilassar-dalt tordera pineda premia-dalt noticies-diba noticies-premia-dalt
      biblioteques diputacio surtdecasa)
    ;;
  'bergueda recull')
    fonts=(avia baga berga borreda capolat casserres castell-areny castellar-nhug castellar-riu cercs
      espunyola figols gisclareny guardiola montclar montmajor nou olvan pobla-lillet quar sagas saldes
      sant-jaume sant-julia merles vallcebre vilada noticies-diba biblioteques diputacio femturisme
      surtdecasa)
    ;;
  'solsones recull') fonts=(solsona noticies-solsona femturisme surtdecasa) ;;
  'garrotxa recull') fonts=(femturisme surtdecasa) ;;
  'moianes recull')
    fonts=(calders castellcir castelltercol collsuspina estany granera monistrol olo sant-quirze
      noticies-portatil biblioteques diputacio femturisme surtdecasa)
    ;;
  'llucanes recull')
    fonts=(prats alpens lluca orista perafita sant-marti sobremunt noticies-portatil diputacio
      femturisme surtdecasa)
    ;;
  'valles-oriental recull')
    fonts=(aiguafreda ametlla caldes canovelles canoves cardedeu figaro fogars franqueses garriga llagosta
      llica-amunt llica-vall llinars martorelles montmelo montornes montseny parets roca santa-eulalia
      sant-antoni sant-esteve sant-feliu sant-fost sant-pere sm-martorelles sm-palautordera vallgorguina
      vallromanes vilalba vilanova mollet programes noticies-portatil parcs biblioteques diputacio
      femturisme surtdecasa)
    ;;
  'osona recull')
    fonts=(balenya brull calldetenes folgueroles gurb malla masies-roda masies-voltrega muntanyola
      montesquiu oris roda sant-agusti sant-bartomeu sant-boi sant-hipolit sant-julia sant-quirze
      sant-sadurni sant-vicenc santa-cecilia santa-eugenia santa-eulalia santa-maria seva sora
      tavernoles tavertet rupit vilanova vic noticies biblioteques diputacio femturisme surtdecasa)
    ;;
  'bages recull')
    fonts=(aguilar artes avinyo callus castellbell castellfollit castellgali castellnou gaia guardiola
      marganell monistrol mura navarcles pont rajadell sant-feliu sant-mateu santpedor suria talamanca
      sant-fruitos sant-joan fonollosa noticies noticies-plone biblioteques diputacio femturisme
      surtdecasa)
    ;;
  'valles-occidental recull')
    fonts=(castellbisbal gallifa montcada palau-solita polinya rellinars santa-perpetua savall sentmenat
      ullastrell vacarisses sabadell sant-quirze viladecavalls barbera cerdanyola noticies-portatil parcs
      visita-terrassa biblioteques diputacio femturisme surtdecasa)
    ;;
  'pla-estany recull') fonts=(fontcoberta serinya surtdecasa) ;;
  *) fonts=() ;;
esac
if [ ${#fonts[@]} -gt 0 ]; then
  baixada=$(mktemp)
  trap 'rm -f "$baixada"' EXIT
  arrel=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
  if docker compose --project-directory "$arrel" exec -T backend \
    npm run -s recull-agenda -- "$comarca" --baixa "${fonts[@]}" < /dev/null > "$baixada"; then
    cos=(--json "@$baixada")
  else
    echo "⚠ No s’ha pogut baixar «${fonts[*]}» des d’aquí: la recollida segueix sense." >&2
  fi
fi

curl -sS --fail-with-body --max-time 600 -H "@$CLAU" "${cos[@]}" "$PORTA/$comarca/$ordre"
