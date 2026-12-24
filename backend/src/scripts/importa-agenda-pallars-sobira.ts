// Importa l'agenda del Pallars Sobirà cap a la taula `esdeveniments`, combinant
// la font comarcal AMB les de 12 dels 15 ajuntaments.
//
// Quatre mecanismes:
//  - Comarcal (turisme.pallarssobira.cat, Modern Events Calendar): NO exposa
//    cap taxonomia d'ubicació per REST, però cada fitxa individual porta un
//    bloc JSON-LD (schema.org/Event) amb `startDate`/`endDate` en ISO i
//    `location.name` (el poble exacte) — i sovint `organizer.name` amb
//    l'ajuntament ("Ajuntament de Lladorre"). És la font més completa amb
//    diferència (cobreix els 15 municipis, incloent-hi els 3 sense mecanisme
//    propi), i resol el municipi sense point-in-polygon ni detecció per
//    títol: directe per nom de poble (`POBLE_MUNICIPI`) o, en defecte, per
//    l'ajuntament organitzador. Detall de la investigació i de per què es va
//    descartar inicialment: document «Agenda — fonts i troballes».
//  - 10 ajuntaments amb Plone (MUNICIPIS_PLONE): feed iCal públic sense
//    autenticar a `/actualitat/agenda/@@event_listing_ical?mode=future`. Ja
//    ve filtrat a esdeveniments futurs pel propi Plone.
//  - Sort: WordPress amb un CPT propi (`lsvr_event`), API REST pública
//    (`wp/v2/lsvr_event`) amb metadades de data ja estructurades
//    (`lsvr_event_start_date_utc`/`_end_date_utc`); NO filtra per data, així
//    que cal baixar-los tots (932 en la revisió) i descartar els passats.
//  - Vall de Cardós: WordPress amb The Events Calendar, API REST pública
//    (`tribe/events/v1/events`) que sí accepta `start_date`/`end_date`.
//
// Comprovat (21-dic-2026): la font comarcal i les municipals se solapen
// gairebé del tot (el mateix esdeveniment hi surt amb petites variants de
// nom — "APLEC DE BIUSE" vs "ÀPLEC DE BISUE"). Els repetits es contrasten i
// mana la font que dona la informació més completa (`desaContrastat`, a
// agenda-comu.ts); l'altra queda a `esdeveniments_fonts`.
//
// Idempotent per font_id (UNIQUE (font, font_id) a `esdeveniments`; cada
// font_id porta el prefix del mecanisme perquè no col·lideixin entre ells).
// No esborra res: els esdeveniments passats es queden (la consulta de
// l'Agenda els filtrarà per data, no aquest importador). Per estalviar-nos
// una petició per fitxa a CADA execució (la font comarcal no té manera de
// filtrar per data al llistat, només a la fitxa individual), un cop un
// esdeveniment comarcal ja és a la BD no es torna a mirar: si canvia de data
// a la font, no ho sabrem — acceptable per ara.
//
// Ús:  npm run importa-agenda-pallars-sobira

