---
name: agenda-comarca
description: >-
  Cobrir l'Agenda d'una comarca de principi a fi en cinc passos: pobles de cada municipi, document
  «Fonts d’agenda», integradors (importadors) d'actes, cerca dels actes amb totes les fonts i omplir
  l'agenda. Fes-la servir sempre que es tracti d'afegir, documentar o revisar l'agenda d'una comarca
  o d'un municipi («ahora la Cerdanya», «seguimos con el Berguedà», «busca fuentes de agenda de
  Tremp», «haz el integrador», «no salen eventos del Alt Urgell»), encara que no s'esmenti cap skill.
---

# Agenda d'una comarca

Cada comarca es cobreix amb els mateixos cinc passos, en ordre:

1. Els pobles de cada municipi.
2. Les fonts, apuntades al document «Fonts d’agenda».
3. Els integradors (importadors), a partir d'aquestes fonts.
4. Buscar els actes de la comarca amb **totes** les fonts.
5. Omplir l'agenda amb el que s'ha trobat.

`<comarca>` és el nom en minúscules, sense accents ni article (`alt-urgell`, `pallars-jussa`,
`vall-aran`); `NN`, el codi de comarca de la BD.

## Abans de començar

- Llegeix el document «Fonts d’agenda» i la memòria d'agendes: els criteris, les fonts de Catalunya i
  de província i les trampes conegudes ja hi són. L'enllaç del document no és al repositori (que és
  públic): és a la memòria `feedback-doc-fonts-agenda`; si no la tens, demana'l.
- L'usuari sol treballar amb una sessió per comarca alhora. `programats.ts`, `backend/package.json`
  i el document són compartits: rellegeix-los just abans d'editar, toca només la teva part i no
  comitegis la dels altres.

## 1. Pobles de cada municipi

Font: el nomenclàtor oficial (Dades Obertes, `tssr-jqsj`), entitats singulars, despoblats inclosos.
`codi_ine` és el nostre `municipis.codi`.

```bash
curl -sG 'https://analisi.transparenciacatalunya.cat/resource/tssr-jqsj.json' \
  --data-urlencode "\$where=codi_comarca='NN' and entitat_singular!='00' and nucli_poblacio='00'" \
  --data-urlencode '$select=codi_ine,nom_normalitzat' \
  --data-urlencode '$order=codi_ine,nom_normalitzat' --data-urlencode '$limit=2000'
```

Els noms porten l'article al final («Pont de Suert, el»): gira'ls. Si la xifra sembla exagerada, són
les entitats oficials; les llistes d'un cercador o d'un altre assistent barregen barris i partides.

## 2. Fonts i document

Busca de més amunt a més avall:

1. Catalunya: Agenda Cultural de la Generalitat, i festes locals (diuen quan buscar la festa major).
2. Província: premsa i agregadors. Si el document encara no té la província explorada, és feina
   d'aquesta comarca, un sol cop.
3. Comarca: turisme, Consell Comarcal, ràdios i premsa, agregadors.
4. Cada municipi, tots: web de l'ajuntament i de turisme, gestor i calendari.

