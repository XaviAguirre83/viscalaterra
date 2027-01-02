# Plataformes conegudes i com es llegeixen

Els camins de fitxer són a `backend/src/scripts/`.

El que ja és comú i només cal cridar:

- `agenda-recull.ts`: la recollida sencera (baixa, desa a la taula intermèdia, ajunta els repetits i
  classifica). La comarca només hi posa la llista de fonts, els pobles i els criteris.
- `agenda-comu.ts`: iCal de Plone, noms de poble (`pobleExacte`; amb la
  llista de pobles de la comarca, `lectorDePobles`), què no és un acte (`esActe`),
  `intenta`, el que es repeteix cada setmana (`limitaRepetits`: només els propers 90 dies).
- `agenda-connectors.ts`: `baixaTribe`, `baixaEventOn`, `baixaMec`, `eventsLd`, `baixaGeneralitat`, `baixaDiputacio` i
  `baixaDiputacioNova` (Tarragona) i `baixaDiputacioGirona`.
- `agenda-connectors-barcelona.ts`: `baixaAgendaPhp`, `baixaWebDiba` i `baixaDadesDiba` (província de
  Barcelona).
- `agenda-fitxes.ts`: per a la taula intermèdia, les fitxes que ha de llegir Claude (`perLlegir`) i les
  notícies dels ajuntaments (`baixaNoticies`), de Plone, de WordPress o d'un canal RSS.
- `agenda-agregadors.ts`: costadaurada.info, femturisme, surtdecasa, pirineja, Cicle Gaudí i Pànxing.
- `dates-catala.ts`: dates i hores escrites en text («Dies 29 de desembre i 4 de gener», «De 18.30 a
  20 h»), amb any o sense. `horariDinsText` troba l'horari enmig d'una descripció.
- `agenda-textos.ts`: el text de cada fitxa, per saber si ha canviat des que es va llegir.

## Plone (molts ajuntaments; a Lleida sovint `<nom>.ddl.net`)

- `/actualitat/agenda/@@event_listing_ical?mode=future`. Ja ho fa `baixaPlone()`: només cal afegir
  `{ codi, nom, base }`.
