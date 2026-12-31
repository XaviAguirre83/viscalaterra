# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es este proyecto

Plataforma de descubrimiento de Catalunya. El mapa es el filtro principal: el usuario selecciona territorio y luego busca contenido dentro de esa selección geográfica.

Spec de producto detallada: `viscalaterra_plan.md`

### Concepto de las tres pestañas

- **On?** — selector geográfico (Província → Comarca → Municipi)
- **Què?** — en Llocs, categorías de espacio público y equipamientos colectivos (datos abiertos; nunca negocios privados); en Agenda, tipos de evento. Cada sección tiene su catálogo y su selección
- **Quan?** — temporalidad: cuatro modalidades excluyentes (Permanent / Dates concretes / Dies de la setmana / Cada mes). La unidad mínima es el **día** (nunca se seleccionan horas).

## Stack técnico

| Capa          | Tecnología                                                             |
| ------------- | ---------------------------------------------------------------------- |
| Frontend      | Vue 3 + Vite + TypeScript                                              |
| Backend       | Node.js + Express + TypeScript                                         |
| Base de datos | PostgreSQL + PostGIS                                                   |
| Mapa          | Leaflet.js                                                             |
| Tiempo real   | Socket.io (_previsto_, Trivial multijugador online — no instalado aún) |
| Auth          | JWT + bcrypt                                                           |
| i18n          | Vue I18n (vue-i18n)                                                    |
| Contenedores  | Docker + Docker Compose                                                |
| Testing       | Vitest (unit) + Playwright (E2E)                                       |
| Linting       | ESLint (oxlint + eslint-plugin-vue) + Prettier                         |
| Pre-commit    | Husky + lint-staged                                                    |
| CI/CD         | GitHub Actions                                                         |

## Comandos de desarrollo

### Entorno completo (recomendado)

```bash
docker compose up          # arranca DB (PostGIS), backend y frontend
docker compose down        # para los contenedores
```

Requiere `.env` en la raíz (copiar desde `.env.example` y rellenar).

### Frontend (puerto 5173)

```bash
cd frontend
npm run dev                # servidor de desarrollo Vite
npm run build              # compilación de producción
npm run type-check         # verificación de tipos TypeScript
npm run lint               # oxlint + eslint (verificación, no modifica — usado por el CI)
npm run lint:fix           # oxlint + eslint con autofix (uso local)
npm run test:unit          # Vitest (tests unitarios)
npm run test:unit -- --reporter=verbose   # un solo fichero: vitest run src/foo.spec.ts
npm run test:e2e           # Playwright
```

### Backend (puerto 3000)

```bash
cd backend
npm run dev                # tsx watch con hot-reload
npm run build              # compilación a dist/
npm start                  # ejecuta dist/index.js
```

### Raíz del monorepo

```bash
npm run format             # Prettier sobre todo el repo
npm run format:check       # verifica formato sin modificar
```

### Base de datos

La instancia PostGIS corre en Docker (`viscalaterra_db`, puerto 5432). Los scripts de `infra/db/init/` se ejecutan solo cuando nace el volumen: `01-extensions.sql` activa PostGIS y postgis_topology, y `06-rol-aplicacio.sh` crea el rol de la web sin superusuario. Dos rols: administrador (`DB_USER`, para crear la BD y el mantenimiento) y web (`DB_APP_USER`, con el que se conecta el backend; solo lee y escribe datos). `init/` es la línea base: **todo cambio de estructura posterior va en una migración** (`infra/db/migracions/NNN-*.sql`, nunca editando `init/`), que se aplica con `docker compose exec db sh /migracions/migra.sh` (como administrador, una sola vez y en orden); una BD nueva las aplica todas al nacer (`init/07-migracions.sh`). Detalle en `infra/db/README.md`.

### Datos geográficos

`backend/data/geojson/` contiene los GeoJSON del ICC (Institut Cartogràfic de Catalunya), organizados por nivel territorial y en 6 resoluciones (5000 → 1000000). **Esta carpeta no está en git** — hay que obtenerla por separado. Los datos son la versión `divisions-administratives-v2r1` (2024-01-18) e incluyen: comunitat, provincies, comarques, vegueries, municipis y una carpeta `data/` con propiedades de cada municipi (CODIMUNI, NOMMUNI, CODICOMAR, NOMCOMAR, CODIVEGUE, CODIPROV, AREAM5000, etc.).

## Arquitectura

### Estructura del monorepo

```
/
├── frontend/          # Vue 3 SPA
├── backend/           # Express REST API
├── infra/db/init/     # SQL que corre al inicializar el contenedor
├── infra/desplegament/ # botón de despliegue a staging (scripts del servidor)
├── backend/data/      # datos GeoJSON (no en git)
└── docker-compose.yml
```

npm workspaces: `frontend` y `backend` son paquetes independientes. Las dependencias compartidas de desarrollo (Prettier, Husky, commitlint) están en el `package.json` raíz.

### Frontend

