# Full de ruta — viscalaterra.cat

> Document **viu**. Es va definint poc a poc, a mesura que prenem decisions. A diferència de
> `viscalaterra_plan.md` (visió de producte) i `CLAUDE.md` (referència tècnica del codi), aquí
> s'ordenen els **propers passos de desenvolupament** i es deixa constància de les decisions preses.

Última actualització: 2026-07-03

---

## 1. On som ara (estat actual)

El que ja està consolidat i funcionant:

- **Mapa de 4 nivells** (província / vegueria / comarca / municipi) amb selector de nivell actiu.
- **Selector territorial On?** amb sincronització mapa ↔ panell, comarques i vegueries
  transfrontereres resoltes de punta a punta.
- **Cercador ràpid** client-side sobre les dades ja carregades.
- **Backend endurit**: Helmet, CORS per llista blanca, rate limiting, compressió gzip,
  caché en memòria dels GeoJSON, gestor d'errors central.
- **i18n** català / castellà / anglès (Vue I18n), selector d'idioma amb banderes.
- **Accessibilitat i SEO** bàsics aplicats (auditoria 2026-06-03).
- **Catàleg de categories Què?** (provisional, encara **sense dades reals** al darrere).
- **Pestanya Quan?** (estructura present).
- **Autenticació real**: JWT + bcrypt + login amb Google (`/api/auth/*`, `ModalAuth`,
  menú d'usuari). Queda el hardening pre-beta (vegeu 4.3).
- **Geodèria** (abans GeoFreak) complet i polit: 2 modalitats, 9 nivells, pista, multijugador local
  per conquesta, wizard de configuració.
- **Comarques i capitals** (abans Capital<>Comarca, segon joc): comarca ↔ capital en dues modalitats, amb el mateix
  motor de partida, HUD i multijugador que Geodèria (peces comunes dels jocs).

### El gran buit identificat

El **cor del producte —la cerca real— encara no existeix**. Avui On?/Què?/Quan? són filtres
visuals, però no hi ha:

- dades de contingut (equipaments / punts d'interès) ni taula `elements`,
- endpoint que combini els tres filtres i retorni resultats,
- botons "Executar cerca" / "Netejar cerca" ni llista de resultats sota el mapa.

---

## 2. Infraestructura i desplegament — **DECIDIT**

### Fase vitrina (feedback)

Desplegament a **Vercel o Cloudflare Pages** (cost 0) per ensenyar la versió actual
(mapa + selector territorial) i recollir feedback. URL de preview no indexada → accés controlat
de facto.

### Fase producció real — **VPS únic**

Quan la web tingui usuaris de veritat, **producció = un sol VPS amb el mateix `docker compose up`
que en local** (no serverless). Tres motius de pes empenyen cap aquí:

1. **Temps real (Socket.io)** del Trivial multijugador → necessita un procés sempre viu;
   el serverless (funcions efímeres) no hi encaixa.
2. **PostGIS i creixement de dades** → els tiers gratuïts (Supabase 500 MB) es queden curts;
   al VPS la BD és pròpia i sense sostre artificial.
3. **Estat i previsibilitat** → sessions, rate limiting, caché en memòria viuen millor en un
   procés estable; cost fix i conegut.

Avantatge clau: és **exactament el mateix `docker-compose.yml`** que en local — migració trivial.

### Màquina recomanada

|               | Plà              | Specs                             | Cost           |
| ------------- | ---------------- | --------------------------------- | -------------- |
| **Arrencada** | **Hetzner CX22** | 2 vCPU · **4 GB RAM** · 40 GB SSD | **~4,5 €/mes** |
| Salt si cal   | Hetzner CX32     | 4 vCPU · 8 GB RAM · 80 GB SSD     | ~7,5 €/mes     |

Pressupost de RAM estimat: PostGIS 1-2 GB (sota càrrega) + Node 0,5-1 GB + SO/Docker ~0,7 GB
→ **~3-4 GB sota càrrega**, per tant 4 GB van **sobrats** per al llançament.

Decisions associades:

- **Començar amb el CX22 + backups automàtics** (~1 €/mes). Hetzner permet **redimensionar
  RAM/CPU sense reinstal·lar** → no cal encertar la mida avui; s'escala en minuts si fa falta.
- **GeoJSON estàtics via CDN** (Cloudflare/Vercel), no servits pel backend. Són estàtics i no
  canvien mai → es descarrega el VPS i la web va més ràpida arreu. Requereix un refactor petit
  (avui es serveixen des de disc, `backend/src/routes/geojson.ts`).
- **Repartiment ideal en producció**: VPS → backend (API + temps real) + PostGIS;
  CDN → frontend + GeoJSON estàtics.
- **Ubicació**: Hetzner Falkenstein/Núremberg (latència ~30-40 ms des de Catalunya, imperceptible).
  Alternativa més al sud: OVH.
- **Cost total fase producció**: ~60-85 €/any (domini + VPS).

⚠️ **Recordatori de provisió**: la carpeta `backend/data/geojson/` **no és al git**. A cada
desplegament cal proveir-la a part (com una taula de calibració en EEPROM externa: el binari
sol no arrenca). El refactor a CDN simplifica això perquè els fitxers passen a ser assets del
frontend.

---

## 3. Setup de producció (paritat dev/prod) — **FET**

Objectiu: que la màquina local corri (gairebé) el mateix que el VPS, perquè desplegar sigui
trivial. Implementat amb un segon compose espillo de producció.

### Fitxers

| Fitxer                                            | Què fa                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docker-compose.prod.yml`                         | Stack de producció. Projecte aïllat `viscalaterra-prod` (BD, xarxa i volums separats del dev → es poden tenir tots dos alhora). Logs amb tope i rotació (driver `local`: 5 × 10 MB per contenidor, s'esborra el més antic). Contenidors blindats (`no-new-privileges`; backend i Caddy sense capacitats —Caddy només la d'obrir ports— i amb el disc de només lectura) i healthcheck del backend (la web espera que estigui sa). |
| `backend/Dockerfile`                              | Imatge de prod multi-stage: compila TS → `dist/`, runtime mínim sense devDeps, usuari no-root.                                                                                                                                                                                                                                                                                                                                   |
| `frontend/Dockerfile`                             | Multi-stage: compila la SPA → estàtics dins d'una imatge **Caddy**.                                                                                                                                                                                                                                                                                                                                                              |
| `frontend/Caddyfile`                              | Caddy: serveix la SPA, proxy `/api/*` → backend, HTTPS automàtic al VPS. Amb `CADDY_ENTORN=staging`: web oberta amb `X-Robots-Tag: noindex`; amb `staging_tancat`: a més, porta amb contrasenya compartida (usuari `viscalaterra`, hash a `STAGING_HASH`).                                                                                                                                                                       |
| `backend/.dockerignore`, `frontend/.dockerignore` | Builds netes.                                                                                                                                                                                                                                                                                                                                                                                                                    |

### Arquitectura

```
Internet ─▶ Caddy (web, 80/443, HTTPS auto) ─┬─ /api/* ─▶ backend (node dist) ─▶ db (PostGIS)
                                              └─ /      ─▶ SPA estàtica
```

- Frontend fa servir rutes relatives `/api/...` → no cal recompilar amb URLs diferents per prod.
- Geodades (`backend/data/`, fora del git) muntades com a **volum read-only**, no dins la imatge.

### Simular en local

Docker local és **rootless** → no pot usar ports < 1024. Cal mapejar a ports alts:

```bash
HTTP_PORT=8080 HTTPS_PORT=8443 docker compose -f docker-compose.prod.yml up -d --build
# Web a http://localhost:8080  (conviu amb el dev a :5173 sense xocar)
# La BD territorial (panell On?) s'autopobla sola. Per a la cerca de llocs cal
# carregar geometries i llocs (vegeu «Desplegar al VPS», pas 6).
# El registre hi és per invitació, com al servidor: REGISTRE=obert al davant per obrir-lo.
# Aturar:
docker compose -f docker-compose.prod.yml down          # afegeix -v per esborrar també la BD
```

> Estat verificat (2026-06-04): `/` → 200 (SPA), `/api/geojson/...` → 200, `/api/territoris/arbre`
> → 200 amb 4 províncies / 9 vegueries / 43 comarques / 947 municipis. Simulació plenament
> funcional sense cap pas manual.

### Dades territorials autopoblades

Els límits administratius són **estàtics**. En lloc de sembrar la BD a cada desplegament,
`infra/db/init/03-territorial-data.sql` (41 KB, al git) conté els atributs (codi, nom, jerarquia)
i s'executa automàticament en crear la BD. Resultat: **qualsevol `docker compose up` aixeca la BD
ja poblada**. No porta geometries (geom queda NULL): els polígons del mapa es serveixen des dels
GeoJSON de disc. Les geometries a la BD les necessiten els importadors de llocs (per saber a
quin municipi cau cada punt) i les posa `seed-geodata.ts` (pas 6 del desplegament).

### Desplegar al VPS (el dia D)

1. VPS nou: instal·lar Docker.
2. `git clone` del repo.
3. Crear `.env` amb valors de producció (`SITE_ADDRESS=viscalaterra.cat`,
   `CORS_ORIGINS=https://viscalaterra.cat`, `JWT_SECRET`, `DB_PASSWORD` i `DB_APP_PASSWORD`
   forts i diferents, `GOOGLE_CLIENT_ID`; `NODE_ENV` i `DB_HOST` ja els posa el compose).
   **Sense** `HTTP_PORT`/`HTTPS_PORT` → usa 80/443.
   A **staging**, a més: `CADDY_ENTORN=staging` (web oberta, sense indexar; `staging_tancat` +
   `STAGING_HASH='…'` per posar-hi la porta amb contrasenya, vegeu `.env.example`), amb
   `SITE_ADDRESS`/`CORS_ORIGINS` de `staging.viscalaterra.cat`.
   El registre és **per invitació** mentre no es posi `REGISTRE=obert`: només creen compte els
   emails de la llista blanca, que s'omple amb
   `docker compose -f docker-compose.prod.yml exec backend node dist/scripts/convida.js <email> [nota]`
   (sense arguments la mostra; `--treu <email>` en treu un).
4. Proveir `backend/data/` (no és al git): polígons del mapa (`/api/geojson`) i geometries que
   carrega el seed (pas 6). La BD territorial (panell On?) s'autopobla sola.
5. `docker compose -f docker-compose.prod.yml up -d --build` → Caddy treu el certificat sol.
   Una BD nova ja hi aplica les migracions en néixer; a cada actualització posterior del codi:
   `docker compose -f docker-compose.prod.yml exec db sh /migracions/migra.sh`.
6. Carregar geometries i llocs (per a la cerca de llocs). El seed primer: els importadors el
   necessiten.

   ```bash
   docker compose -f docker-compose.prod.yml exec backend node dist/scripts/seed-geodata.js
   docker compose -f docker-compose.prod.yml exec backend node dist/scripts/importa-equipaments.js
   docker compose -f docker-compose.prod.yml exec backend node dist/scripts/importa-mossos.js
   docker compose -f docker-compose.prod.yml exec backend node dist/scripts/importa-policia-bcn.js
   ```

   Assajat el 2026-10-25 sobre una BD nova (PostGIS 18, scripts en mode dev): 947 municipis
   amb geometria i els tres importadors sense errors.

CDN opcional després: Cloudflare en mode proxy davant el VPS, sense tocar res del compose.

---

## 4. Properes tasques (prioritzades)

### 🔴 En breu — prerequisits per provar amb amics

Objectiu: tenir un entorn de staging accessible des de qualsevol lloc perquè el
propietari i amics puguin provar el sistema de contribucions abans de publicar-lo al món.

**4.1 Contractar el VPS (Hetzner CX22)**
Pas manual. Un cop fet, tota la resta es desbloqueja.

**4.2 Entorn de staging al VPS**
Un tercer entorn (a més de local dev i producció) accessible públicament per testar:

```
viscalaterra.cat          → producció (usuaris reals)
staging.viscalaterra.cat  → staging   (proves amb amics)
```

Caddy gestiona els dos dominis i certificats al mateix VPS sense cost addicional.
El staging apunta a la branca `develop`; producció a `main`.

**4.3 Autenticació real (JWT + bcrypt) — FET** _(actualitzat 2026-07-03)_
Implementada: taula `usuaris`, endpoints `/api/auth/registre|login|google|jo`,
JWT amb expiració, login amb Google (GSI), `ModalAuth` i menú d'usuari.

Queda el **hardening pre-beta** (de l'auditoria 2026-07-02, per ordre):

- ~~**JWT de localStorage → cookie HttpOnly + SameSite**~~ — ✅ **FET 2026-10-25**:
  cookie `HttpOnly` + `SameSite=Strict` (`__Host-sessio` amb `Secure` a producció),
  anti-CSRF per `Sec-Fetch-Site`/`Origin` i logout al servidor (`POST /api/auth/surt`).
  A més deixa lliure la capçalera `Authorization` per a la contrasenya de la porta
  de staging (basic auth): amb el token a `Authorization: Bearer` hi xocaven i cada
  recàrrega tancava la sessió. `JWT_EXPIRES_IN` es manté a 7 dies: amb la cookie
  HttpOnly un XSS ja no pot robar el token. **Revocació de sessions FETA 2026-10-26**
  (`usuaris.sessio_versio`, primera migració): en vincular Google a un compte existent
  s'anul·la la contrasenya i es tanquen totes les sessions (contra el _pre-hijacking_).
- ~~**Rol de BD sense superusuari** per a l'app~~ — ✅ **FET 2026-10-26**:
  `infra/db/init/06-rol-aplicacio.sh` crea el rol de la web (`DB_APP_USER`) amb només
  `SELECT/INSERT/UPDATE/DELETE` i seqüències; el backend s'hi connecta i ja no rep el
  `.env` sencer (llista explícita d'`environment:` als compose). Provat amb l'stack de
  producció: web, seed i importadors funcionen; DDL, `TRUNCATE`, crear rols i
  `COPY … PROGRAM`, denegats. En local cal afegir `DB_APP_USER`/`DB_APP_PASSWORD` al
  `.env` i recrear el volum (la BD local encara és de la 16).

**4.4 Sistema de contribucions i verificació col·lectiva**
El nucli diferenciador de viscalaterra. Vegeu secció 4.4 detallada més avall.

---

### 🟠 A mitjà termini

- **Cerca real**: fonts de dades obertes (Generalitat, ajuntaments) → importar equipaments
  oficials com a `elements` verificats per defecte → endpoint que combini On?/Què?/Quan? +
  botons Executar/Netejar + llista de resultats sota el mapa.
- ~~Primer joc — GeoMaster~~ → **promogut a prioritat immediata** com a **GeoFreak** (2026-06-11, vegeu registre de decisions).
- **Tancar deute d'auditoria** (blocs 3-5): tests/CI reals, refactor `MapaLeaflet.vue`.

---

### Secció 4.4 — Sistema de contribucions i verificació col·lectiva (disseny)

#### El problema que resol

Les dades oficials (Generalitat, ajuntaments) no ho cobreixen tot i envelleixen. Els usuaris
coneixen el territori millor que qualsevol base de dades. El sistema permet que la comunitat
mantingui el mapa viu, amb mecanismes per evitar duplicats, spam i dades obsoletes.

#### Flux complet (exemple real)

**Cas 1 — Publicació nova:**

> En Joan passeja per Sant Joan de les Fonts. Troba una font d'aigua a c/ Josep Puig que no
> apareix al mapa. Obre viscalaterra, prem "Afegir element", tria categoria "Font d'aigua",
> i envia. El sistema captura les seves coordenades GPS en aquell moment.

- L'element entra en estat **pendent** (no visible al mapa públic).
- En Joan queda registrat com a **autor** de la publicació.

**Cas 2 — Detecció de duplicat:**

> La Maria, uns dies després, vol publicar la mateixa font.

- El sistema detecta que ja existeix un element de la mateixa categoria a menys de _[X metres —
  pendent de decidir]_ de les seves coordenades.
- En lloc de crear un duplicat, li ofereix: "Ja hi ha una font aquí. Vols confirmar que és
  correcta?"

**Cas 3 — Verificació (suma de credibilitat):**

> La Maria confirma. En Pere també passa i confirma.

- Cada confirmació suma al **comptador de verificacions** de l'element.
- Quan arriba al llindar _[pendent de decidir: 3? 5?]_ l'element passa a **actiu** i
  apareix al mapa públic.
- La Maria i en Pere queden registrats com a **verificadors**; guanyen reputació.

**Cas 4 — Reporte de desaparició:**

> L'ajuntament fa obres. Un usuari passa i la font no hi és.

- Pot reportar "Aquest element ja no existeix".
- Cada reporte suma pes negatiu. Els **reportes recents** pesen més que els antics
  _[finestra de temps — pendent de decidir: 90 dies?]_.
- Quan el pes negatiu supera el llindar, l'element passa a **inactiu** (ocult del mapa)
  i posteriorment s'arxiva.

#### Model de dades previst

```
elements
  id, tipus, lat, lng, codi_municipi, estat (pendent/actiu/inactiu/arxivat),
  autor_id, creat_en, puntuació_confiança

verificacions
  id, element_id, usuari_id, tipus (confirma / reporta_canvi / reporta_eliminat),
  lat_usuari, lng_usuari, creat_en

usuaris
  id, nom, email, password_hash, reputació, creat_en
```

#### Decisions obertes (a concretar abans d'implementar)

| Qüestió                              | Opcions                               | Nota                                                            |
| ------------------------------------ | ------------------------------------- | --------------------------------------------------------------- |
| Radi de detecció de duplicats        | 10m? 20m? 50m?                        | Depèn del tipus d'element — una font és petita, un parc és gran |
| Llindar per passar a "actiu"         | 1, 3 o 5 verificacions                | Menys → spam; més → lent d'arrencar                             |
| Llindar per passar a "inactiu"       | N reportes en X dies                  | Ponderar per reputació de l'usuari?                             |
| Finestra de "reportes recents"       | 30, 90, 180 dies                      | Reportes antics pesen menys                                     |
| Validació de presència física        | Coordenades GPS en el moment d'enviar | GPS en interiors pot ser inexacte (±50m); cal marge             |
| Reputació de l'usuari afecta el pes? | Sí / No / Parcialment                 | Usuari nou = pes 1x; verificador de confiança = pes 2x?         |

---

### Secció 4.5 — Beta per invitació (vouching) — _fase 1 feta; la resta, disseny_

Mecanisme per controlar qui entra a **staging** (i, més endavant, a la beta de producció):
creixement orgànic però controlat, on **cada usuari nou ve avalat per un d'existent**
(patró "vouching", estil invitacions de Gmail / Lobste.rs). Encaixa amb la filosofia
de "gent real darrere" (anti-spam/anti-fake) i amb el sistema de contribucions (4.4).

#### Flux (exemple)

1. **Arrel**: el propietari afegeix a mà uns quants contactes de confiança a la llista
   blanca (p. ex. Oriol, Alex, David, Julia) → es poden registrar.
2. **Sol·licitud**: un nou (Josep) que ha vist la plataforma de part d'Oriol omple un
   **formulari de sol·licitud** (a la secció "Contacte"): el seu email + l'email de qui
   l'avala (oriol@…). Es crea una **invitació pendent** a la BD.
3. **Aval per enllaç**: la plataforma envia un email a Oriol amb dos botons,
   **"Sí, l'avalo" / "No"** (enllaços amb token únic, sense haver de respondre el correu).
4. **Acceptació**: si Oriol clica "Sí" → Josep entra a la llista blanca i rep un email amb
   el seu **enllaç de registre**. Un cop registrat, Josep també pot avalar nous usuaris.
5. **Arbre de referits**: cada usuari guarda qui l'ha avalat (`referit_per`) → mapa de
   procedència (creixement, súper-connectors, podar branques problemàtiques, gamificar).

> **Decisió de disseny clau** [usuari + Claude, 2026-06-17]: l'aval es fa amb **enllaç
> tokenitzat** (botó "Sí/No" al correu), **no** llegint/parsejant correus entrants — molt
> més robust i menys codi. El "Contacte" passa a ser un **formulari estructurat**, no un
> email lliure.

#### Aportacions i promoció staging → producció

- Els usuaris de la beta **ja poden aportar** (publicar `llocs` nous, validar els existents
  — font d'aigua, zona d'escalada, banc de pícnic…), tot a la BD de staging.
- En llançar producció, la idea és **promoure usuaris (amb la seva reputació) i dades** de
  staging → els beta-testers passen a ser _founding users_ amb les seves aportacions. Bon
  incentiu per aportar de debò durant la beta.
- ⚠️ Promoure dades de forma **selectiva/revisada**, no un bolcat automàtic (evitar
  contaminar producció amb soroll de proves). Decisió per a més endavant.

#### Esquema previst

Sobre la taula `usuaris` (ja existent amb auth real): afegir `referit_per`; nova taula
`invitacions` (sol·licitant_email, referent_email, estat pendent/aprovada/rebutjada, token,
dates); la **llista blanca** = invitacions aprovades + arrels. Comprovació a `/registre` i
`/google`: un email no autoritzat no es pot registrar ni entrar.

#### Fases

- **Fase 1 — Llista blanca + comprovació** — ✅ **FETA 2026-11-13**: amb `REGISTRE=invitacio`
  (el valor per defecte al servidor) només creen compte, local o amb Google, els emails de la
  taula `convidats` (migració 002); arrels a mà amb `backend/src/scripts/convida.ts`. Els comptes
  que ja existeixen entren igual. Staging passa a ser **visible per a tothom** (sense indexar):
  el que es controla és qui hi crea un compte, no qui el veu. _Cimentació._
- **Fase 2 — Vouching complet**: formulari de sol·licitud + taula `invitacions` + emails amb
  enllaços d'aval. **Requereix servei d'email transaccional.**
- **Fase 3 (futur)** — promoció staging → producció.

#### Pendent de decidir abans d'implementar

- **Servei d'email transaccional** (Resend / Postmark / Brevo / Amazon SES…; free tier per a
  staging) + configurar el domini (SPF/DKIM). Dependència nova.
- Privacitat (RGPD lleu): consentiment en registrar-se + permetre esborrat (es guarden emails
  i un graf social de qui ha avalat qui).
- Límits anti-abús (nre. d'invitacions per usuari) — a futur, no per a l'MVP.

---

### Secció 4.6 — Verificació per email i gestió de credencials — _pendent_

Necessari per seguretat i RGPD. Depèn del **servei d'email** (vegeu 4.5).

- **Confirmació de registre**: en registrar-se manualment, enviar un email amb enllaç de
  verificació; el compte no s'activa (o no pot publicar) fins a confirmar-lo. Tanca el forat
  actual — ara qualsevol pot registrar un email que no és seu amb una contrasenya inventada.
- **Recuperació de contrasenya** ("he oblidat la contrasenya"): enllaç tokenitzat per email.
- **Establir contrasenya en comptes de Google**: avui un compte creat amb Google no té
  contrasenya i no se'n pot afegir → queda "atrapat" en només-Google. Cal un flux per posar-ne.
- **Risc d'account-linking**: la vinculació automàtica Google↔local pel mateix email només és
  segura si el registre local verifica l'email. _Mitigat 2026-10-26_: en vincular s'anul·la la
  contrasenya (no verificada) i es tanquen les sessions; amb verificació d'email es podrà
  conservar la contrasenya dels comptes ja verificats.

### Secció 4.7 — Espai d'usuari (/espai) — _pendent_

Avui `/espai` és un placeholder buit. Seccions previstes (idea de l'Xavi, 2026-06-18):

- **Dades personals**: veure/editar nom, email (amb re-verificació), canviar/establir contrasenya.
- **Pausar compte**: desactivació temporal (camp `estat` actiu/pausat; el login la rebutja; reactivable).
- **Cancel·lar compte**: supressió RGPD (esborrat o anonimització de les dades).
- **Rànquings**: posicions als jocs (Geodèria…). _Depèn de persistir puntuacions a BD (no fet)._
- **Llocs guardats**: favorits. _Depèn de tenir `llocs` (cerca real, no feta)._
- **Aportacions**: llocs publicats / validacions. _Depèn del sistema de contribucions (4.4, no fet)._

**Factible ARA** (només amb l'auth existent): dades personals + pausar + cancel·lar compte. La
resta (rànquings, llocs guardats, aportacions) esperen les seves dades → de moment "properament".
Recomanació: començar per la **gestió de compte** (base + RGPD + desbloqueja el cas Google sense
contrasenya).

### Secció 4.8 — Legalitat i protecció de dades (RGPD) — _pendent_

⚠️ _No és assessorament jurídic._ En tenir usuaris reals, cal complir RGPD + LOPDGDD (Espanya) i
LSSI. La **política de privacitat ha d'existir ABANS de recollir dades**.

**Documents (apartat "Legal", enllaçats al peu):**

- **Avís legal** (LSSI, Llei 34/2002): qui hi ha al darrere (nom/NIF, contacte, domicili).
  Necessari sobretot amb activitat econòmica (merchandising).
- **Política de privacitat** (RGPD): quines dades, finalitat, base legal, conservació,
  destinataris (tercers), drets i com exercir-los. **Obligatòria des del primer email.**
- **Política de cookies** + banner: només si hi ha cookies/tracking **no essencials** (analítica).
  La cookie de sessió (`HttpOnly`) és estrictament necessària → exempta; avui no cal banner.
- **Condicions d'ús**: claus pel **contingut d'usuaris** (aportacions, esdeveniments, tauler):
  regles, llicència que cedeixen sobre el que publiquen, responsabilitat, moderació, edat mínima.

**Com funciona (resum):** ets el **responsable del tractament**; cada tractament necessita base
legal (servei per als comptes; consentiment per a màrqueting). Principis: minimització,
transparència, seguretat. Drets: accés/rectificació/**supressió**/oposició/portabilitat/limitació
(per això cal el "cancel·lar compte"). Els **tercers** (Google, servei d'email, Hetzner,
Carto/OSM) són encarregats → convé el seu **DPA**. Edat mínima de consentiment a Espanya: **14**.

**Dades que ja es tracten:** email, nom, hash de contrasenya, google_id, IP/logs; i el **graf de
referits** del vouching (4.5).

**Quan / com:** per a la beta tancada, mínim **avís legal + política de privacitat**; abans del
públic, el pack complet **revisat per un professional**. No improvisar els textos: guies/plantilles
de l'**AEPD**, o advocat. Claude pot fer **esborranys** ajustats al que fa la plataforma, a validar.

**Marca (™ / ®):** el **©** és automàtic (no cal registrar res); el **™** només senyalitza que es
reclama el nom i **no atorga protecció pròpia a Espanya/UE** (on mana el registre). La protecció de
veritat ve de **registrar la marca "viscalaterra"** a l'**OEPM** (Espanya, de l'ordre de ~150 €/classe)
o **EUIPO** (UE, ~850 €/classe). **Pagament únic en sol·licitar; protecció 10 anys, renovable cada
10 anys — NO és tarifa anual** (això són les patents). Fer-ho **quan el projecte agafi tracció,
abans de difusió pública / monetització**
(és quan algú podria "segrestar" el nom). Sense registre, defenses parcials però cares d'exercir: ús
previ demostrable (domini `.cat`, dates) + nul·litat de la marca del tercer per **mala fe**.

---

## 5. Decisions preses (registre)

- **2026-12-28** — EscutMaster i BanderaMaster, encara per fer, seran **un sol joc: Escuts i
  banderes**. Com s'hi tria entre escuts i banderes queda per decidir. Icona pròpia a
  `docs/marca/escuts-i-banderes.svg`. El nom d'aquest joc i el de Comarques i capitals es
  **tradueixen a cada idioma**, també dins la icona; Geodèria és un nom propi i no es tradueix.

- **2026-12-27** — El joc Capital<>Comarca passa a dir-se **Comarques i capitals**: es llegeix
  natural i s'entén a la primera. L'adreça no canvia (`/jocs/capital-comarca`). Icona pròpia, de
  l'estil de la de Geodèria, a `docs/marca/comarques-i-capitals.svg`.

- **2026-12-27** — El joc GeoFreak passa a dir-se **Geodèria** («geo» + _dèria_, idea fixa): nom
  català, sense col·lisions trobades al web (falta mirar marques i dominis). Adreça nova
  `/jocs/geoderia`; l'antiga hi redirigeix. Icona pròpia a `docs/marca/geoderia.svg`.

- **2026-11-13** — **Staging obert, registre per invitació.** La porta amb contrasenya
  compartida impedia que hi entressin eines (un agent que el visita com a convidat) i no
  protegia el que importa: veure la web no compromet res; crear-hi comptes sense textos legals,
  sí. Staging queda visible per a tothom (amb `noindex`) i només creen compte els emails de la
  llista blanca (fase 1 de 4.5). La porta es conserva com a opció (`CADDY_ENTORN=staging_tancat`).
  Risc acceptat: el registre local no verifica l'email, així que qui conegui l'email d'un
  convidat s'hi podria registrar abans que ell (si després el convidat entra amb Google, la
  contrasenya de l'intrús s'anul·la). I mentre l'app OAuth de Google sigui en mode «Prova»,
  qui entri amb Google ha de ser també a la llista d'usuaris de prova de la seva consola.

