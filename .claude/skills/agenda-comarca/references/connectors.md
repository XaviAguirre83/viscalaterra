# Plataformes conegudes i com es llegeixen

Els camins de fitxer són a `backend/src/scripts/`. Els importadors de la Val d'Aran i de l'Alta
Ribagorça són anteriors a `agenda-comu.ts`: serveixen per veure el mecanisme, no per copiar-los
sencers.

El que ja és comú i només cal cridar:

- `agenda-comu.ts`: iCal de Plone, noms de poble (`pobleExacte`), què no és un acte (`esActe`),
  `intenta` i els repetits amb poques fonts (`desaContrastat`).
- `agenda-connectors.ts`: `baixaTribe`, `eventsLd`, `baixaGeneralitat`, `baixaDiputacio` i
  `baixaDiputacioNova`.
- `agenda-agregadors.ts`: costadaurada.info, femturisme i surtdecasa (amb `datesEnCatala`).
- `agenda-aparella.ts`: repetits quan hi ha moltes fonts. Cada comarca hi posa els seus topònims a
  les paraules genèriques: sense això ajunta actes que no tenen res a veure.

## Plone (molts ajuntaments; a Lleida sovint `<nom>.ddl.net`)

- `/actualitat/agenda/@@event_listing_ical?mode=future`. Ja ho fa `baixaPlone()`: només cal afegir
  `{ codi, nom, base }`.