- **Entrada**: `frontend/src/main.ts` monta la app Vue, registra Pinia y Vue Router.
- **Layout global**: `App.vue` — flex column `height: 100dvh` (amb fallback `100vh`; el dvh evita que el que s'ancora a baix quedi sota la barra del navegador mòbil): `CabeceraApp` (110px, `flex-shrink: 0`) + `RouterView` (`flex: 1; min-height: 0`) + `PeuApp` (peu amb enllaços legals, ocult dins dels jocs, `/jocs/*`). A l'arrencada llança `auth.comprovaSessio()` per restaurar la sessió, i en tancar-la en una ruta que la demana torna a `/llocs` (`vigilaTancamentSessio`).
- **Estado global**: Pinia (`frontend/src/stores/`). Stores activos:
  - `territoris` — árbol provincial completo (província → comarca → municipi), municipis seleccionats, helpers de selección global y per-provincia (distinción necesaria por las comarques transfrontereres)
  - `mapa` — zoom/centro del mapa, `nivellSeleccio` (nivel de selección, radio), `capesVisibles` (líneas que el usuario enciende con el ojo; si una capa se dibuja lo dice `esVisible()`, que incluye siempre la del nivel elegido) y el tipo `ModeJocMapa`
  - `filtres` — selecció del Què? (una per secció: Llocs i Agenda tenen catàleg i selecció propis; la secció la fixa `PanellFiltres` segons la ruta) + selecció temporal del Quan?
  - `auth` — sesión de usuario (cookie `HttpOnly` que pone y borra el servidor: el JS nunca ve el token; `comprovaSessio()` pregunta a `/api/auth/jo` una sola vez al arrancar: la lanza `App.vue` y la esperan las rutas que piden sesión). También guarda si el modal de entrada (`ModalAuth`) está abierto y el destino al que ir al entrar (`obreModal(desti)`)
  - `geofreak` — configuración del juego Geodèria (antes GeoFreak; el código conserva ese nombre) + el motor de partida común (detalle en § Secció Jocs)
  - `capitalComarca` — modalidad del juego Comarques i capitals + el mismo motor de partida (§ Secció Jocs)
  - `enriquiment` — datos Wikidata por territorio (web, Viquipèdia, escut, bandera), carga bajo demanda compartida
  - `fitxa` — qué fitxa de territori está abierta (la renderiza `FitxaTerritori.vue`)
  - `mapaOpcions` — panel ⚙️ del mapa (toggles escut/bandera)
- **Temàtica de colors**: `frontend/src/theme/provincies.ts` — paleta central per província i per vegueria, usada tant per Leaflet (`L.PathOptions`) com pel panell On? (CSS custom properties `--prov-base`, `--prov-parcial`, etc.). Vegeu la secció "Temàtica de colors" més avall.
- **Sistema de disseny**: `frontend/src/assets/base.css` defineix els tokens globals — paletes (`--verd-*`, `--nit-*`, `--pedra-*`), semàntics (`--color-fons`, `--color-superficie`, `--color-vora`, `--color-text-*`), radis (`--radi-xs..lg`, `--radi-pastilla`), ombres en capes (`--ombra-1..4`), moviment (`--mou-rapid/mig/pop`) i tipografies (`--font-ui` = Inter Variable, `--font-display` = Outfit Variable, autoallotjades via `@fontsource-variable/*` importades a `main.css`). També hi fa que els botons i els camps heretin la lletra de la pàgina (si no, el navegador els posa la seva). Els components nous han de consumir aquests tokens en lloc de valors literals, i tota animació ha de portar el seu bloc `prefers-reduced-motion`.
- **Routing**: Vue Router con `createWebHistory`, rutas en `frontend/src/router/index.ts`, todas con import lazy. Implementadas: `/llocs` y `/agenda` (comparten `ExploradorView`; `/` y `/cerca` redirigen a `/llocs`), `/jocs`, `/jocs/geoderia` (`/jocs/geofreak` redirige aquí), `/jocs/capital-comarca`, `/legal` (índice) y `/legal/:text` (avís legal, privacitat, cookies, condicions; textos en `frontend/src/legal/`, véase su README) y `/espai/:seccio` (`EspaiView`, espacio de usuario: una pestaña por sección —Dades, Seguretat, Puntuacions, Aportacions, en `router/espai.ts`—; de momento solo Dades tiene contenido, en solo lectura). Placeholder (`VistaPlaceholder`, con o sin mapa): `/anuncis`, `/fet-a-la-terra`, `/merchandising`, `/sobre`, `/contacte`, `/suggeriments`. **Rutas con sesión**: `meta.requereixSessio` + la guarda `router/sessio.ts`, que espera la consulta de sesión del arranque y, sin sesión, abre el modal de entrada con la ruta como destino (al entrar, la cabecera lleva allí); si era la primera carga va a `/llocs`, si no se queda donde estaba.
- **i18n**: Vue I18n (`frontend/src/i18n/`). Quatre idiomes (`ca`/`es`/`en`/`fr`) amb diccionaris JSON a `i18n/locales/`. L'idioma actiu es desa a `localStorage` (clau `viscalaterra-idioma`); a la primera visita (sense res desat) sempre s'arrenca en **català**, l'idioma principal de la plataforma (no es té en compte l'idioma del navegador). `canviaIdioma()` actualitza també l'atribut `<html lang>`. Els components tradueixen amb `$t('clau')` al template (o `useI18n().t()` a la lògica). **Important**: això tradueix només el text d'**interfície**; el contingut de **dades** (llocs, esdeveniments) es traduirà a nivell de base de dades, no amb i18n. Per afegir un idioma: nou codi a `IDIOMES` + nou JSON a `locales/` + les icones dels jocs amb el títol en aquell idioma (`assets/jocs/`; com es fan, a `docs/marca/README.md`).
- **Componentes**: `frontend/src/components/` para reutilizables, `frontend/src/views/` para páginas completas (una por ruta). Composables a `frontend/src/composables/` (p. ex. `useFocusTrap` per a l'accessibilitat dels modals: focus-trap + Esc + retorn de focus; `useMotorJoc` i `useVistaJoc`, comuns als jocs — § Secció Jocs).
- **Mòduls de dades purs** (`frontend/src/data/`, sense Vue, testejables — patró `data/ ↔ stores/`): `temporal.ts` (model del Quan?), `categories.ts` (catàlegs Què? de Llocs i d'Agenda), `partida.ts` (rondes, pista i puntuació comunes als jocs), `jugadors.ts` (colors i jugadors del wizard dels jocs), `geofreak.ts` i `capitalComarca.ts` (model de cada joc), `cercaNoms.ts` (la llista de noms de la resposta escrita dels jocs: a partir de la tercera lletra, busca des del principi de cada paraula, sense que hi comptin accents, articles ni guions), `text.ts` (`normalitza()` — minúscules sense accents, compartit per CercaRapida i la resposta escrita dels jocs; `nomCurt()` — el nom sense l'aclariment entre parèntesis de l'oficial), `articles.ts` (articles catalans de comarques/vegueries: `nomAmbArticle`/`nomAmbDe` → "del Maresme", "de l'Anoia", "d'Osona"), `puntEtiqueta.ts` (on va el nom d'un territori al mapa: el punt de dins que millor combina allunyar-se de les vores i acostar-se al centroide —cerca de l'algorisme polylabel—; ni el centroide sol, que una punta estira i pot caure fora, ni el pol d'inaccessibilitat sol, que en una franja com el Maresme se'n va a l'extrem ample. El contorn se simplifica abans, a la precisió necessària), `peca3d.ts` (la peça que es gira en respondre, als jocs: el prisma amb el contorn del territori, girat i projectat amb perspectiva; a quina mida i on s'ensenya, com s'hi encaixa el que duu escrit al darrere i què fa a cada instant), `onaFinal.ts` (l'ona que recorre el mapa en completar una partida: en quin ordre salten els territoris i quina estona es veu cada nom, perquè no se'n trepitgin mai dos), `url.ts` (`urlSegura()` — només deixa passar adreces http(s); els stores `llocs` i `enriquiment` hi passen tots els enllaços que venen de datasets i de Wikidata abans de fer-los servir com a href), `legal.ts` (Markdown reduït dels textos legals → blocs que pinta `components/legal/` sense `v-html`, amb les dades del titular del `.env`).

### Capçalera (`CabeceraApp.vue`)

Component fix a la part superior de totes les pàgines (110px d'alçada):

- **Fons**: element `<video autoplay muted loop>` que cobreix tota la capçalera (`object-fit: cover`). Afegir el fitxer a `frontend/public/video/highlights.mp4` i descomentar el `<source>` per activar-lo. Mentre no hi ha vídeo, fons llis `--nit-900` (`#131d29`), sense degradats; l'animació «La terra» l'aclareix mentre al poema és de dia. Si s'activa el vídeo, caldrà un vel fosc a l'esquerra perquè el logo es llegeixi.
- **Logo**: `frontend/src/assets/logo.png` — ocupa gairebé tota l'alçada (`calc(110px - 16px)`), alineat a l'esquerra. Es genera, com el favicon, l'icona d'iPhone i l'`og-image`, a partir de la font vectorial `docs/marca/logo.svg` (vegeu `docs/marca/README.md`).
- **Nom**: `viscalaterra.cat` superposat sobre la part inferior del logo (`position: absolute; bottom: 2px`).
- **Selector d'idioma** (banderes ca/es/en) i **menú d'usuari** a la dreta: sense sessió, botó "Connecta" que obre `ModalAuth.vue` (login/registre locals + accés amb Google: el codi de Google no es carrega fins que l'usuari prem el nostre botó «Continua amb Google», i aleshores n'apareix el de Google); amb sessió, desplegable amb nom d'usuari, enllaç a `/espai` i "Surt". L'estat del modal és al store `auth`: també l'obre la guarda de les rutes amb sessió.
- **Animació «La terra»** (`frontend/src/terra/`, vegeu el seu `README.md`): el poema `docs/header/la_terra.md` apareix paraula a paraula i, a sota, unes escenes il·lustrades SVG el segueixen vers a vers (del mapa de Catalunya, que es trenca en comarques com un trencadís, al «VISCA LA TERRA!» final), amb una càmera de tràveling. El poema passa en un dia sencer (`escenes/dia.ts`): comença i acaba de nit, i amb el sol el fons de la capçalera s'aclareix. El text s'ancora a l'escena i va als forats sense dibuix (`emplacament.ts`), amb una clariana difosa a sota; la capçalera li passa les zones del logo, el nom i els controls perquè no les trepitgi, i en mòbil va sempre a la franja de dalt. Un sol timeline GSAP en bucle (~126 s + 5 s de pausa); les escenes s'ancoren a paraules del poema (`quan('rosa')`), mai a segons. Les escenes es carreguen a part (`import()`) i no es munta res amb `prefers-reduced-motion`. En desenvolupament, `?terra-dev` a l'adreça mostra els controls de revisió (play/pausa i barra de temps).

### Barra de navegació (`PanellFiltres.vue`)

Barra horitzontal de 48px sota la capçalera. Estructura:

```
[☰]  LLOCS  |  On?  Què?  (Quan?)  |  [CercaRapida]
```

- **Botó hamburger** (☰ / ✕ animat): obre/tanca el menú principal de seccions.
- **Menú de seccions** (desplegable vertical, `position: absolute`), en tres grups separats per línia: Llocs · Agenda · Anuncis · Fet a la terra · Jocs │ Merchandising │ Sobre nosaltres · Contacte · Suggeriments · Legal. Clic → navega i tanca el menú. Clic fora (overlay transparent) → tanca.
- **Nom secció activa**: detectat via `useRoute()` comparant `route.path` amb les rutes de cada secció.
- **Ítems contextuals**: tabs + `CercaRapida` només a Llocs i Agenda (`mostraTabs`). El tab **Quan? només apareix a Agenda** (`mostraQuan`) — els llocs són atemporals. El Què? i el cercador mostren el catàleg de la secció activa.

### Cercador ràpid (`CercaRapida.vue`)

Cerca client-side sobre les dades ja carregades al store `territoris` (sense crida al backend):

- **Activació**: mínim 2 caràcters.
- **Normalització**: strips d'accents + lowercase (`normalize('NFD')`) → "maresme" troba "Maresme", "catalu" troba "Catalunya Central".
- **Resultats agrupats** per ordre: Província → Vegueria → Comarca → Municipi (màx 8 municipis per no saturar).
- **Context**: cada municipi mostra el nom de la comarca al costat en gris.
- **Selecció**: clic sobre un resultat → crida al store (`seleccionaMunicipi/Comarca/Vegueria/Provincia`) equivalent a fer clic al mapa.
- **Tanca** en seleccionar o en perdre el focus fora del component.

### Panell Quan? (`TabQuan.vue`)

Selector temporal: respon a "quan està disponible" el contingut (Què?) dins el territori (On?). La **unitat mínima és el dia** — mai es trien hores.

El model viu a `frontend/src/data/temporal.ts` (mòdul pur, sense Vue, testejable). El store `filtres` només hi afegeix reactivitat. Quatre modalitats **mútuament excloents** (`ModeTemporal`):

| Mode        | Paràmetres                          | "Complet" quan…                  |
| ----------- | ----------------------------------- | -------------------------------- |
| `permanent` | cap                                 | sempre                           |
| `dates`     | `dataInici`, `dataFi` (ISO, 2 cal.) | hi ha `dataInici` i `fi ≥ inici` |
| `setmanal`  | `diesSetmana[]` (1=Dl … 7=Dg)       | ≥ 1 dia                          |
| `mensual`   | `ordinals[]` × `diesSetmana[]`      | ≥ 1 ordinal **i** ≥ 1 dia        |

- **`ordinals`**: `primer · segon · tercer · quart · últim`. El mode `mensual` combina ordinals × dies (p. ex. "primer i últim dilluns de cada mes").
- **`seleccioTemporalCompleta(s)`** decideix si el filtre realment s'aplica; `teFiltresActius` del store en depèn (un mode triat però sense paràmetres encara no filtra).
- **Canviar de mode neteja** els paràmetres dels altres modes (`defineixModeTemporal` reassigna una selecció buida + el nou mode) per evitar estats incoherents.
- **Reactivitat**: les accions del store (`toggleDiaSetmana`, `toggleOrdinal`, `defineixRangDates`) reassignen l'objecte sencer (patró del store `territoris` amb els `Set`), mantenint `diesSetmana` ordenat ascendentment i `ordinals` en l'ordre canònic d'`ORDINALS`.
- **i18n**: claus sota `quan.*` (`modes`, `dies`, `diesCurt`, `ordinals`, `resumMensual`, …) als tres idiomes. Els dies mostren nom curt (Dl/Dt…) en mòbil i complet en desktop.
- **Tests**: `data/__tests__/temporal.spec.ts` (lògica pura), `stores/__tests__/filtres.spec.ts` (mutacions + reactivitat) i `components/filtres/__tests__/TabQuan.spec.ts` (interacció real amb `@vue/test-utils`).

### Sistema de 4 nivells territorials al mapa

`MapaLeaflet.vue` carrega **simultàniament** les 4 capes territorials (provincies, vegueries, comarques, municipis). La capa **interactiva** (hover/clic/selecció) la tria l'usuari als rètols del panell `info-territori` (`mapaStore.nivellSeleccio`, comportament radio: sempre exactament una; per defecte `provincies`). Les seves línies **es dibuixen sempre**; a més, l'usuari hi pot afegir les de qualsevol altre nivell amb l'ull de cada rètol (`mapaStore.capesVisibles`, un `Set`; per defecte només `provincies`). Qui decideix si una capa es dibuixa és `mapaStore.esVisible(nivell)`.

- **Estil de línia fix per capa** (`ESTIL_DELIMITACIO`): provincies 4px/0.85 → vegueries 3px/0.7 → comarques 2px/0.55 → municipis 1px/0.4. Una capa no visible es dibuixa amb opacitat 0. El contorn de Catalunya (comunitat) és a banda, sempre visible (pane propi, gruix 4).
- **Resolució per capa** (`resolucioPerCapa`): provincies/vegueries mai van més enllà de 250000; comarques fins a 100000; municipis fins a 5000.
- **Caché**: capes carregades reutilitzades en canviar de zoom (key `${nivell}-${resolucio}`).
- **Triar i mostrar**: el rètol tria el nivell (`defineixNivellSeleccio`) i l'ull n'activa o desactiva les línies (`alternaCapa`, que no fa res sobre el nivell triat); vegeu secció següent.

#### Sistema de panes i interactivitat

Cada capa territorial viu en el seu propi **pane Leaflet** (`PANE_NOMS`), amb z-index fix (`PANE_Z_INDEX`: 410 provincies → 440 municipis). Els panes garanteixen el z-order sense `bringToFront/Back`.

La interactivitat es gestiona exclusivament via CSS, **no** via l'opció `interactive` de Leaflet (que en la v1.9.4 no es pot canviar amb `setStyle` un cop creat el layer):

- El pane actiu rep la classe CSS `.territori-actiu`.
- CSS: `.leaflet-pane[class*='leaflet-territori-'] path.leaflet-interactive { pointer-events: none }` — tots els paths inactius ignoren events.
- CSS: `.territori-actiu path.leaflet-interactive { pointer-events: fill }` — el pane actiu respon a tota l'àrea interior del polígon, fins i tot amb `fillOpacity: 0` (amb `visiblePainted` l'interior no respondria).
- L'especificitat de les regles és (0,3,1) i (0,4,1), superiors a la regla de Leaflet `.leaflet-pane > svg path.leaflet-interactive` (0,2,2) que posa `pointer-events: auto`.
- Els handlers `mouseover/mouseout/click` comproven igualment `if (nivell !== nivellEfectiu.value) return` com a seguretat addicional (en mode joc el nivell el mana el joc; altrament és `nivellSeleccio`).

#### Panell d'informació, nivell de selecció i línies (`InfoTerritori.vue`)

Component `components/mapa/InfoTerritori.vue`, posicionat `absolute` a la part superior centrada del mapa. Té quatre rètols —Província · Vegueria · Comarca · Municipi—, cadascun amb el nom del nivell a dalt i, a sota, el del territori assenyalat. A cada rètol hi ha dos botons:

- **El rètol sencer** fixa el **nivell de selecció** del mapa (`aria-pressed`; un i només un): hover, clic i selecció operen sobre aquest nivell. El triat es pinta tot en verd de marca.
- **L'ull** mostra o amaga les **línies** d'aquell nivell (obert / ratllat); només afecta el dibuix, no la interactivitat. El del nivell triat és sempre obert i no es pot tancar: mai es tria per un nivell sense veure'n els límits. En canviar de nivell, les línies de l'anterior tornen a com l'usuari les tenia.

Els noms de Província i Vegueria poden ser més d'un (dominant + secundari, més clar) a les comarques transfrontereres.

Comportament segons la capa interactiva (la que rep el hover):

| Capa       | Província                               | Vegueria                     | Comarca     | Municipi     |
| ---------- | --------------------------------------- | ---------------------------- | ----------- | ------------ |
| Provincies | nom de la província                     | —                            | —           | —            |
| Vegueries  | —                                       | nom de la vegueria           | —           | —            |
| Comarques  | prov. dominant (+2a si transfronterera) | veg. dominant (+2a si Anoia) | nom comarca | —            |
| Municipis  | nom província                           | nom vegueria                 | nom comarca | nom municipi |

La lògica de resolució viu a `nomsHover` (computed reactiu sobre `hoverInfo` ref, a `MapaLeaflet.vue`), que el panell rep com a prop `noms`.

#### Selecció visual al mapa

**Únicament la capa de municipis mostra farcit de color.** Les capes superiors (comarca, vegueria, província) mantenen sempre `fillOpacity: 0` — les seves línies delimitadores es veuen, però l'àrea interior mai es pinta. La selecció es visualitza exclusivament als municipis individuals que formen part del territori seleccionat, independentment de la capa interactiva. Així, fent zoom out des d'una selecció de 3 municipis del Maresme, es veuen exactament aquells 3 municipis pintats.

Opacitats:

| Estat                                   | `fillOpacity`                              |
| --------------------------------------- | ------------------------------------------ |
| Municipi seleccionat                    | 0.70                                       |
| Municipi en hover                       | 0.55 (no seleccionat) / 0.85 (seleccionat) |
| Comarca/Vegueria/Província en hover     | 0.55 (feedback visual, no persisteix)      |
| Qualsevol capa no seleccionada en repòs | 0                                          |

### Navegació del mapa (restriccions i límits)

`MapaLeaflet.vue` implementa una lògica de navegació adaptativa:

- **`minZoom`**: igual al zoom inicial (8). No es pot fer zoom out més enllà de la vista inicial de Catalunya.
- **Re-centrat**: en tornar al zoom mínim (`zoomend` amb `zoom <= zoomInicial`), el mapa fa `setView` al `centreInicial` (capturat una sola vegada a `onMounted`, no el del store que s'actualitza en moure's).
- **`maxBounds` dinàmics** (`actualitzaMaxBounds`): en lloc d'uns bounds estàtics, es calculen com `LIMITS_CATALUNYA` (bbox real) + mig viewport en graus. Això garanteix que el centre del mapa sempre pugui arribar a qualsevol cantonada del territori independentment de la mida de la finestra o el zoom. Es recalcula a `zoomend` i `resize`.
- **Dragging adaptatiu** (`actualitzaDragging`): al zoom mínim, comprova si el viewport cobreix tots els límits base. Si sí → `dragging.disable()` (immòbil, tot és visible). Si no → `dragging.enable()` (finestra petita, cal poder desplaçar-se). Als zooms superiors, sempre habilitat.
- **Vista base generalitzada**: el zoom mínim, el centre de retorn i els límits operen sobre una "vista base" (`zoomBase`/`centreBase`/`limitsBase`) que normalment és Catalunya (`LIMITS_CATALUNYA`) i en mode joc amb territori contenidor passa a ser el bbox del contenidor (`entraModeJoc`/`surtModeJoc`).

### Comarques transfrontereres

Berguedà, Cerdanya, Osona i Selva tenen municipis a dues províncies. A més, l'**Anoia** té municipis a dues vegueries (Penedès i Catalunya Central). El model les gestiona correctament: la BD no guarda `provincia_codi` a la taula `comarques` — cada municipi porta la seva pròpia província. L'API agrupa per `(provincia_codi, comarca_codi)`, de manera que la mateixa comarca apareix a dues columnes del panell On?, cadascuna amb els seus municipis. El store té mètodes duals: `estatSeleccioComarca` (global, per al mapa) i `estatSeleccioComarcaEnProvincia` (per columna, per al panell).

Les taules `COMARCA_NOMPROVINCIES` i `COMARCA_NOMVEGUERIES` a `provincies.ts` mapegen els 43 codis de comarca als seus noms de província/vegueria en ordre de dominància; les comarques transfrontereres porten dos elements a l'array.

### Backend

- **Entrada**: `backend/src/index.ts`. Express 5 con helmet, compression (gzip/br), CORS por lista blanca (`CORS_ORIGINS`), `express.json({ limit: '100kb', inflate: false })` (rechaza cuerpos comprimidos con 415), rate limiting global (+ uno más estricto en login/registro/Google), anti-CSRF (los POST/PUT/PATCH/DELETE solo se aceptan desde la propia web, por `Sec-Fetch-Site` o `Origin`; se exige _same-origin_ porque staging y producción son el mismo _site_) y gestor de errores centralizado (los 4xx de los parsers — 400/413/415 — salen con su código y un mensaje genérico; el resto, 500 sin detalles). Endpoint de salud en `GET /health`: 200 solo si también responde la BD (`SELECT 1`), si no 503; lo usa el healthcheck de los compose (en producción el servidor web no arranca hasta que el backend está sano). No es público: Caddy solo pasa `/api/*`. Los importadores descargan con `scripts/xarxa.ts` (`fetchAmbReintents`: 3 intentos ante cortes de red o 5xx).
- **Rutas** (`backend/src/routes/`): `territoris.ts` (`GET /api/territoris/arbre`, con caché en memoria; cada comarca lleva `capitals`, sus municipios con `es_cap_comarca`), `geojson.ts` (`GET /api/geojson/:nivell?resolucio=N`, niveles y resoluciones por whitelist, caché en memoria de ficheros), `auth.ts` (`POST /registre`, `POST /login`, `POST /google`, `GET /jo` — responde `usuari: null` sin sesión —, `POST /surt`; crear una cuenta, local o con Google, puede estar limitado a una lista blanca: véase `convidats.ts` abajo), `recull.ts` (`POST /api/recull/:comarca/:ordre`, la recogida de la Agenda desde fuera del servidor, para Claude: solo lanza las órdenes de `scripts/recull-agenda.ts`, con la clave `AGENDA_CLAU` en la cabecera `X-Agenda-Clau`; sin clave en el `.env`, la ruta no existe).
- **Auth** (`backend/src/auth/`): `jwt.ts` (firma/verificación, `JWT_SECRET` obligatorio — el proceso no arranca sin él), `sessio.ts` (la sesión viaja en una cookie `HttpOnly` + `SameSite=Strict` — `__Host-sessio` con `Secure` en producción, `sessio` en dev por HTTP; `COOKIE_SECURE` lo fuerza —, nunca en la cabecera `Authorization`, que queda libre para la contraseña HTTP de la puerta de staging cuando está cerrado (`CADDY_ENTORN=staging_tancat`); el token lleva la versión de sesión del usuario — `usuaris.sessio_versio`, migración 001 — y cada petición autenticada la compara con la BD, así que incrementarla cierra todas sus sesiones), `middleware.ts` (`requereixAuth`, exige sesión válida y no revocada), `usuaris.ts` (queries parametrizadas; `password_hash` y `sessio_versio` nunca salen en respuestas: `publicDe`), `convidats.ts` (registro por invitación: salvo con `REGISTRE=obert`, solo crean cuenta los emails de la tabla `convidats` — migración 002 —; el resto recibe 403 `registre_per_invitacio`. Cerrado por defecto: los compose ponen `obert` en local e `invitacio` en el servidor. Solo limita la creación de cuentas; las que ya existen entran igual). Registro local con bcrypt; login con Google verificado con `audience` + `email_verified` (google-auth-library). Vinculación con una cuenta existente del mismo email: como el registro local no verifica el email, se anula la contraseña y se incrementa la versión de sesión (contra el _pre-hijacking_).
- **Conexión a BD**: `backend/src/db.ts` (pool `pg`), vía variables `DB_*`. Los compose no pasan el `.env` entero al backend: le dan solo sus variables (lista explícita en `environment:`), con `DB_USER`/`DB_PASSWORD` = el rol de la web (`DB_APP_USER`/`DB_APP_PASSWORD` del `.env`), nunca el administrador.
- **Scripts** (`backend/src/scripts/`): `seed-geodata.ts` (pone las geometrías de los GeoJSON en las filas que crea `03-territorial-data.sql`; idempotente, y falla si alguna queda sin geometría), `importa-equipaments.ts` / `importa-mossos.ts` / `importa-policia-bcn.ts` (ingesta de llocs desde datos abiertos; necesitan esas geometrías, así que van después del seed; la web de cada ajuntament —el enlace del nombre en la lista— sale del registro de ens locals de la Generalitat, `webs-ajuntaments.ts`, con una tabla de correcciones para los enlaces muertos), `convida.ts` (lista blanca del registro: sin argumentos la muestra, con un email lo apunta, `--treu email` lo quita), `enriqueix-territoris.ts` (pipeline Wikidata → `frontend/public/data/territoris-enriquiment.json`), `baixa-emblemes.ts` (descarga escudos/banderas de Wikimedia a `frontend/public/emblemes/` con su crédito; con `--credits` no descarga nada y solo rehace los créditos de las imágenes ya locales), `correccions-emblemes.ts` (capa de correcciones: aplica `backend/correccions/emblemes.json` — usar otro fichero de Commons, ocultar o poner una imagen propia — encima de lo que da Wikidata, tanto en `enriqueix` como en `baixa-emblemes`; un arreglo manual de escudos o banderas va siempre ahí, nunca editando el JSON generado; véase `backend/correccions/README.md`), `genera-mapa-terra.ts` (contorno simplificado de Catalunya, las provincias y las piezas de comarca —con los colores de `docs/marca/comarques.svg`— para la animación de la cabecera → `frontend/src/terra/escenes/mapa-dades.ts`, que sí está en git).

### Convenciones de commits

Conventional Commits obligatorio (commitlint). Prefijos habituales: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `style`.

### README por carpeta

Las carpetas cuyo propósito no es obvio llevan un `README.md` breve en catalán (qué es, qué contiene, qué hay que saber), p. ej. `.claude/README.md`. No se crean donde la estructura ya es evidente (`components/`, `views/`) ni se duplica lo que ya dice este archivo. Si cambias la estructura de una carpeta que tiene `README.md` (archivos añadidos, borrados o con otro propósito, reglas de configuración modificadas), actualiza ese README en el mismo cambio.

### Estrategia de ramas

```
main          ← siempre estable, desplegable
develop       ← integración; aquí se fusionan las features
feature/*     ← una rama por funcionalidad (sale de develop)
fix/*         ← correcciones de bugs (sale de develop o main)
```

El CI corre en push a `main` y `develop`, y en PRs hacia ambas. Para contribuir: rama desde `develop` → PR hacia `develop` → merge cuando CI pase.

`main` está protegida (ruleset de GitHub): no se puede empujar directamente, solo fusionar por PR con los tres checks del CI en verde.

### Despliegue a staging

Staging (`staging.viscalaterra.cat`) sigue `main`, pero no se actualiza solo: se despliega con el botón **Actions → «Desplega a staging» → Run workflow** (`.github/workflows/desplega-staging.yml`). GitHub entra al servidor con una llave que solo puede lanzar el script de despliegue (`git pull` + migraciones + reconstruir; o `estat`, que solo mira). La llave vive en el entorno `staging` de GitHub, limitado a `main`. Los scripts del servidor están en `infra/desplegament/` pero corren como copia de root en `/usr/local/sbin`: un cambio en esa carpeta no llega al servidor hasta reinstalarlo a mano (detalle en su `README.md`).

### Temàtica de colors

`frontend/src/theme/provincies.ts` exporta tres elements principals:

**`TEMA_PROVINCIA`** — paleta per província (usada per municipis i per la capa de provincies):

| Província | Codi | Color             |
| --------- | ---- | ----------------- |
| Barcelona | `08` | Vermell `#c4382e` |
| Girona    | `17` | Verd `#2d6a2d`    |
| Lleida    | `25` | Or `#b8860b`      |
| Tarragona | `43` | Blau `#2b6cb0`    |

**`TEMA_VEGUERIA`** — paleta pròpia per a cada vegueria. Les vegueries no segueixen els límits provincials, per tant cada una té un color derivat del seu territori:

| Codi | Vegueria                   | Color                   | Criteri                                |
| ---- | -------------------------- | ----------------------- | -------------------------------------- |
| `01` | Metropolitana de Barcelona | Vermell                 | = província Barcelona                  |
| `02` | Comarques de Girona        | Verd                    | = província Girona                     |
| `03` | Comarques de Lleida        | Or                      | = província Lleida                     |
| `04` | Camp de Tarragona          | Blau                    | = província Tarragona                  |
| `05` | Terres de l'Ebre           | Verd-blau `#1a7a7a`     | delta i costa sud                      |
| `06` | Alt Pirineu i Aran         | Verd oliva `#6a7a2a`    | alta muntanya pirinenca                |
| `07` | Catalunya Central          | Ambre `#c07020`         | entre Barcelona i Lleida               |
| `08` | Penedès                    | Vi/magenta `#8b3a6e`    | vinyes, entre Barcelona i Tarragona    |
| `00` | Val d'Aran                 | Blau lacustre `#2d7a8a` | entitat territorial singular pirinenca |

**`temaPerComarca(codi)`** — color per comarca, resolt en dos passos:

1. **39 comarques d'una sola província** (`COMARCA_PROVINCIA`): taula estàtica `CODICOMAR → CODIPROV`, hereta directament la paleta provincial.
2. **4 comarques transfrontereres** (`TEMA_COMARCA_CUSTOM`): color calculat com a mescla RGB ponderada pel percentatge de municipis de cada província (dades ICC 2024):

| Codi | Comarca  | Mescla                        | Color resultant             |
| ---- | -------- | ----------------------------- | --------------------------- |
| `14` | Berguedà | 96.8% Barcelona + 3.2% Lleida | Vermell quasi pur           |
| `15` | Cerdanya | 64.7% Girona + 35.3% Lleida   | Verd oliva `#5e7421`        |
| `24` | Osona    | 92.9% Barcelona + 7.1% Girona | Vermell lleugerament apagat |
| `34` | Selva    | 96.2% Girona + 3.8% Barcelona | Verd quasi pur              |

**`TEMA_NEUTRE`** — color verd neutre de fallback. S'aplica quan no hi ha cap codi de província, vegueria ni comarca reconegut.

Cada tema té els camps: `base` (selecció total), `parcial` (selecció parcial), `hover`, `contrast` (text sobre base) i `vora` (línia de delimitació).

La funció `temaDeInfo(info)` a `MapaLeaflet.vue` centralitza la resolució del tema per jerarquia: `codiProvincia` → `temaPerProvincia`, `codiVegueria` → `temaPerVegueria`, `codiComarca` → `temaPerComarca`, cap → `TEMA_NEUTRE`.

### Secció Jocs (`/jocs`)

- **`/jocs`** — `JocsView.vue`: menú de jocs (targetes, per ordre d'arribada): Geodèria, Comarques i capitals i, com a "properament", Escuts i banderes. La targeta és la icona sencera, que ja porta el nom del joc, sense botó «Juga-hi». Les icones són a `assets/jocs/`: una per idioma si el nom es tradueix (`comarques-i-capitals-ca.webp`, `…-es.webp`…) i una de sola si és un nom propi (`geoderia.webp`).
- **`/jocs/geoderia`** — `GeoFreakView.vue`: Geodèria, joc d'identificació territorial (abans GeoMaster i GeoFreak). Spec completa a `viscalaterra_plan.md` § Geodèria. Wizard de configuració de 3 passos (jugadors+colors → modalitat → nivell+contenidor, amb 🎲 a l'atzar). Store `stores/geofreak.ts`: configuració (`modalitat`, `nivell`, `codiContenidor`; model a `data/geofreak.ts`) + el motor comú; la puntuació hi afegeix el multiplicador de nivell (`calculaPunts`).
- **`/jocs/capital-comarca`** — `CapitalComarcaView.vue`: Comarques i capitals (abans Capital<>Comarca), relacionar cada comarca amb la seva capital. Spec a `viscalaterra_plan.md` § Comarques i capitals. Dues modalitats («Quina és la capital de...?» / «De quina comarca és capital...?»), sempre les 43 comarques i sempre responent per escrit: el mapa queda de fons (`interactiu: false`), hi queden pintades les encertades i, a la primera modalitat, s'hi il·lumina la comarca preguntada. La peça que es gira en respondre hi duu la parella: en gran el que s'havia d'escriure i, a sota, l'altra meitat. Wizard de 2 passos (jugadors → modalitat). Els objectius són codis de comarca en totes dues modalitats; la vista hi posa els noms. Capitals: les `capitals` de cada comarca a l'arbre (els municipis amb `es_cap_comarca`; el Vallès Occidental en té dues, Sabadell i Terrassa: la migració 003 hi afegeix Terrassa, que les dades de l'ICGC no porten). Store `stores/capitalComarca.ts`: modalitat + el motor comú, sense multiplicador de nivell. El HUD hi mostra les pistes demanades (💡).
- **Peces comunes dels jocs** (un joc nou les reutilitza):
  - `data/partida.ts` — lògica pura de les rondes: `creaPartida`, `responRonda` (3 intents per ronda amb un sol jugador i 1 en multijugador; en esgotar-los, salt; les rondes van per passades: un objectiu fallat o passat no torna fins que no han sortit tots els altres pendents), `passaRonda`, pista (`triaDistractors` per grups de proximitat, `barreja`; encert amb pista = 0,5) i la fórmula de puntuació `puntuacio` (amb el multiplicador que hi posi cada joc).
  - `composables/useMotorJoc.ts` — el motor que el store de cada joc crida al seu setup (`{ ...motor, configuració pròpia }`). Fases `configuracio → preparacio → partida → resultats`. **Sol**: cronòmetre global, puntuació individual (`punts`). **Multijugador conquesta (1–4 locals)**: `jugadors`/`estatJugadors`/`tornActual`; **torns alterns** ronda a ronda, amb **una sola oportunitat per torn** (el primer error passa el torn); **rellotge per jugador** (`tempsJugadorMs`, `marcaTornMs`: només corre al torn propi); cada conquesta es pinta amb el color del jugador (`colorsConquestes`); `resultats` retorna la classificació (per conquestes, desempat per punts). Comú: `respon`, `passaRonda`, `activaPista` (compta `pistes` per jugador), `pausa`/`repren` (congela el rellotge desplaçant els instants de referència).
  - `composables/useVistaJoc.ts` — el que comparteixen les vistes: cronòmetre visible, pausa mentre el mòbil és en horitzontal, es confirma la sortida o es mostra una resposta, les respostes (`respon` fa girar la peça del territori, amb el que en digui l'opció `dors` escrit al darrere, i la compta quan aterra —si s'escriu un nom de fora del joc, és un error, i l'opció `foraDeJoc` en diu el perquè; si és un de ja encertat, no compta: cap dels dos no gira cap peça, i es diuen amb un avís curt a la caixa—; `segueixLaRonda` la fa aterrar abans de fer cap altra cosa, i diu si la pregunta encara és la mateixa), la confirmació de sortida amb progrés (amb «Surt» i també en navegar fora de la vista —el logo, els menús, l'enrere del navegador—: `onBeforeRouteLeave` atura la navegació i, si es confirma, la reprèn), l'ona final (mentre `celebrant`, els resultats s'esperen), estat del pas «Jugadors» del wizard, dades del HUD i feedback per a lectors de pantalla (aria-live).
  - `components/jocs/` — `WizardJoc` (modal amb indicador de passos i navegació; el cos de cada pas és un slot), `PasJugadors`, `PasModalitat`, `CompteEnrere`, `AnunciRonda`, `HudPartida` (marcadors, intents, Pista/Passa/Surt), `CaixaResposta` (el recuadre per escriure, amb la llista de noms, les opcions de la pista i l'avís curt; el joc li passa tots els noms de Catalunya, també els de fora del territori i els ja encertats, perquè la llista no digui quins hi juguen ni quins queden; en pantalles tàctils, la llista va en pastilles i el teclat només surt en tocar-la i s'amaga en respondre, perquè tapa el mapa: `teclat.ts`), `BarraJoc` (context i pregunta a la barra de navegació), `ModalSortida`, `SaltaOna` (cobreix el mapa mentre corre l'ona final, que se salta tocant-lo, amb el botó «Mostra els resultats» o amb Esc), `ModalResultats` (confeti, recompte de punts, classificació; botó «Revisa el mapa») i `BarraRevisio` (la revisió del mapa en acabar: el modal s'amaga, els noms de totes les encertades queden fixos sobre el mapa —interruptor «Noms»—, llegenda de colors en multijugador i «Torna als resultats» o Esc; l'estat és a `useVistaJoc`). Focus-trap als modals (`useFocusTrap`). Estils bàsics compartits (marc de la vista, modal, botons, targetes, camps, colors de pista i error) a `components/jocs/jocs.css`, globals amb prefix `joc-`; la resta, scoped a cada component. Textos comuns a l'espai i18n `partida.*`.
- **Mapa en mode joc**: `MapaLeaflet.vue` rep la prop `modeJoc` (`ModeJocMapa` a `stores/mapa.ts`): `nivell` (capa jugada) + `contenidor` + `codisPermesos` (jugables) + `codisEncertats` + `colorsEncertats` (color de conquesta per codi, multijugador) + `codiObjectiu` (territori il·luminat a «Com es diu...?») + `codisPista` (4 candidats il·luminats a «On és...?») + `interactiu` (false a la modalitat escrita). En mode joc: el nivell actiu el mana el joc (`nivellEfectiu`), els **tiles passen al Mapa Base de l'ICGC `topografic-gris-mut`** (sense noms al fons, anti-trampa; fora del joc s'usen `estandard-gris` i, des del zoom 13, `estandard`; per sota del zoom 11, amb joc o sense, el fons és només el relleu ombrejat de Catalunya — sense carreteres ni topònims —, servit per `tilemaps.icgc.cat`, que també ha de ser a la CSP del `Caddyfile`), el panell info-territori s'amaga, la selecció d'usuari no es pinta, les features fora del contenidor queden atenuades i no jugables, i el clic emet `clicJoc(codi, nom)` (si el joc es respon clicant: `interactiu`). Amb contenidor, la "vista base" del mapa passa del bbox de Catalunya al bbox del contenidor (vegeu § Navegació del mapa). El nom d'una demarcació **ja encertada** apareix sobre el territori en hover (desktop) o en tocar-la (mòbil); mai el de cap altra. Amb `nomsFixos` (revisió en acabar) hi són tots alhora, sempre centrats al seu territori: només es pinten els que no se solapen, hi caben sencers dins el mapa i el territori fa ≥ 20 px (preferència als més grans; en apropar-s'hi n'apareixen més). Són marcadors amb la mida mesurada (no tooltips, que Leaflet mesura un per un) i el càlcul va a trams de 8 ms per fotograma: la revisió de 947 municipis no bloqueja el mapa. La posició es calcula per resolució de capa (de prop, el contorn gruixut descentraria els municipis petits). `detallsEtiqueta` hi afegeix una segona línia (la capital, a Comarques i capitals). La posició del nom: `data/puntEtiqueta.ts`. Mètodes exposats (`defineExpose`): `giraPeca` aixeca el territori que s'ha respost, tocant-lo o escrivint-lo, el gira i n'ensenya el nom (i, si en té, un detall a sota); la vista respon a `enAterrar`, quan torna al seu lloc (fins llavors, la partida és en pausa i la pregunta no canvia). `acabaGir` la fa aterrar de cop; `escurcaGir` també, però no si és un rebot de la mateixa resposta. El dibuix és a `components/mapa/girPeca.ts`: un `<canvas>` propi sobre el mapa, que només existeix mentre hi ha moviment, amb una còpia de les rajoles com a textura; mentre la peça vola —i 300 ms més, contra els dobles tocs— es queda els tocs, i si el mapa es mou aterra de cop. La geometria, pura i amb tests, a `data/peca3d.ts`. `onaFinal`/`saltaOna` són els de l'ona final, en completar qualsevol dels jocs: el mapa torna a la vista base i s'apaga, i des de l'última encertada cada territori fa una volta i ensenya el nom. Es pinta al mateix canvas (`components/mapa/onaFinal.ts`; les eines de pintura comunes, a `pintura.ts`), i l'ordre i els temps són a `data/onaFinal.ts`.

