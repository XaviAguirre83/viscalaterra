// Importa l'agenda setmanal de Torisme Val d'Aran (visitvaldaran.com) cap a la
// taula `esdeveniments`.
//
// La pàgina no exposa una API pública: el llistat d'activitats es carrega amb
// una crida AJAX interna del plugin EventON (admin-ajax.php, action
// 'eventon_init_load'), amb els mateixos paràmetres que fa servir el calendari
// de la pàgina — per això primer en descarreguem l'HTML, en traiem l'id del
// calendari i la seva configuració (atribut data-sc), i després fem la mateixa
// crida que faria el navegador, però amb el final del rang allargat: la pàgina
// només demana el mes en curs. És un mecanisme intern, no un contracte
// estable: si el plugin canvia de versió, caldrà revisar els patrons d'aquí.
//
// Font 100% oficial (Torisme Val d'Aran / Conselh Generau d'Aran): no demana
// certifiCAT ni revisió manual. Detall de la investigació: document «Agenda —
// fonts i troballes».
//
// Un acte que es repeteix porta el mateix event_id d'EventON a totes les dates,
// numerades amb `ri`: es desa una fila per data, amb font_id «event_id» per a la
// primera i «event_id-ri» per a les altres. Les dates sense classificar hereten
// la classificació d'una altra data de l'acte, i l'avís de Telegram és un per
// acte, no un per data.
//
// Idempotent per font_id (UNIQUE (font, font_id) a `esdeveniments`).
// Els esdeveniments passats es queden (la consulta de l'Agenda els filtra per data,
// no aquest importador): només s'esborren els de negocis privats.
//
// Ús:  npm run importa-agenda-vall-aran

import { retiraDescartats } from './agenda-comu'
import { classificaAgenda, desaSubtemes } from './classifica-agenda'
import { avisaPendents, type PendentClassificar } from './notifica-telegram'
import { pool } from '../db'
import { fetchAmbReintents } from './xarxa'

const FONT = 'agenda-vall-aran'
const FONT_NOM = "Agenda Val d'Aran (Torisme Val d'Aran)"
const AGENDA_URL = 'https://www.visitvaldaran.com/agenda-2-2-2/'
const AJAX_URL = 'https://www.visitvaldaran.com/wp-admin/admin-ajax.php'

// Dates que la font publica malament, comprovades a mà amb el cartell. Van
// aquí perquè cada importació torna a escriure la data de la font. La clau és
// el font_id.
const CORRECCIONS: Record<string, { data: string; hora: string }> = {
  // Hèsta de cap d'an (Les): la font diu 20-des 09:54; és la nit de cap d'any.
  '80581': { data: '2027-01-01', hora: '01:00' },
}

// Negocis privats que la font anuncia com un acte més: un bar musical, l'estació
// d'esquí i unes sessions de teràpia. A l'Agenda només hi van els actes públics; els
// que ja s'havien desat, es retiren. «Baqueira» sol també és el nom del poble.
const NEGOCIS_PRIVATS = /\bsaxo blu\b|\bbiogroove\b|\bbaqueira ?\/ ?beret\b/i

interface EventOnItem {
  ID: number
  event_id: number
  ri?: number | string
  event_title: string
  event_start_unix: string | number
  event_end_unix: string | number
}

// Desescapa les entitats HTML dels títols ('&#8211;', '&#039;'…). No hi ha cap
// llibreria d'entitats al backend; n'hi ha prou amb les numèriques i un grapat
// de les nomenades més comunes.
const ENTITATS_NOMENADES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
}
function decodeEntitats(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (sencer, codi: string) => {
    if (codi[0] === '#') {
      const punt =
        codi[1]?.toLowerCase() === 'x' ? parseInt(codi.slice(2), 16) : parseInt(codi.slice(1), 10)
      return Number.isFinite(punt) ? String.fromCodePoint(punt) : sencer
    }
    return ENTITATS_NOMENADES[codi.toLowerCase()] ?? sencer
  })
}

function sensAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
}

// Mapa nucli de població → municipi, segons el nomenclàtor d'entitats de
// població (Dades Obertes, tssr-jqsj), més Baqueira i Montgarri (Naut Aran).
// Era Bordeta (Arres i Vilamòs) i Pontaut (Bausen i Canejan) són de dos
// municipis i no hi són. Arres de Jos i Arres de Sus ja els troba «Arres».
const MUNICIPIS_CODI = {
  vielhaEMijaran: '252430',
  nautAran: '250254',
  esBordes: '250576',
  bausen: '250450',
  arres: '250313',
  bossost: '250595',
  canejan: '250637',
  les: '251214',
  vilamos: '252477',
}

// Paraules prou distintives per buscar-les a qualsevol punt del títol sense
// risc de fals positiu (\b...\b evita que «ARRO» caci dins «ARROS»).
const MUNICIPIS_SEGURS: [string, string][] = [
  ['VIELHA E MIJARAN', MUNICIPIS_CODI.vielhaEMijaran],
  ['VIELHA', MUNICIPIS_CODI.vielhaEMijaran],
  ['MIJARAN', MUNICIPIS_CODI.vielhaEMijaran],
  ['BETREN', MUNICIPIS_CODI.vielhaEMijaran],
  ['GAUSAC', MUNICIPIS_CODI.vielhaEMijaran],
  ['GAUSACH', MUNICIPIS_CODI.vielhaEMijaran], // variant ortogràfica vista a la font
  ['VILAC', MUNICIPIS_CODI.vielhaEMijaran],
  ['AUBERT', MUNICIPIS_CODI.vielhaEMijaran],
  ['ARROS', MUNICIPIS_CODI.vielhaEMijaran],
  ['ESCUNHAU', MUNICIPIS_CODI.vielhaEMijaran],
  ['BETLAN', MUNICIPIS_CODI.vielhaEMijaran],
  ['CASARILH', MUNICIPIS_CODI.vielhaEMijaran],
  ['CASAU', MUNICIPIS_CODI.vielhaEMijaran],
  ['MONTCORBAU', MUNICIPIS_CODI.vielhaEMijaran],
  ['NAUT ARAN', MUNICIPIS_CODI.nautAran],
  ['SALARDU', MUNICIPIS_CODI.nautAran],
  ['ARTIES', MUNICIPIS_CODI.nautAran],
  ['GESSA', MUNICIPIS_CODI.nautAran],
  ['TREDOS', MUNICIPIS_CODI.nautAran],
  ['GAROS', MUNICIPIS_CODI.nautAran],
  ['UNHA', MUNICIPIS_CODI.nautAran],
  ['BAGERGUE', MUNICIPIS_CODI.nautAran],
  ['BAQUEIRA', MUNICIPIS_CODI.nautAran],
  ['MONTGARRI', MUNICIPIS_CODI.nautAran],
  ['ES BORDES', MUNICIPIS_CODI.esBordes],
  ['BENOS', MUNICIPIS_CODI.esBordes],
  ['BEGOS', MUNICIPIS_CODI.esBordes],
  ['ARRO', MUNICIPIS_CODI.esBordes],
  ['BAUSEN', MUNICIPIS_CODI.bausen],
  ['PONT DE REI', MUNICIPIS_CODI.bausen],
  ['ARRES', MUNICIPIS_CODI.arres],
  ['BOSSOST', MUNICIPIS_CODI.bossost],
  ['CANEJAN', MUNICIPIS_CODI.canejan],
  ['TORAN', MUNICIPIS_CODI.canejan], // Sant Joan de Toran i la vall de Toran
  ['BORDIUS', MUNICIPIS_CODI.canejan],
  ['CAMPESPIN', MUNICIPIS_CODI.canejan],
  ['CASSENHAU', MUNICIPIS_CODI.canejan],
  ['PORCINGLES', MUNICIPIS_CODI.canejan],
  ['ERA MOLA', MUNICIPIS_CODI.canejan],
  ['VILAMOS', MUNICIPIS_CODI.vilamos],
]