- **2026-06-18** — Registrar la **marca "viscalaterra"** (OEPM / EUIPO) quan el projecte agafi
  tracció, abans de difusió pública o monetització. El ™ no protegeix per si sol a Espanya/UE; la
  protecció ve del registre (®) o de l'ús previ demostrable + mala fe del tercer. Vegeu 4.8.

- **2026-06-18** — Cal un apartat **Legal/RGPD** (avís legal, política de privacitat, cookies si
  cal, condicions d'ús) — la política de privacitat abans de recollir dades. Esborranys IA +
  revisió professional. Detall a 4.8.
- **2026-06-18** — Cal **verificació per email** (confirmació de registre, recuperació de
  contrasenya i establir contrasenya en comptes Google) i un **espai d'usuari** (/espai) amb dades
  personals, pausar i cancel·lar compte (RGPD); rànquings/llocs guardats/aportacions quan hi hagi
  dades. Detall a 4.6 i 4.7. Començar per la gestió de compte. Pendent: servei d'email.

- **2026-06-17** — Beta de staging per **invitació amb aval (vouching)**: cada usuari nou
  l'avala un d'existent; arrels a mà; aval via **enllaç tokenitzat** (botó Sí/No al correu),
  no parsejant correus; "Contacte" = formulari de sol·licitud. Aportacions de beta + usuaris
  promocionables a producció (selectiu). Per fases (llista blanca → vouching amb email →
  promoció). Pendent: servei d'email. Disseny detallat a la secció 4.5. **Sense implementar.**

- **2026-06-11** — Primer pas cap a l'MVP de staging: implementar el **primer joc** (rebatejat
  GeoMaster → **GeoFreak**, per col·lisió de nom a les app stores) **abans** de l'auth real —
  el joc no depèn d'auth i, quan l'auth arribi, serà el primer motiu real per registrar-se
  (CTA "Registra't per sortir al rànquing" al modal de resultats). Ordre: GeoFreak → auth
  (JWT+bcrypt, només nivell estàndard actiu, esquema preparat per als 4 nivells d'usuari) →
  rànquing. Spec del joc ampliada a `viscalaterra_plan.md` § GeoFreak (modalitats «On és...?» /
  «Com es diu...?», pista, modal de configuració, enquadrament al territori contenidor, sense vides).

- **2026-06-05** — Prioritat propera: VPS + staging + auth real + sistema de contribucions.
  Motiu: provar el sistema de contribucions/verificació amb amics reals abans de publicar.

- **2026-06-04** — Producció real sobre **VPS únic Hetzner CX22 (4 GB) + backups**, no serverless.
  Vitrina prèvia gratuïta a Vercel/Cloudflare Pages. CDN opcional via Cloudflare proxy (sense refactor).
- **2026-06-04** — Reverse proxy **Caddy** (HTTPS automàtic, config mínima) per sobre de Nginx.
- **2026-06-04** — Setup de paritat dev/prod implementat i verificat (secció 3).
- **2026-06-04** — Dades territorials (estàtiques) versionades a `infra/db/init/03-territorial-data.sql`
  → BD autopoblada a cada desplegament, sense seed manual. Sense geometries (els polígons són a disc).