## Disseny responsive (mòbil)

Breakpoint mòbil: `max-width: 768px`. Desktop no canvia res.

### Proxy Vite i URLs de l'API

El frontend usa **URLs relatives** (`/api/...`) en totes les crides fetch. Vite les redirigeix al backend via proxy configurat a `vite.config.ts`:

```ts
proxy: { '/api': 'http://backend:3000' }
```

Aixó permet accedir a la web des de qualsevol dispositiu a la mateixa xarxa (mòbil, tauleta) sense que `localhost` apunti al propi dispositiu.

### Orientació del dispositiu

En mòbils en horitzontal (`orientation: landscape AND max-height: 600px`) apareix un overlay fosc amb un icone giratori i el missatge _"Gira el dispositiu"_. La pàgina no és usable en landscape en mòbil.

### Barra de navegació (`PanellFiltres`)

En mòbil la barra passa a **dues files**:

- **Fila 1** (48px fixos): `[☰]` + nom secció + `[On?][Què?][Quan?]` (repartits equitativament)
- **Fila 2**: cercador a ample complet, alineat amb el text de la secció

El menú principal desplegable ocupa tot l'ample de pantalla (`right: 0`). Els desplegables On?/Què?/Quan? tenen `max-height: calc(100dvh - 160px)` i `overflow-y: auto` per ser scrollables.