// Paraules massa genèriques («les» article; «mont», «vila» i «pradet» noms
// comuns; «Moron» també cognom) per buscar-les lliurement: només compten quan
// són la DARRERA PARAULA del títol, que és el patró real d'aquesta font — amb
// guionet ("... – LES") o sense ("NADAU EN LES", "... DERA PURISSIMA EN LES").
const MUNICIPIS_NOMES_DARRER: [string, string][] = [
  ['LES', MUNICIPIS_CODI.les],
  ['MONT', MUNICIPIS_CODI.vielhaEMijaran],
  ['VILA', MUNICIPIS_CODI.vielhaEMijaran],
  ['MORON', MUNICIPIS_CODI.canejan],
  ['PRADET', MUNICIPIS_CODI.canejan],
]

// null = no s'ha pogut identificar el municipi amb prou confiança (millor no
// assignar-ne cap que assignar-ne un d'incorrecte).
function detectaMunicipi(titolCru: string): string | null {
  const t = sensAccents(titolCru)
  const darreraParaula = t.split(/\s+/).pop()
  if (darreraParaula) {
    const exacte = MUNICIPIS_NOMES_DARRER.find(([p]) => p === darreraParaula)
    if (exacte) return exacte[1]
  }
  const trobat = MUNICIPIS_SEGURS.find(([paraula]) => new RegExp(`\\b${paraula}\\b`).test(t))
  return trobat?.[1] ?? null
}

// L'agenda es carrega amb una crida AJAX que necessita l'id del calendari
// ("evcal_calendar_NNN") i la seva configuració (atribut data-sc, un JSON amb
// tots els filtres per defecte) — tots dos viuen a l'HTML de la pàgina, i cal
// rellegir-los cada cop per si el plugin reassigna l'id del calendari.
async function baixaConfigCalendari(): Promise<{ calId: string; global: string; sc: string }> {
  const res = await fetchAmbReintents(AGENDA_URL)
  if (!res.ok) throw new Error(`Error ${res.status} baixant la pàgina de l'agenda`)
  const html = await res.text()
  const calId = html.match(/<div id='(evcal_calendar_\d+)'/)?.[1]
  const global = html.match(/id='evo_global_data' data-d='([^']*)'/)?.[1]
  const sc = html.match(/class='evo_cal_data'\s+data-sc='([^']*)'/)?.[1]
  if (!calId || !global || !sc) {
    throw new Error(
      "No s'ha trobat la configuració del calendari EventON a la pàgina (potser ha canviat el tema o el plugin)"
    )
  }
  return { calId, global, sc }
}

// Fins on es demanen actes, comptant des d'avui.
const DIES_ENDAVANT = 400

async function baixaEsdeveniments(): Promise<EventOnItem[]> {
  const { calId, global, sc } = await baixaConfigCalendari()
  // L'inici del rang es deixa com el dona la pàgina (dia 1 del mes en curs).
  const opcions: Record<string, unknown> = {
    ...(JSON.parse(decodeEntitats(sc)) as Record<string, unknown>),
    focus_end_date_range: Math.floor(Date.now() / 1000) + DIES_ENDAVANT * 86_400,
  }
  const cos = new URLSearchParams({ action: 'eventon_init_load', global: decodeEntitats(global) })
  // Camp per camp: com a text sencer el plugin ignora el rang.
  for (const [clau, valor] of Object.entries(opcions)) {
    cos.append(`cals[${calId}][sc][${clau}]`, String(valor))
  }
  const res = await fetchAmbReintents(AJAX_URL, 3, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cos.toString(),
  })
  if (!res.ok) throw new Error(`Error ${res.status} cridant l'agenda de Torisme Val d'Aran`)
  const dades = (await res.json()) as { cals?: Record<string, { json?: EventOnItem[] }> }
  const items = dades.cals?.[calId]?.json
  if (!items) throw new Error("Resposta inesperada de l'agenda (sense llista d'esdeveniments)")
  return items
}

