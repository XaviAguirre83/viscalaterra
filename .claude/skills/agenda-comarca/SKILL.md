---
name: agenda-comarca
description: >-
  Cobrir l'Agenda d'una comarca de principi a fi en cinc passos: pobles de cada municipi, document
  «Fonts d’agenda», integradors (importadors) d'actes, cerca dels actes amb totes les fonts i omplir
  l'agenda. Fes-la servir sempre que es tracti d'afegir, documentar o revisar l'agenda d'una comarca
  o d'un municipi («ahora la Cerdanya», «seguimos con el Bages», «busca fuentes de agenda de
  Tremp», «haz el integrador», «no salen eventos del Alt Urgell»), encara que no s'esmenti cap skill.
  Per a la recollida setmanal de la Val d'Aran, el Pallars Jussà, l'Alta Ribagorça, el Pallars
  Sobirà, l'Alt Urgell, la Cerdanya, el Ripollès, el Baix Camp, el Maresme, el Berguedà, el Solsonès, la
  Garrotxa, el Moianès, el Lluçanès, el Vallès Oriental, Osona, el Bages, el Vallès Occidental i el Pla de l'Estany, recull-agenda.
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
- L'usuari sol treballar amb una sessió per comarca alhora. `recull-agenda.ts` i el document són compartits: rellegeix-los just abans d'editar, toca només la teva part i no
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

**Les webs a qui haurem d'escriure**: al document «Agenda: pendents d'arreglar» (l'enllaç és a la memòria
`project-agenda-pendents`), una fila per cada font que no podem llegir bé: bloqueja el servidor, té el
certificat caducat, no respon o dona errors. Digues què passa, què hi falta i què cal demanar-los, i si
la baixa el portàtil. Si és una plataforma compartida (la Diputació), amplia la fila que ja hi ha. No
redactis ni enviïs cap correu: es farà de cop, quan totes les comarques estiguin cobertes.

**Abans del pas 3**, dona-li l'enllaç del document, digues què penses integrar (primer el més segur)
i què descartes, i espera el vistiplau.

## 3. Integradors

Un `backend/src/scripts/recull-<comarca>.ts` per comarca, afegit a `COMARQUES` de `recull-agenda.ts`:
la llista de fonts, els pobles (`pobles-<comarca>.ts`), els negocis coneguts i les paraules que no
identifiquen cap acte. `agenda-recull.ts` fa la resta: ho desa tot a la taula intermèdia, ajunta els
repetits i classifica el que les regles saben. Model: el Maresme, i per plataformes,
`references/connectors.md`. Si necessites una funció que és dins una altra comarca, mou-la a un fitxer
comú en lloc de copiar-la. Si toques un fitxer comú, comprova que les altres comarques donen els
mateixos actes i les mateixes unions.

- **Què hi entra i com s'etiqueta**: són els criteris de l'usuari, a `references/criteris.md`.
  Llegeix-los abans de filtrar o classificar res.
- **No inventis**: sense municipi segur, `null`; sense hora fiable, `null`. Una dada falsa fa més mal
  que un buit.
- El que no diu el dia, l'hora o el lloc en un camp propi és una **fitxa per llegir** (`perLlegir`): la
  llegeix Claude, amb el cartell. També les notícies dels ajuntaments (`baixaNoticies`).
- Una fitxa torna a sortir si li canvia el text: `agenda-textos.ts` ha de saber quin tros de la pàgina
  és el contingut. Fes dues recollides seguides: la segona no n'ha de tornar a demanar cap. A Turisme
  Maresme, els pobles del costat sortien cada vegada en un altre ordre.
- Un **subtema nou** el decideix l'usuari. Va a `categories.ts` i als quatre idiomes del frontend, i a
  `cataleg-agenda.ts`; ho comprova `npx tsx src/scripts/comprova-cataleg-subtemes.ts`, des de
  `backend/` i fora del contenidor (a dins no hi ha `frontend/`).
- **Idempotent**: `font_id` estable amb el prefix del mecanisme; `font` és `agenda-<comarca>-<font>`.
- Un acte repetit és **una fila per data**.
- Una font que falla no atura les altres.
- **Prova cada font també des del servidor**: les webs que el bloquegen les baixa el portàtil
  (`recull.sh`, a la skill `recull-agenda`). No ens saltem cap bloqueig.

També: capçalera del fitxer amb els mecanismes i les trampes.

## 4. Buscar els actes amb totes les fonts

En local, amb les ordres de `recull-agenda` contra la BD del portàtil:

```bash
docker compose exec -T backend npx tsc --noEmit
npx prettier --check backend/src/scripts
docker compose exec -T backend npm run -s recull-agenda -- <comarca>                        # recull
docker compose exec -T backend npm run -s recull-agenda -- <comarca> --resol < fitxer.json  # lectures i decisions
docker compose exec -T backend npm run -s recull-agenda -- <comarca> --publica
docker compose exec -T db sh -c 'psql -U "$DB_APP_USER" -d "$POSTGRES_DB" -v comarca=NN -v slug=<comarca>' \
  < .claude/skills/agenda-comarca/scripts/comprova.sql
```

Llegeix els cartells i decideix què és cada acte com diu la skill `recull-agenda` (passos 2 i 3).

- **Totes les fonts**: cada font del document o és a la recollida o està descartada amb motiu, i el
  resum diu quants actes dona cadascuna.
- **Fins on arriba cada font**: si els actes s'aturen a final de mes o d'any, probablement és la
  finestra per defecte del calendari i en falten. Demana el rang explícitament.
- Al resum, revisa «Repetits que no diuen el mateix». A la taula, mira també les unions de títols
  diferents (és de debò el mateix acte?) i els possibles repetits que han quedat separats.
- Una data que ja és lluny pot ser un error de la font: el Cap d'Any d'Argentona sortia amb un any de
  més.
- Obre 5–10 actes a la web d'origen i compara data, hora, lloc i municipi.
- Ensenya la llista a l'usuari i publica en local amb el seu sí.
- Cerca com un usuari: On? = la comarca, sense Què? i amb un. Cap resultat és un error.

```bash
curl -s -X POST http://localhost:3000/api/esdeveniments/cerca -H 'Content-Type: application/json' \
  -d '{"municipis":["251734","252458","250432"]}'
```

## 5. Omplir l'agenda

Primer informa: actes per font, municipis sense cap, conflictes entre fonts, dubtes i webs apuntades per
escriure'ls. Les que fallin a la primera recollida a staging s'hi apunten també. Commit, PR i
desplegament, només amb el permís de l'usuari.

1. Branca `feat/agenda-<comarca>`, amb la comarca afegida a la skill `recull-agenda`. PR, CI en verd,
   fusió.
2. Actions → «Desplega a staging».
3. La primera recollida a staging, amb `recull.sh` (skill `recull-agenda`): `recull`, `resol` amb els
   mateixos fitxers de decisions i, amb el sí de l'usuari, `publica`.
4. Comprova la cerca a staging i compara-ho amb local. A partir d'aquí s'actualitza cada setmana amb la
   skill `recull-agenda`.