### Panell On? (`TabOn`)

En mòbil: **1 columna** amb 4 files (una per província). Les províncies son col·lapsables (triangle ▶ igual que les comarques) — per defecte tancades. En desktop: 4 columnes sense canvis.

### Panell d'informació territorial (`info-territori`)

En mòbil: banda a tot l'ample, enganxada sota la barra de navegació, amb els rètols en graella **2×2** (nivell a dalt, nom a sota i l'ull a la dreta, de 44 × 44 px):

```
Província  👁 │ Vegueria   👁
nom          │ nom
──────────────────────────────
Comarca    👁 │ Municipi   👁
nom          │ nom
```

Els noms que no hi caben fan marquee (en desktop, trunquen amb `…`). Com que la banda tapa la part de dalt del mapa, la vista base puja mitja banda (`centreInicial`): Catalunya queda centrada al tros que es veu. La banda es pot plegar amb la pestanya que li penja a sota (`mapaStore.panellPlegat`, es manté en canviar de secció), per deixar més mapa.

### Controls de zoom del mapa

Els botons `+`/`−` de Leaflet s'oculten en mòbil (`display: none`). El zoom es fa amb pinch gesture natiu.

## Decisiones de producto tomadas

- La unidad mínima de selección es siempre el **municipi**
- Los niveles superiores (Comarca, Vegueria, Província) son atajos para seleccionar conjuntos de municipis
- Las Veguerías NO aparecen en el desplegable On? pero sí en el mapa
- Sincronización bidireccional: mapa ↔ desplegable On?
- Cuatro niveles de líneas delimitantes según opacidad/grosor (ver `viscalaterra_plan.md`)
- Inspiración visual: meteo.cat (Catalunya destacada, resto de España en tenue)
- Idioma principal de la interfaz: català
- Cómo se dice «comarca»: en inglés, «county» (plural, «counties»); en francés, «comarque». «Vegueria» no se traduce
- **Selecció visual al mapa**: únicament la capa de municipis mostra farcit de color; comarques, vegueries i províncies mantenen àrea transparent (sols es pinten les línies delimitadores)
- **Colors de hover de comarques**: hereta el color de la seva província; les 4 transfrontereres (Berguedà, Cerdanya, Osona, Selva) usen una mescla RGB ponderada pel % de municipis per província

## Pendiente de decidir

- Público objetivo
- Criterio de ordenación cuando una división pertenece a múltiples unidades superiores