Comprova cada font en viu, perquè les notes anteriors han fallat més d'una vegada. Un 200 no vol dir
que funcioni (un calendari privat respon 200 amb la pàgina d'entrada), «cap acte» no vol dir
abandonada (mira la data de l'últim) i un domini vell pot portar a publicitat (`isona.cat`). La
premsa val com a font; si dubtes d'un mitjà, ho decideix l'usuari. Com es llegeix cada plataforma:
`references/connectors.md`.

Al document, en català i amb l'estructura de les altres comarques (model: Val d’Aran):

```
## <Comarca> - Fonts de nivell comarcal
### Font estrella
### Altres fonts comarcals
## <Comarca> - Fonts de nivell municipal
nota sobre l'iCal de Plone
### Quins pobles componen cada municipi   (totals + taula «Municipis | Pobles», nombre entre parèntesis)
### <Municipi>                             (un per municipi, les fonts en llista)
```

Les comarques van per ordre alfabètic dins la província (paraula a paraula: Alt Urgell abans que Alta
Ribagorça) i els municipis sense comptar l'article.

**Només el que serveix per buscar actes**: la font, com es llegeix, què cobreix, les trampes i, en
una línia, el que no val la pena reintentar. Sense dates de revisió, recomptes, història, pendents ni
enllaços a la memòria: és el que l'usuari ha demanat més vegades. L'usuari edita el document mentre
hi escrius, així que rellegeix abans d'escriure i conserva els seus canvis.

**Abans del pas 3**, dona-li l'enllaç del document, digues què penses integrar (primer el més segur)
i què descartes, i espera el vistiplau.

## 3. Integradors

Un `backend/src/scripts/importa-agenda-<comarca>.ts` per comarca. Parteix de l'importador de la
Cerdanya: llista les fonts, i `agenda-importa.ts` fa la resta. Si necessites una funció que és dins un
altre importador, mou-la a un fitxer comú en lloc de copiar-la. Si toques un fitxer comú, comprova que
les altres comarques donen els mateixos actes: un assaig amb el codi de main i un amb el nou, dins
d'una transacció que es desfà.

- **No inventis**: sense municipi segur, `null`; sense hora fiable, `null`; sense subtema clar, cap.
  Una dada falsa fa més mal que un buit.
- **Tot passa per `classificaAgenda`**. El que no sap classificar arriba a l'usuari per Telegram:
  decidir-ho és cosa seva.
- **Abans de preguntar, busca-ho**: llegeix la fitxa i el cartell, i cerca a Internet el nom de l'acte
  i de qui el fa. Gairebé sempre en surt què és («Amics de Montgarri Audi 4 Cup» és una cursa
  d'esquí). A l'usuari només li arriba el que segueix sense ser clar, i dient-li què n'has trobat.
- **Criteris de l'usuari**: Reis d'Orient i patges reials, cartes incloses, van a `animacio-infantil`
  (la missa, el concert o la fira de Reis, al que són); el que és per a tota la família, també a
  `nens` («Nens i família»).
- Un **subtema nou** el decideix l'usuari. Va a `categories.ts` i als quatre idiomes del frontend, i a
  `cataleg-agenda.ts`; ho comprova `npx tsx src/scripts/comprova-cataleg-subtemes.ts`, des de
  `backend/` i fora del contenidor (a dins no hi ha `frontend/`).
- **Canviar una etiqueta de lloc** demana també una migració (com la 009): les importacions n'afegeixen
  als actes que ja hi són, però no en treuen cap.
- **Repetits** amb `desaContrastat` / `desaContrastatEntre`: mana la informació més completa, sigui
  del nivell que sigui, i no es barregen camps.
- **Idempotent**: `font_id` estable amb el prefix del mecanisme; `font` és `agenda-<comarca>`
  (municipals), `…-comarcal`, `…-generalitat` o la de cada agregador. Els actes passats no s'esborren.
- Un acte repetit és **una fila per data**; les dates noves hereten la classificació i no tornen a
  avisar.
- Una font que falla no atura les altres, i les baixades van fora de la transacció.
- Una data mal publicada es corregeix a `CORRECCIONS`, dins l'importador: si només es toca la BD, la
  importació setmanal la trepitja.
- No tot és un acte: tràmits, serveis, «Dia internacional de…» sense lloc i informació permanent
  (això va a Llocs).
- **Només actes públics o d'entitats**: hi entren els de l'ajuntament, centres cívics, biblioteques,
  associacions, germandats, clubs i penyes (el quinto d'una penya barcelonista), i els mercats. Els
  d'un negoci o empresa privada (un espectacle del Cirque du Soleil, una obra en un teatre comercial,
  el karaoke d'un bar, els tastos d'un celler, la cartellera d'una cadena de cinemes com Cinesa o
  Balañá, les visites d'un monument que explota una societat) queden fora, encara que els anunciï turisme o l'ajuntament. Mira la sala
  i l'organitzador; si no és clar, pregunta-ho. La cartellera d'un cinema petit de poble sí que hi va.
- **Fora els imprecisos**: si la font mateixa diu que el lloc està per confirmar, l'acte no hi va
  fins que ho digui, encara que sigui públic.
- **Un filtre nou no treu el que ja s'havia desat**: passa els actes que descarta per
  `retiraDescartats` (`agenda-comu.ts`); si no, segueixen a l'Agenda.
- **Un acte solt d'un negoci** el treu l'usuari amb el botó «Negoci privat» de l'avís de Telegram. El
  filtre a l'importador cal per als que ja surten classificats, perquè no n'arriba cap avís.
- **El dia de mercat de cada poble interessa**: els mercats setmanals hi entren.

També: capçalera del fitxer amb els mecanismes i les trampes, script a `backend/package.json` i tasca
a `programats.ts` (dilluns, el següent forat de 10 minuts).

## 4. Buscar els actes amb totes les fonts

La importació escriu a la BD local i, si hi ha Telegram configurat, hi envia un resum.

```bash
docker compose exec backend npx tsc --noEmit
npx prettier --check backend/src/scripts
docker compose exec backend npm run importa-agenda-<comarca>     # dues vegades
docker compose exec -T db sh -c 'psql -U "$DB_APP_USER" -d "$POSTGRES_DB" -v comarca=NN -v slug=<comarca>' \
  < .claude/skills/agenda-comarca/scripts/comprova.sql
```

- **Totes les fonts**: cada font del document o és a l'importador o està descartada amb motiu, i el
  log diu quants actes dona cadascuna.
- **Fins on arriba cada font**: si els actes s'aturen a final de mes o d'any, probablement és la
  finestra per defecte del calendari i en falten. Demana el rang explícitament.
- La segona execució no ha de crear cap fila.
- Al log, revisa `⇄` (és de debò el mateix acte?) i `⚠` (dades que no coincideixen); a la consulta,
  els possibles repetits.
- Mira si hi ha actes municipals que la comarcal no té, i al revés.
- Obre 5–10 actes a la web d'origen i compara data, hora, lloc i municipi.
- Cerca com un usuari: On? = la comarca, sense Què? i amb un. Cap resultat és un error encara que
  l'importador digui ✓.

```bash
curl -s -X POST http://localhost:3000/api/esdeveniments/cerca -H 'Content-Type: application/json' \
  -d '{"municipis":["251734","252458","250432"]}'
```

## 5. Omplir l'agenda

Primer informa: actes per font, municipis sense cap, actes sense classificar, conflictes entre fonts i
dubtes. Commit, PR i desplegament, només amb el permís de l'usuari.

1. Branca `feat/agenda-<comarca>`, PR, CI en verd, fusió.
2. Actions → «Desplega a staging».
3. Una comarca **sense cap acte** s'importa sola un minut després d'arrencar el servidor
   (`programats.ts`; el `nom` de la tasca ha de ser el començament de `font`). Si ja en té, el botó no
   executa l'importador: s'espera a dilluns o l'usuari el llança des del portàtil (demana la contrasenya
   de sudo):
   ```bash
   ssh -t vlt-staging 'cd ~/viscalaterra && sudo docker compose -f docker-compose.prod.yml exec -T backend node dist/scripts/importa-agenda-<comarca>.js'
   ```
   Avisa'l abans: la primera importació pot enviar fins a 20 missatges de Telegram amb botons.
4. Comprova la cerca a staging. A partir d'aquí l'actualitza la tasca setmanal.

## En acabar

Apunta a la memòria només el que no és obvi (decisions de l'usuari, incidències). Una plataforma o
una trampa nova s'afegeix a `references/connectors.md`, perquè la comarca següent ja la trobi.