import type { PoolClient } from 'pg'
import {
  baixaPlone,
  desaContrastat,
  espera,
  netejaTitol,
  normalitza,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import { horaDe, horaDesDeUtc, netejaHores, type Hores } from './hores'
import { avisaPendents, type PendentClassificar } from './notifica-telegram'
import { pool } from '../db'
import { fetchAmbReintents } from './xarxa'

const FONT_MUNICIPAL = 'agenda-pallars-sobira'
const FONT_COMARCAL = 'agenda-pallars-sobira-comarcal'

const MUNICIPIS_PLONE: MunicipiPlone[] = [
  { codi: '250175', nom: 'Alins', base: 'https://alins.ddl.net' },
  { codi: '250390', nom: 'Baix Pallars', base: 'https://baixpallars.ddl.net' },
  { codi: '250827', nom: 'Espot', base: 'https://espot.ddl.net' },
  { codi: '250870', nom: 'Esterri de Cardós', base: 'https://esterricardos.ddl.net' },
  { codi: '259031', nom: "la Guingueta d'Àneu", base: 'http://guingueta.ddl.net' },
  { codi: '251235', nom: 'Lladorre', base: 'https://lladorre.ddl.net' },
  { codi: '251266', nom: 'Llavorsí', base: 'https://www.llavorsi.cat' },
  { codi: '251832', nom: 'Rialp', base: 'https://www.rialp.cat' },
  { codi: '252081', nom: 'Soriguera', base: 'https://soriguera.ddl.net' },
  { codi: '252213', nom: 'Tírvia', base: 'https://tirvia.ddl.net' },
]

const SORT_CODI = '252094'
const SORT_BASE = 'https://sort.cat'
const VALL_CARDOS_CODI = '259010'
const VALL_CARDOS_BASE = 'https://valldecardos.cat'

function avuiISO(): string {
  return new Date().toISOString().slice(0, 10)
}

// --------------------------------------------------------------------------
// Mecanisme 2: Sort — WordPress amb CPT propi `lsvr_event`. L'endpoint no
// filtra per data: cal baixar-los tots (paginats per `X-WP-TotalPages`) i
// descartar els que ja han passat.

interface SortEvent {
  id: number
  link: string
  title: { rendered: string }
  content: { rendered: string }
  meta?: {
    lsvr_event_start_date_utc?: string
    lsvr_event_end_date_utc?: string
    // La REST de WordPress les serveix com a llista d'un sol valor.
    lsvr_event_allday?: string | string[]
    lsvr_event_end_time_enable?: string | string[]
  }
}

// El lloc no és cap camp estructurat (lsvr_event_location és l'id d'una
// taxonomia sense ruta REST pròpia): surt en text lliure al contingut,
// "Ubicació: <nom>".
function extreuUbicacio(html: string): string | null {
  const m = /Ubicaci[oó]:?<\/strong>\s*([^<]+)/i.exec(html)
  return m?.[1] ? netejaTitol(m[1]) : null
}

// Sort desa les hores en UTC, i sempre una de fi encara que la web l'amagui.
function horesSort(meta: SortEvent['meta'], mateixDia: boolean): Hores {
  const actiu = (v: string | string[] | undefined) => [v].flat()[0] === 'true'
  if (actiu(meta?.lsvr_event_allday)) return { horaInici: null, horaFi: null }
  return netejaHores(
    horaDesDeUtc([meta?.lsvr_event_start_date_utc].flat()[0]),
    actiu(meta?.lsvr_event_end_time_enable)
      ? horaDesDeUtc([meta?.lsvr_event_end_date_utc].flat()[0])
      : null,
    mateixDia
  )
}

async function baixaSort(): Promise<EsdevenimentCru[]> {
  const avui = avuiISO()
  const resultats: EsdevenimentCru[] = []
  let pagina = 1
  let totalPagines = 1
  do {
    const res = await fetchAmbReintents(
      `${SORT_BASE}/wp-json/wp/v2/lsvr_event?per_page=100&page=${pagina}`
    )
    if (!res.ok) throw new Error(`Error ${res.status} baixant l'agenda de Sort`)
    totalPagines = Number(res.headers.get('x-wp-totalpages') ?? '1')
    const items = (await res.json()) as SortEvent[]
    for (const item of items) {
      const inici = item.meta?.lsvr_event_start_date_utc
      if (!inici) continue
      const dataInici = inici.slice(0, 10)
      const dataFi = (item.meta?.lsvr_event_end_date_utc ?? inici).slice(0, 10)
      if (dataFi < avui) continue // ja ha passat
      resultats.push({
        titol: netejaTitol(item.title.rendered),
        dataInici,
        dataFi: dataFi < dataInici ? dataInici : dataFi,
        ...horesSort(item.meta, dataFi <= dataInici),
        municipiCodi: SORT_CODI,
        lloc: extreuUbicacio(item.content?.rendered ?? ''),
        font: FONT_MUNICIPAL,
        fontId: `sort-${item.id}`,
        fontNom: 'Ajuntament de Sort',
        fontUrl: item.link,
      })
    }
    pagina++
  } while (pagina <= totalPagines)
  return resultats
}

// --------------------------------------------------------------------------
// Mecanisme 3: Vall de Cardós — WordPress amb The Events Calendar. L'endpoint
// sí accepta `start_date`/`end_date`, així que només demanem a partir d'avui.

interface TribeEvent {
  id: number
  title: string
  url: string
  start_date: string
  end_date: string
  all_day?: boolean
  venue?: { venue?: string }
}

async function baixaVallCardos(): Promise<EsdevenimentCru[]> {
  const avui = avuiISO()
  const finsData = new Date()
  finsData.setFullYear(finsData.getFullYear() + 2)
  const resultats: EsdevenimentCru[] = []
  let pagina = 1
  let totalPagines = 1
  do {
    const res = await fetchAmbReintents(
      `${VALL_CARDOS_BASE}/wp-json/tribe/events/v1/events?start_date=${avui}&end_date=${finsData.toISOString().slice(0, 10)}&per_page=50&page=${pagina}`
    )
    if (!res.ok) throw new Error(`Error ${res.status} baixant l'agenda de Vall de Cardós`)
    const dades = (await res.json()) as { events: TribeEvent[]; total_pages: number }
    totalPagines = dades.total_pages || 1
    for (const ev of dades.events) {
      resultats.push({
        titol: netejaTitol(ev.title),
        dataInici: ev.start_date.slice(0, 10),
        dataFi: ev.end_date.slice(0, 10),
        ...netejaHores(
          ev.all_day ? null : horaDe(ev.start_date),
          ev.all_day ? null : horaDe(ev.end_date),
          ev.start_date.slice(0, 10) === ev.end_date.slice(0, 10)
        ),
        municipiCodi: VALL_CARDOS_CODI,
        lloc: ev.venue?.venue ?? null,
        font: FONT_MUNICIPAL,
        fontId: `vall-cardos-${ev.id}`,
        fontNom: 'Ajuntament de Vall de Cardós',
        fontUrl: ev.url,
      })
    }
    pagina++
  } while (pagina <= totalPagines)
  return resultats
}

// --------------------------------------------------------------------------
// Mecanisme 4: comarcal — MEC. El llistat REST no porta cap data ni
// ubicació: cal entrar a la fitxa individual de cada esdeveniment i
// llegir-ne el JSON-LD (schema.org/Event).

const COMARCAL_REST = 'https://turisme.pallarssobira.cat/wp-json/wp/v2/mec-events'
// 5 pàgines de 100 = els 500 esdeveniments més recentment modificats, una
// finestra d'uns 7 mesos en la revisió (21-dic-2026) — prou marge perquè hi
// càpiga qualsevol cosa que encara estigui per venir.
const COMARCAL_PAGINES = 5

// Poble (o nom del municipi) → codi de municipi. Mateixa llista de 15
// municipis i els seus pobles habitats documentada a «Agenda — fonts i
// troballes» (Idescat/Viquipèdia, padró 2025).
const POBLE_MUNICIPI: Record<string, string> = {}
function registraPobles(municipiCodi: string, noms: string[]): void {
  for (const nom of noms) POBLE_MUNICIPI[normalitza(nom)] = municipiCodi
}
registraPobles('250175', ['Alins', 'Àreu', 'Ainet de Besan', 'Araós', 'Tor', 'Norís', 'Besan'])
registraPobles('250241', [
  'Alt Àneu',
  "València d'Àneu",
  'Isil',
  'Son',
  'Sorpe',
  'Isavarre',
  "Alós d'Isil",
  'Borén',
  'la Bonaigua de Baix',
  'Àrreu',
])
registraPobles('250390', [
  'Baix Pallars',
  'Gerri de la Sal',
  'Peramea',
  'Bresca',
  'Montcortès',
  'Pujol',
  'Balestui',
  'Bretui',
  'Baén',
  'Sellui',
  'Useu',
  'Peracalç',
  'Mentui',
  'Masies de Llaràs',
  'Cabestany',
  'Ancs',
  'Buseu',
  'Enseu',
  'Canals',
  'Cortscastell',
  'Sarroca de Baén',
  'Castellnou',
])
registraPobles('250827', ['Espot', "Estació d'Espot", 'Estaís', 'Berrader'])
registraPobles('250864', ["Esterri d'Àneu"])
registraPobles('250870', ['Esterri de Cardós', 'Arrós de Cardós', 'Ginestarre', 'Benante'])
registraPobles('250899', ['Burg', 'Montesclado', 'Farrera', 'Alendo', 'Glorieta', 'Mallolís'])
registraPobles('259031', [
  "la Guingueta d'Àneu",
  'Escaló',
  'Escalarre',
  'Estaron',
  'Berrós Jussà',
  'Gavàs',
  'Jou',
  'Unarre',
  'Cerbi',
  'Burgo',
  'Escart',
  'Dorve',
  'Llavorre',
])
registraPobles('251235', [
  'Lladorre',
  'Tavascan',
  'Aineto',
  'Boldís Jussà',
  'Lleret',
  'Boldís Sobirà',
  'Quanca',
  'Graus',
])
registraPobles('251266', [
  'Llavorsí',
  'Baiasca',
  'Arestui',
  'Montenartró',
  'Aidí',
  'Romadriu',
  'Sant Romà de Tavèrnoles',
])
registraPobles('251832', ['Rialp', 'Roní', 'Surp', 'Escàs', 'Caregue', 'Rodés', 'Beraní'])
registraPobles('252081', [
  'Soriguera',
  'Vilamur',
  'Baro',
  'Estac',
  'Malmercat',
  'Tornafort',
  'Llagunes',
  'Escós',
  'Arcalís',
  'Embonui',
  'Mencui',
  'Puiforniu',
  'Rubió',
  'Freixa',
])
registraPobles('252094', [
  'Sort',
  'Montardit de Baix',
  'Llessui',
  'Olp',
  'Altron',
  'Montardit de Dalt',
  'la Bastida de Sort',
  'Enviny',
  'Pujalt',
  'Seurí',
  'Saurí', // variant ortogràfica vista a les fonts
  'Bernui',
  'Bressui',
  'Sorre',
  'Llarvén',
  'Castellviny',
])
registraPobles('252213', ['Tírvia', 'la Bana', 'Terveu'])
registraPobles('259010', [
  'Vall de Cardós',
  'Ribera de Cardós',
  'Ainet de Cardós',
  'Anàs',
  'Lladrós',
  'Cassibrós',
  'Estaon',
  'Surri',
  'Bonestarre',
])

// Primer pel nom del lloc (el més fiable: on passa, no qui l'organitza). En
// defecte, per l'organitzador quan és un ajuntament ("Ajuntament de X",
// "Ajuntament d'X", o "Ajuntament X" sense preposició, vist a alguna fitxa).
function detectaMunicipi(
  lloc: string | undefined,
  organitzador: string | undefined
): string | null {
  if (lloc) {
    const codi = POBLE_MUNICIPI[normalitza(lloc)]
    if (codi) return codi
  }
  if (organitzador) {
    const m = /^Ajuntament\s+(?:de\s+|d['’])?(.+)$/i.exec(organitzador.trim())
    if (m?.[1]) {
      const codi = POBLE_MUNICIPI[normalitza(m[1])]
      if (codi) return codi
    }
  }
  return null
}

// turisme.pallarssobira.cat (a diferència dels Plone) talla la connexió quan
// rep una User-Agent llarga de navegador real ("socket hang up" — el WAF
// hi deu fer fingerprinting i detecta que el TLS de Node no es correspon amb
// el Chrome que diu ser): cal NO enviar-ne cap de "falsa" aquí, una de
// genèrica (o cap) ja n'hi ha prou. Exactament al revés que amb Plone.
interface JsonLdEvent {
  startDate?: string
  endDate?: string
  location?: { name?: string }
  organizer?: { name?: string }
}

async function baixaJsonLd(url: string): Promise<JsonLdEvent | null> {
  const res = await fetchAmbReintents(url)
  if (!res.ok) return null
  const html = await res.text()
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
  if (!m?.[1]) return null
  try {
    return JSON.parse(m[1]) as JsonLdEvent
  } catch {
    return null
  }
}

interface MecListItem {
  id: number
  link: string
  title: { rendered: string }
}

async function baixaComarcal(
  fontIdsConeguts: Set<string>,
  urlsJaCitades: Set<string>
): Promise<EsdevenimentCru[]> {
  const avui = avuiISO()
  const resultats: EsdevenimentCru[] = []
  for (let pagina = 1; pagina <= COMARCAL_PAGINES; pagina++) {
    const res = await fetchAmbReintents(
      `${COMARCAL_REST}?per_page=100&orderby=modified&order=desc&page=${pagina}`
    )
    if (!res.ok) throw new Error(`Error ${res.status} baixant el llistat d'esdeveniments comarcal`)
    const items = (await res.json()) as MecListItem[]
    if (items.length === 0) break
    for (const item of items) {
      const fontId = `mec-${item.id}`
      if (fontIdsConeguts.has(fontId) || urlsJaCitades.has(item.link)) continue // ja resolt en una execució anterior
      let jsonLd: JsonLdEvent | null
      try {
        jsonLd = await baixaJsonLd(item.link)
      } catch (err) {
        console.warn(`  · no s'ha pogut llegir ${item.link}: ${(err as Error).message}`)
        jsonLd = null
      }
      await espera(150)
      if (!jsonLd?.startDate) continue
      const dataInici = jsonLd.startDate.slice(0, 10)
      const dataFi = (jsonLd.endDate ?? jsonLd.startDate).slice(0, 10)
      if (dataFi < avui) continue // ja ha passat: no cal ni desar-lo
      resultats.push({
        titol: netejaTitol(item.title.rendered),
        dataInici,
        dataFi: dataFi < dataInici ? dataInici : dataFi,
        ...netejaHores(horaDe(jsonLd.startDate), horaDe(jsonLd.endDate), dataFi <= dataInici),
        municipiCodi: detectaMunicipi(jsonLd.location?.name, jsonLd.organizer?.name),
        lloc: jsonLd.location?.name ?? null,
        font: FONT_COMARCAL,
        fontId,
        fontNom: 'Agenda Pallars Sobirà (Turisme Pallars Sobirà)',
        fontUrl: item.link,
      })
    }
  }
  return resultats
}

// Els comarcals ja desats no es tornen a importar: aquí només se'ls completa
// l'hora, rellegint la fitxa dels que encara no en tenen i no han passat.
async function completaHoresComarcals(client: PoolClient): Promise<number> {
  const { rows } = await client.query<{ id: number; url: string }>(
    `SELECT id, font_url AS url FROM esdeveniments
     WHERE font = $1 AND hora_inici IS NULL AND data_fi >= CURRENT_DATE`,
    [FONT_COMARCAL]
  )
  let completats = 0
  for (const { id, url } of rows) {
    const jsonLd = await baixaJsonLd(url).catch(() => null)
    await espera(150)
    if (!jsonLd?.startDate) continue
    const { horaInici, horaFi } = netejaHores(
      horaDe(jsonLd.startDate),
      horaDe(jsonLd.endDate),
      (jsonLd.endDate ?? jsonLd.startDate).slice(0, 10) <= jsonLd.startDate.slice(0, 10)
    )
    if (!horaInici) continue
    await client.query('UPDATE esdeveniments SET hora_inici = $2, hora_fi = $3 WHERE id = $1', [
      id,
      horaInici,
      horaFi,
    ])
    completats++
  }
  return completats
}

async function main() {
  console.log("Baixant l'agenda del Pallars Sobirà (comarcal + 12 ajuntaments)…")
  const municipals: EsdevenimentCru[] = []

  for (const m of MUNICIPIS_PLONE) {
    try {
      const items = await baixaPlone(m, FONT_MUNICIPAL)
      console.log(`  · ${m.nom}: ${items.length} esdeveniments`)
      municipals.push(...items)
    } catch (err) {
      console.error(`  ✗ ${m.nom}: ${(err as Error).message}`)
    }
  }
  try {
    const items = await baixaSort()
    console.log(`  · Sort: ${items.length} esdeveniments`)
    municipals.push(...items)
  } catch (err) {
    console.error(`  ✗ Sort: ${(err as Error).message}`)
  }
  try {
    const items = await baixaVallCardos()
    console.log(`  · Vall de Cardós: ${items.length} esdeveniments`)
    municipals.push(...items)
  } catch (err) {
    console.error(`  ✗ Vall de Cardós: ${(err as Error).message}`)
  }

  // Només hi passen els d'una transacció ja confirmada.
  const pendents: PendentClassificar[] = []
  const client = await pool.connect()
  try {
    // 1. Els municipals primer, en la seva pròpia transacció: una fallada del
    //    comarcal (la font menys fiable de connexió) no els ha d'esborrar.
    try {
      await client.query('BEGIN')
      const nous: PendentClassificar[] = []
      let repetits = 0
      for (const ev of municipals) {
        if ((await desaContrastat(client, ev, FONT_COMARCAL, nous)) === 'repetit') repetits++
      }
      await client.query('COMMIT')
      pendents.push(...nous)
      console.log(`  ✓ ${municipals.length} municipals (${repetits} repetits amb la comarcal)`)
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    }

    // 2. Comarcal, en una transacció pròpia: què ja coneixem — per fila
    //    pròpia o per haver-lo fusionat com a citació en una execució
    //    anterior — per no tornar a demanar-ne la fitxa.
    try {
      await client.query('BEGIN')
      const { rows: comarcalExistents } = await client.query<{ font_id: string }>(
        'SELECT font_id FROM esdeveniments WHERE font = $1',
        [FONT_COMARCAL]
      )
      const { rows: citacionsExistents } = await client.query<{ url: string }>(
        "SELECT url FROM esdeveniments_fonts WHERE url LIKE 'https://turisme.pallarssobira.cat/%'"
      )
      const fontIdsConeguts = new Set(comarcalExistents.map((r) => r.font_id))
      const urlsJaCitades = new Set(citacionsExistents.map((r) => r.url))

      const comarcals = await baixaComarcal(fontIdsConeguts, urlsJaCitades)
      console.log(
        `  · Comarcal (MEC): ${comarcals.length} esdeveniments nous (${fontIdsConeguts.size + urlsJaCitades.size} ja coneguts, no recomprovats)`
      )

      let repetits = 0
      let nousComarcals = 0
      const nous: PendentClassificar[] = []
      for (const ev of comarcals) {
        if ((await desaContrastat(client, ev, FONT_MUNICIPAL, nous)) === 'repetit') repetits++
        else nousComarcals++
      }
      await client.query('COMMIT')
      pendents.push(...nous)
      console.log(
        `  ✓ ${nousComarcals} comarcals nous desats, ${repetits} repetits amb un municipal`
      )
    } catch (err) {
      await client.query('ROLLBACK')
      console.error(`  ✗ Comarcal: ${(err as Error).message}`)
    }

    // 3. Hores dels comarcals desats en execucions anteriors.
    try {
      console.log(`  ✓ ${await completaHoresComarcals(client)} comarcals amb l'hora completada`)
    } catch (err) {
      console.error(`  ✗ Hores comarcals: ${(err as Error).message}`)
    }
  } finally {
    client.release()
  }
  await avisaPendents('Agenda Pallars Sobirà', pendents)
}

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