- Sense User-Agent de navegador respon 403 (`baixaPlone` ja l'envia). Un calendari privat respon 200
  amb la pàgina d'entrada (llança un error). `LOCATION` és opcional. Alguns donen actes vells com a
  «futurs»: filtra per `dataFi`.
- Plone 6 (Palafolls) no té iCal: `/++api++/@search?portal_type=Event&metadata_fields=start…`, amb
  `Accept: application/json` i les hores en UTC.
- D'un acte que es repeteix (`RRULE`), només en dona la propera data; `repetitFins` diu fins quan
  dura, i totes les dates són a la fitxa.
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
- Ho fa `baixaEventOn`, amb la imatge de cada fitxa. Compte: la del Jussà s'equivoca sovint d'hora i de
  lloc; el que val és el cartell o el text.

## EventPrime (WordPress; `em_front_event_object`)

- `ep_get_calendar_event` amb el nonce, per **anys naturals sencers** (un altre rang retalla).
- El llistat no porta lloc: cada fitxa té el camp `ltw_event_localitzacio` amb coordenades. Els actes
  recurrents només el porten a la primera fitxa; les altres l'hereten pel títol.
- **Ho fa `baixaEventPrime`** (`agenda-agregadors.ts`), amb la pàgina del calendari: una fitxa per llegir
  per títol, amb totes les dates. Hi ha webs que no porten `event_attributes`: va buit i respon igual.

## Modern Events Calendar (`/wp-json/wp/v2/mec-events`)

- El llistat no porta lloc ni la data de l'acte (`date` és la de publicació): JSON-LD de cada fitxa.
  No filtra per data, així que no tornis a demanar les fitxes ja desades.
- Alguns tallen la connexió si la User-Agent sembla un navegador.
- **Ho fa `baixaMec`**, amb la pàgina del calendari: demana 12 mesos (`mec_monthly_view_load_month`) i
  en treu tots els dies de cada acte. El llistat REST i la fitxa no els diuen, i s'hi perden les
  exposicions i els pessebres. Sense la cadena `atts` de la pàgina, el calendari torna buit. Per defecte només
  dona 12 actes per dia: cal demanar-li un límit més alt.
- El text net, a `/wp-json/wp/v2/mec-events/<id>`. Model: `recull-pallars-sobira.ts`.
- Si les targetes del calendari ja porten l'hora i el recinte, `baixaSessionsMec` dona una sessió per dia
  (`recull-llucanes.ts`). Demana els mesos d'un en un: tres alhora van donar un 400.
- Si la web no fa servir la vista per mesos (Museu Tèxtil) o no porta `atts` (Valldoreix), `baixaCalendariMec` ho demana
  sense configuració i llegeix la llista del costat (`events_side`), amb l'hora i el recinte.
- Abans de demanar fitxes, mira la pàgina d'agenda: hi ha webs que ja hi posen un JSON-LD per acte
  (la Selva del Camp). Compara'n l'hora amb la que es veu a la pàgina: a la Selva hi va una hora de més.
- Vista de mosaic (`mecTileView`): POST a `admin-ajax.php` amb `action=mec_tile_load_month`,
  `mec_year`, `mec_month` i la cadena `atts` de la pàgina, un mes per petició. El JSON-LD (nom i
  dates) i les targetes (hora i lloc) van en el mateix ordre (Cambrils Turisme).

## The Events Calendar (`/wp-json/tribe/events/v1/events`)

- `ends_after`, o `start_date` i `end_date`, amb paginació. El seu iCal només porta els 6 propers.
- Ja ho fa `baixaTribe`. Els `id` es repeteixen d'una web a l'altra: un `prefix` per web.
- Si el calendari porta classes setmanals a més d'un any vista, `abansDe` hi posa un límit i `vol` tria
  per títol i categoria (`recull-moianes.ts`). L'API pot no ser a l'arrel (`/agendacultural/wp-json/…`).
- `ends_after=<dia>` compta des de l'endemà: per tenir els d'avui cal la data d'ahir.
- Les repeticions tenen `id` provisionals (≥ 10.000.000) que canvien: s'identifiquen per l'enllaç.
- El poble és a la `city` del recinte, i les categories fan de subtema quan el títol no diu què és.

## My Calendar (`/wp-json/my-calendar/v1/events?from=&to=`)

- Actes agrupats per dia: desduplica per `occur_id`. Porta festius i calendaris de serveis.
- Model: l'Albiol, a `recull-baix-camp.ts`.

## Webs de la Diputació de Tarragona (Drupal; molts `<nom>.altanet.org`)

- Versió vella: `/agenda` amb `date[value][date]` i `date_filter_1[value][date]` (`dd/mm/aaaa`); sense
  el filtre només surten els actes del moment.
- Versió nova (`node--type-event`): un llistat per categoria, del més nou al més vell, amb les dates
  en UTC i el lloc només a la fitxa.

## Webs de la Diputació de Girona (WordPress; `ajuntaments_ddgi` a l'HTML)

- Ja ho fa `baixaDiputacioGirona`: la categoria «Agenda» (`/agenda/` o `/category/agenda/`), amb la
  data en un camp (`dd/mm/aaaa`, un o dos dies) o en text. L'hora i el lloc, si hi són, a l'extracte.
- Barreja avisos i serveis, i un rang d'un mes sencer és el cartell del mes: no és cap acte.
- La data del llistat no vol dir el mateix a tot arreu: a Ribes de Freser i Vilallonga de Ter és la de
  publicació, i a Setcases, els dies que l'avís és visible.
- **Millor el canal RSS** (`/feed/`) amb `noticiesRss`: una sola petició porta les deu últimes entrades,
  agenda i notícies juntes, amb la data de publicació i el text sencer. Model: `recull-ripolles.ts`.
- Són totes al mateix servidor, que talla les connexions després d'unes desenes de peticions
  seguides: demana-hi poc i a poc a poc, també quan facis proves.

## Webs de la Diputació de Barcelona (`/media/repository/` a l'HTML)

- Dues versions, i `baixaWebDiba` llegeix totes dues: la nova (`article-item`, `tplVcards`) i la vella
  (`agenda_item`, sense l'any al llistat). Les dates bones i la fi són a la fitxa; el lloc, de vegades
  només al llistat.
- El llistat va per pàgines: `?pag=` a la versió nova i `?page=` a la vella. `baixaWebDiba` segueix els números
  que porta la pàgina.
- El camí és `/actualitat/agenda`, però alguns en tenen un altre (Malgrat, `/comunicacio/agenda`; les Franqueses,
  `/actualitat/agenda/agenda-dactivitats`): mira l'enllaç de la portada.
- Un acte pot estar publicat dues vegades, amb dues adreces: només en queda una.
- Si és una web amb una pàgina per acte, posa-la a `unActePerFitxa` de la comarca: dues fitxes amb títols que no
  s'assemblen, al mateix lloc i gairebé a la mateixa hora, no s'ajunten.
- El servidor de staging no hi arriba (no hi ha connexió amb cap web que allotja la Diputació, ni amb
  les seves dades obertes): vegeu el document de pendents.

## Dades obertes de la Diputació de Barcelona (`do.diba.cat/api/dataset`)

- `actesturisme_ca` (sense hora; amb museus oberts tot l'any i activitats d'empreses: mira
  `organitza`) i `actesbiblioteques_ca` (amb hora; tot l'històric, i sencer arriba tallat: es demana per
  mesos). Ho fa `baixaDadesDiba`, per codi de municipi.
- A les biblioteques, un rang llarg és un club o un curs que es fa algun dia de la setmana.

## agenda.php (ISO-8859-1; `document.php?id=`, `fins_data2`)

- Gestor de nou ajuntaments del Maresme: `baixaAgendaPhp`. `?pag=N` només avança si es torna la galeta
  de sessió; sense, dona sempre la primera pàgina. No hi ha cap API.
- Es llegeix a un any vista: hi ha cicles anunciats fins al desembre.
- Un acte de diversos dies surt repetit cada dia; l'etiqueta «\*fins al» porta totes les dates i hores,
  sense any.

- Sant Celoni en té una plantilla pròpia, amb una taula i una fila per dia (`recull-valles-oriental.ts`).

## Dades obertes d'un ajuntament (Reus, CSV)

- Alguns rangs
  són dies solts: compara'ls amb la fitxa.
- El CSV porta files sense fitxa publicada (403): no s'agafen. En actes de diversos dies, la fi pot
  ser la de la primera sessió: els que el llistat web mostra en marxa agafen les dates de la fitxa
  (`baixaReus`, a `recull-baix-camp.ts`).

## Calendari d'Outlook incrustat (`outlook.office365.com/owa/calendar/…/calendar.html`)

- El mateix enllaç acabat en `calendar.ics` és un iCal públic: `baixaPlone` amb `ical`. No porta
  adreça per acte (posa-hi `#<data>-<títol>`) i les repeticions (`RRULE`) no es despleguen.
- Model: Campdevànol, a `recull-ripolles.ts`.

## Google Calendar públic

- `calendar.google.com/calendar/ical/<adreça>/public/basic.ics`: `baixaPlone` amb `ical` i `horesUtc`, perquè
  dona les hores en UTC. Bloqueja el servidor (429). Model: Prats, a `recull-llucanes.ts`.

## JEvents (Joomla; `month.calendar`, `icalrepeat.detail`)

- Una pàgina per mes (`…/month.calendar/2027/01/15/-`); el títol i l'hora són a l'etiqueta de cada
  acte, amb les entitats escapades dues vegades.
- Model: Sant Joan de les Abadesses, a `recull-ripolles.ts`. Amb la vista de llista
  (`list.events/-?start=10`), Teià, a `recull-maresme.ts`: l'hora és a la fitxa.

## LSVR (`/wp-json/wp/v2/lsvr_event`)

- No filtra per data, les hores van en UTC (`horaDesDeUtc`) i el lloc surt al text.
- Model: Sort, a `recull-pallars-sobira.ts` (les metadades poden venir com a llista d'un sol valor).

## Fitxes amb JSON-LD (`schema.org/Event`)

- RàdioSeu, pirineja.cat i agenda.segre.com (llistat al sitemap).
- A pirineja l'`endDate` no és la de fi, i l'hora de la capçalera sovint és la de publicació: només
  val si el resum la repeteix (`baixaPirineja`). De vegades el JSON no és vàlid.
- A RàdioSeu, l'`endDate` gairebé sempre és un farciment (una o dues hores justes després de l'inici),
  l'hora d'inici de vegades és una altra i els dies solts hi surten com un rang: mana el text de la
  fitxa. Una fi inventada, a més, la fa semblar la font més completa i tapa l'hora bona de l'ajuntament.
- A femturisme, un acte que es repeteix té un `Event` per data.
- **Eventis** (`data-open-espectacle`; Cultura Banyoles, Centre Cívic de Porqueres): un `Event` per sessió, i la
  llista les porta totes d'una tirada. Les exposicions en porten un per dia, sense hora: el rang bo és a la capçalera.
  Si el lloc no és un dels seus espais, només el diu el text («Lloc: …»). Una hora com les 20:57 és la de creació de la
  fitxa. Model: `recull-pla-estany.ts`.
- Model: `recull-alt-urgell.ts`.

## Programes en text

- surtdecasa.cat: el camp «Programa» d'una fitxa de festes porta cada acte, amb el dia, l'hora i el
  lloc. `baixaSurtdecasa` en treu un acte per línia, a més del de la fitxa.
- Pànxing: l'agenda del mes d'una comarca en una sola pàgina (`baixaPanxing`). Es renova amb cada
  número de la revista. Un apartat que porta actes diferents («TALLERS») pren el títol de cada acte.
- puigcerda.cat: el programa del mes, amb una capçalera per dia i un paràgraf per acte
  (`baixaPuigcerda`, a `recull-cerdanya.ts`).
- El dia de la setmana serveix per comprovar la data: si no quadra, la font s'equivoca i l'acte no
  s'agafa.
- «31 de desembre, 00.30 h» és la matinada del dia 1.

## Cartells (un programa en PDF o en imatge)

- Si és un PDF enllaçat des d'una fitxa de Surtdecasa, l'importador ja prova de llegir-lo sol
  (`backend/src/scripts/programa-pdf/`). El que segueix és per als que el registre dona «per
  transcriure», i per completar els que llegeix a mitges.
- Primer, mira si els actes ja hi són per una altra font: a la Seu, en faltaven dos de catorze.
- Busca l'original a la web de l'ajuntament. L'agregador (pirineja.cat) en sol tenir una còpia reduïda
  o només un tros. A WordPress, `/wp-json/wp/v2/media?mime_type=application/pdf&after=<data>`; a
  Plone, `/@@search?SearchableText=nadal&sort_on=Date`.
- Una imatge es llegeix a ull. Un PDF sol portar text (`pdftotext -layout`), però en columnes: mira
  també les pàgines (`pdftoppm`), perquè el que obre una columna pot ser del dia de la pàgina anterior.
  Una comarca de la taula intermèdia el llegeix a la recollida (`recull-agenda`).
- Un programa es tanca setmanes abans i porta errades (al de Reus, una cursa «2024» i una fira que
  acaba abans de començar): contrasta'l amb l'agenda i la nota de premsa de l'ajuntament. El que no es
  pot aclarir no hi entra.
- No tot el que hi surt és un acte: horaris de botigues i mercats, sorteigs, visites sense data. I els
  dels centres comercials són de negocis.
- Després d'importar, busca repetits dia per dia en aquell poble: els actes grossos (Reis, Cap d'Any)
  surten a totes les fonts, amb títols diferents. El poble dins del títol («La cavalcada dels Reis |
  Reus») impedeix reconèixer-los: treu-lo al connector.

## Dades obertes de la Generalitat (`rhpv-yr4f`)

- `comarca_i_municipi like '%/<comarca>/%'` (la Val d'Aran és `lleida/aran`). L'hora és text lliure a
  `horari`.
- Model: `baixaGeneralitat`, a `agenda-connectors.ts`.

## HTML sense API

- Drupal d'un Consell Comarcal (Alt Urgell, `recull-alt-urgell.ts`). Són els més fràgils: avisa al log
  si no troben cap acte.
- vallboi.cat (Drupal): la data és text lliure i sense any («28, 29 i 30 de desembre»); si no s'entén,
  la fitxa es queda fins a final de temporada (`recull-alta-ribagorca.ts`).
- Cicle Gaudí: `ciclegaudi.cat/sales/<sala>/` porta el dia i l'hora de les properes pel·lícules de cada
  poble. Ho fa `baixaCicleGaudi`, a
  `agenda-agregadors.ts`.
- Una web de turisme pot tenir millor agenda que la de l'ajuntament que la porta: la de la Vall Fosca
  dona l'hora i el lloc en text, i la REST (`/wp-json/wp/v2/esdeveniment`), tots els actes. La de la
  Torre de Cabdella només n'ensenya cinc i sense hora (`recull-pallars-jussa.ts`).
- Oh! Garrotxa: la llista de l'agenda arriba buida i l'omple una petició a `admin-ajax.php`; la resposta és JSON amb HTML
  a dins. El municipi és a l'adreça de l'enllaç, no al text (`recull-garrotxa.ts`).
- olot.cat: el paginador només ensenya les pàgines veïnes i l'última. Una pàgina pot sortir sense cap acte
  per un error seu: el canal RSS els porta tots, amb el dia, i l'hora i el lloc són a la fitxa.
- Koobin (venda d'entrades, `<sala>.koobin.cat`): la portada porta el títol, el lloc, el dia i l'hora de cada acte.
- Les notícies dels ajuntaments anuncien actes que no surten a cap agenda. A Plone,
  `/search_rss?sort_on=effective&sort_order=reverse&portal_type:list=News%20Item`; a WordPress,
  `/wp-json/wp/v2/posts?after=<data>`.

- Granollers (Drupal): una fitxa per data; l'hora i el lloc són al llistat (`recull-valles-oriental.ts`).
- Bigues i Riells: un calendari per mes, i la data d'un acte llarg és l'última. Una capçalera mal feta fa fallar `fetch`.
- Parcs Naturals de la Diputació (`parcs.diba.cat/ca/web/agenda`): tot és al llistat; el municipi és l’última línia del
  lloc. Ho fa `baixaParcs`.
- Un iCal de Plone pot no dir el lloc, o dir només la sala («Auditori»): `llocsDeLaFitxa` el treu de la fitxa.
- Plone nou (Volto; Matadepera): `/++api++/@search?portal_type=Event&fullobjects=1` porta el text sencer. Els dies que
  acaben en `+00:00` són en UTC, i els que no diuen la zona, locals.
- Barberà i Cerdanyola (Drupal) demanen 10 segons entre pàgines. Un 403 de Barberà és una fitxa tancada, i no un
  bloqueig.

## Trampes comunes

- Prova cada font també **des del servidor** (`ssh vlt-staging 'curl …'`), fitxes incloses: n'hi ha que
  responen al portàtil i bloquegen el servidor. Que `curl` hi arribi no vol dir que Node també (Ripoll). Les que bloquegen s'apunten al document de pendents. Mentre no s'arregli, el portàtil la pot baixar i enviar-la amb la recollida (`--baixa` i `--aporta`, a `recull-agenda.ts`; `recull.sh` ja ho fa amb cerdanya.org i ripoll.cat).
- Una llista pot estar limitada sense dir-ho (Ripollès Turisme només ensenya 16 actes i ignora
  `/page/2/`): els altres surten del mapa del web (`…-sitemap.xml`), amb la data de modificació.
- Un enllaç compartit per diverses dates fa que els repetits es confonguin (es reconeixen per
  l'enllaç): afegeix-hi la data (`#2026-12-30`).
- Hi ha ajuntaments que posen data, hora i lloc dins del títol (Vandellòs), i l'iCal els dona un
  final equivocat.
- Algun web petit té el certificat caducat o la cadena incompleta (Capafonts, Riudoms, Colldejou):
  el navegador ho dissimula i Node el rebutja. Es queda a la llista i falla sol; la verificació TLS
  no es desactiva. Si només hi falta l'intermedi, i és públic, es pot afegir a `certificats.ts` (Cerdanyola).

## Municipi: de la dada més fiable a la menys

1. Coordenades: `ST_Contains` contra `municipis.geom`.
2. Nom del poble al camp de lloc: diccionari amb els pobles del pas 1.
3. Organitzador «Ajuntament de X».
4. Títol.

Treu del diccionari els noms que també són paraules o cognoms corrents («Bar», «Mur», «Cava») i, si
el text apunta a dos municipis, deixa'l buit. Model: `lectorDePobles`, amb els pobles de
`pobles-ribagorca.ts`. (L'Alt Urgell,
a `pobles-urgell.ts`, es queda amb l'últim que surt, perquè allà els títols acaben amb el lloc.)

## Hores i ritme

- Hores amb `horaDe` i `netejaHores` (`hores.ts`).
- Baixa amb `fetchAmbReintents`, posa `espera()` entre fitxes i respecta el `Crawl-delay` del
  `robots.txt` (surtdecasa.cat en demana 10 s).