function dataISO(unixSegons: string | number): string {
  return new Date(Number(unixSegons) * 1000).toISOString().slice(0, 10)
}

async function main() {
  console.log("Baixant l'agenda de Torisme Val d'Aran…")
  const items = await baixaEsdeveniments()
  // La data més llunyana queda al registre: si s'atura a final de mes, el rang
  // ha deixat de funcionar.
  const fins = items.map((i) => dataISO(i.event_start_unix)).sort()
  console.log(`  ✓ ${items.length} esdeveniments rebuts (fins al ${fins.at(-1) ?? '—'})`)

  const pendents: PendentClassificar[] = []
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    let desats = 0
    let senseMunicipi = 0
    const { rows: previs } = await client.query<{ event_id: string }>(
      `SELECT DISTINCT split_part(font_id, '-', 1) AS event_id FROM esdeveniments WHERE font = $1`,
      [FONT]
    )
    const coneguts = new Set(previs.map((r) => r.event_id))
    const privats: { font: string; fontId: string }[] = []
    for (const item of items) {
      const titol = decodeEntitats(item.event_title).replace(/\s+/g, ' ').trim()
      const eventId = String(item.event_id ?? item.ID)
      const ri = Number(item.ri ?? 0)
      const fontId = ri > 0 ? `${eventId}-${ri}` : eventId
      if (NEGOCIS_PRIVATS.test(titol)) {
        privats.push({ font: FONT, fontId })
        continue
      }
      const municipiCodi = detectaMunicipi(titol)
      if (!municipiCodi) senseMunicipi++
      const url = `https://www.visitvaldaran.com/?p=${eventId}`

      const correccio = CORRECCIONS[fontId]
      const { rows } = await client.query<{ id: number; nou: boolean }>(
        `INSERT INTO esdeveniments
           (titol, data_inici, data_fi, municipi_codi, font, font_id, font_nom, font_url, hora_inici)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (font, font_id) DO UPDATE SET
           titol = EXCLUDED.titol, data_inici = EXCLUDED.data_inici, data_fi = EXCLUDED.data_fi,
           municipi_codi = EXCLUDED.municipi_codi, font_url = EXCLUDED.font_url,
           hora_inici = EXCLUDED.hora_inici, actualitzat_at = now()
         RETURNING id, (xmax = 0) AS nou`,
        [
          titol,
          correccio?.data ?? dataISO(item.event_start_unix),
          correccio?.data ?? dataISO(item.event_end_unix),
          municipiCodi,
          FONT,
          fontId,
          FONT_NOM,
          url,
          correccio?.hora ?? null,
        ]
      )
      // Classifica sempre per Què? (norma, 22-dic-2026): vegeu classifica-agenda.ts.
      const id = rows[0]?.id
      const codis = classificaAgenda(titol)
      if (id) {
        await desaSubtemes(client, id, codis)
        // Si no en té cap, agafa la d'una altra data de l'acte (també la posada a mà).
        await client.query(
          `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
           SELECT DISTINCT $1::int, s.subtema_codi
           FROM esdeveniments e
           JOIN esdeveniments_subtemes s ON s.esdeveniment_id = e.id
           WHERE e.font = $2 AND split_part(e.font_id, '-', 1) = $3
             AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes WHERE esdeveniment_id = $1::int)
           ON CONFLICT DO NOTHING`,
          [id, FONT, eventId]
        )
        if (rows[0]?.nou && codis.length === 0 && !coneguts.has(eventId))
          pendents.push({ id, titol, url })
      }
      coneguts.add(eventId)
      desats++
    }
    await retiraDescartats(client, privats)
    await client.query('COMMIT')
    console.log(
      `  ✓ ${desats} esdeveniments desats (${senseMunicipi} sense municipi identificat); ${privats.length} de negocis privats, fora`
    )
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
  await avisaPendents("Agenda Val d'Aran", pendents)
}

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