- Sense User-Agent de navegador respon 403 (`baixaPlone` ja l'envia). Un calendari privat respon 200
  amb la pàgina d'entrada (llança un error). `LOCATION` és opcional. Alguns donen actes vells com a
  «futurs»: filtra per `dataFi`.
- Els calendaris públics buits es poden incloure: no costa res i poden reviure.

## EventON (WordPress; `evcal_calendar_` a l'HTML)

- POST a `wp-admin/admin-ajax.php` amb `action=eventon_init_load`, `global` (`evo_global_data`), el
  `nonce` (`"n"`) si la pàgina en porta, i la configuració `data-sc`, amb les entitats desescapades.
- `data-sc` s'envia **camp per camp** (`cals[<id>][sc][<clau>]`), amb `focus_start_date_range` i
  `focus_end_date_range`. Com a text sencer torna la finestra per defecte de la pàgina i falten actes.
- Les repeticions comparteixen `event_id` i canvien `ri` (una fila per data: `evo-<id>-<ri>`).
- Les dates bones són les del marcatge de cada targeta (`startDate`): `event_start_unix` va en UTC a
  les repeticions. Una fi a les 23:50 vol dir sense fi.
- El text, a `/wp-json/wp/v2/ajde_events?include=<ids>`.
- Model: `importa-agenda-pallars-jussa.ts`.

## EventPrime (WordPress; `em_front_event_object`)

- `ep_get_calendar_event` amb el nonce, per **anys naturals sencers** (un altre rang retalla).
- El llistat no porta lloc: cada fitxa té el camp `ltw_event_localitzacio` amb coordenades. Els actes
  recurrents només el porten a la primera fitxa; les altres l'hereten pel títol.
- Model: `importa-agenda-alta-ribagorca.ts`.

## Modern Events Calendar (`/wp-json/wp/v2/mec-events`)

- El llistat no porta lloc ni la data de l'acte (`date` és la de publicació): JSON-LD de cada fitxa.
  No filtra per data, així que no tornis a demanar les fitxes ja desades.
- Alguns tallen la connexió si la User-Agent sembla un navegador.
- Model: la comarcal d'`importa-agenda-pallars-sobira.ts`.
- Abans de demanar fitxes, mira la pàgina d'agenda: hi ha webs que ja hi posen un JSON-LD per acte
  (la Selva del Camp).
- Vista de mosaic (`mecTileView`): POST a `admin-ajax.php` amb `action=mec_tile_load_month`,
  `mec_year`, `mec_month` i la cadena `atts` de la pàgina, un mes per petició. El JSON-LD (nom i
  dates) i les targetes (hora i lloc) van en el mateix ordre (Cambrils Turisme).

## The Events Calendar (`/wp-json/tribe/events/v1/events`)

- `ends_after`, o `start_date` i `end_date`, amb paginació. El seu iCal només porta els 6 propers.
- Ja ho fa `baixaTribe`. Els `id` es repeteixen d'una web a l'altra: un `prefix` per web.

## My Calendar (`/wp-json/my-calendar/v1/events?from=&to=`)

- Actes agrupats per dia: desduplica per `occur_id`. Porta festius i calendaris de serveis.
- Model: l'Albiol, a `importa-agenda-baix-camp.ts`.

## Webs de la Diputació de Tarragona (Drupal; molts `<nom>.altanet.org`)

- Versió vella: `/agenda` amb `date[value][date]` i `date_filter_1[value][date]` (`dd/mm/aaaa`); sense
  el filtre només surten els actes del moment.
- Versió nova (`node--type-event`): un llistat per categoria, del més nou al més vell, amb les dates
  en UTC i el lloc només a la fitxa.

## Dades obertes d'un ajuntament (Reus, CSV)

- Porta categoria, que serveix de subtema quan el títol no diu què és (`subtemesFont`). Alguns rangs
  són dies solts: compara'ls amb la fitxa.
- El CSV porta files sense fitxa publicada (403): no s'agafen. En actes de diversos dies, la fi pot
  ser la de la primera sessió: els que el llistat web mostra en marxa agafen les dates de la fitxa
  (`baixaReus`, a `importa-agenda-baix-camp.ts`).

## LSVR (`/wp-json/wp/v2/lsvr_event`)

- No filtra per data, les hores van en UTC (`horaDesDeUtc`) i el lloc surt al text.
- Model: Sort, a `importa-agenda-pallars-sobira.ts`.

## Fitxes amb JSON-LD (`schema.org/Event`)

- RàdioSeu, pirineja.cat i agenda.segre.com (llistat al sitemap).
- A pirineja l'`endDate` no és la de fi; a RàdioSeu «23:55» vol dir fins al final del dia; de vegades
  el JSON no és vàlid.
- Model: `importa-agenda-alt-urgell.ts`.

## Dades obertes de la Generalitat (`rhpv-yr4f`)

- `comarca_i_municipi like '%/<comarca>/%'` (la Val d'Aran és `lleida/aran`). L'hora és text lliure a
  `horari`.
- Model: `baixaGeneralitat`, a `agenda-connectors.ts`.

## HTML sense API

- Drupal d'un Consell Comarcal (Alt Urgell), entrades programades de WordPress (la Torre de
  Cabdella). Són els més fràgils: avisa al log si no troben cap acte.

## Trampes comunes

- Un enllaç compartit per diverses dates fa que els repetits es confonguin (es reconeixen per
  l'enllaç): afegeix-hi la data (`#2026-12-30`).
- Hi ha ajuntaments que posen data, hora i lloc dins del títol (Vandellòs), i l'iCal els dona un
  final equivocat.
- Algun web petit té el certificat caducat o la cadena incompleta (Capafonts, Riudoms, Colldejou):
  el navegador ho dissimula i Node el rebutja. Es queda a la llista i falla sol; la verificació TLS
  no es desactiva.

## Municipi: de la dada més fiable a la menys

1. Coordenades: `ST_Contains` contra `municipis.geom`.
2. Nom del poble al camp de lloc: diccionari amb els pobles del pas 1.
3. Organitzador «Ajuntament de X».
4. Títol.

Treu del diccionari els noms que també són paraules o cognoms corrents («Bar», «Mur», «Cava») i, si
el text apunta a dos municipis, deixa'l buit. Model: `municipiDe` del Pallars Jussà. (L'Alt Urgell es
queda amb l'últim que surt, perquè allà els títols acaben amb el lloc.)

## Hores i ritme

- Hores amb `horaDe` i `netejaHores` (`hores.ts`).
- Baixa amb `fetchAmbReintents`, posa `espera()` entre fitxes i respecta el `Crawl-delay` del
  `robots.txt` (surtdecasa.cat en demana 10 s).
