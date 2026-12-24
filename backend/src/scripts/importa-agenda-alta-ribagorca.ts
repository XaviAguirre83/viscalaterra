// Importa l'agenda de Turisme Alta Ribagorça (turismealtaribagorca.cat) cap a la
// taula `esdeveniments`.
//
// La pàgina no exposa una API pública: el llistat es carrega amb una crida AJAX
// interna del plugin EventPrime (admin-ajax.php, action 'ep_get_calendar_event'),
// amb un nonce i la configuració del calendari que viuen a l'HTML de la pàgina
// (objecte 'em_front_event_object') — mateix patró que l'EventON de Torisme Val
// d'Aran, però amb un altre plugin. És un mecanisme intern, no un contracte
// estable.
//
// A diferència de Val d'Aran, el llistat AJAX no porta mai el municipi (els camps
// 'address'/'venue_name' venen sempre buits). En canvi, la pàgina de detall de
// cada esdeveniment sí porta, amagat a l'HTML dins d'un camp ACF de Google Maps
// ('ltw_event_localitzacio'), l'adreça i les coordenades. Resolem el municipi amb
// un point-in-polygon contra `municipis.geom` — provat sobre els 104 esdeveniments
// més difícils (sense cap pista al títol): present al 100%, només 1 cas cau a
// nivell de comarca genèrica ("Alta Ribagorça" sencera, sense adreça concreta) i
// es descarta en comptes d'assignar-lo a l'atzar. Detall de la investigació:
// document «Agenda — fonts i troballes».
//
// Cost: una petició extra per esdeveniment per resoldre'n el municipi, només la
// primera vegada (si ja té municipi_codi a la BD, no es torna a demanar).
//
// Idempotent per event_id d'EventPrime (UNIQUE (font, font_id) a `esdeveniments`).
// No esborra res: els esdeveniments passats es queden (la consulta de l'Agenda
// els filtrarà per data, no aquest importador).
//
// Ús:  npm run importa-agenda-alta-ribagorca

import { classificaAgenda, desaSubtemes } from './classifica-agenda'
import { horaDe, netejaHores } from './hores'
import { avisaPendents, type PendentClassificar } from './notifica-telegram'
import { pool } from '../db'
import { fetchAmbReintents } from './xarxa'

const FONT = 'agenda-alta-ribagorca'
const FONT_NOM = 'Agenda Alta Ribagorça (Turisme Alta Ribagorça)'
const AGENDA_URL = 'https://www.turismealtaribagorca.cat/agenda/'
const AJAX_URL = 'https://www.turismealtaribagorca.cat/wp-admin/admin-ajax.php'

// L'endpoint d'EventPrime no és un simple filtre per rang: una finestra que no
// coincideixi exactament amb un o més anys naturals (1 de gener – 31 de
// desembre) trunca els resultats molt per sota (provat: un rang de 14 mesos
// qualsevol en dona 35, mentre que "2026-01-01..2026-12-31" en dona 277 i
// "2027-01-01..2027-12-31" en dona 14 — la suma de dos anys naturals seguits sí
// és fiable). Per això es demana any natural a any natural, no un rang mòbil.
const ANYS_ENDAVANT = 1 // l'any actual + aquests següents

interface EventPrimeItem {
  event_id: number
  title: string
  start: string
  end: string
  start_time?: string
  end_time?: string
  event_url: string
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

function dataISO(iso: string): string {
  return iso.slice(0, 10)
}

// El nonce i la configuració de filtres per defecte viuen a l'objecte JS
// 'em_front_event_object' de l'HTML — cal rellegir-los cada cop per si el plugin
// els reassigna.
async function baixaConfigCalendari(): Promise<{ nonce: string; eventAttributes: string }> {
  const res = await fetchAmbReintents(AGENDA_URL)
  if (!res.ok) throw new Error(`Error ${res.status} baixant la pàgina de l'agenda`)
  const html = await res.text()
  const nonce = html.match(/em_front_event_object\s*=\s*\{"_nonce":"([a-f0-9]+)"/)?.[1]
  const eventAttributes = html.match(/"event_attributes":(\{[^}]*\})/)?.[1]
  if (!nonce || !eventAttributes) {
    throw new Error(
      "No s'ha trobat la configuració d'EventPrime a la pàgina (potser ha canviat el tema o el plugin)"
    )
  }
  return { nonce, eventAttributes }
}

async function baixaEsdevenimentsDunAny(
  any: number,
  nonce: string,
  eventAttributes: string
): Promise<EventPrimeItem[]> {
  const cos = new URLSearchParams({
    action: 'ep_get_calendar_event',
    security: nonce,
    start: `${any}-01-01`,
    end: `${any}-12-31`,
    args: eventAttributes,
    search_param: '',
  })
  const res = await fetchAmbReintents(AJAX_URL, 3, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cos.toString(),
  })
  if (!res.ok) throw new Error(`Error ${res.status} cridant l'agenda de Turisme Alta Ribagorça`)
  const dades = (await res.json()) as { success?: boolean; data?: EventPrimeItem[] }
  if (!dades.data) throw new Error("Resposta inesperada de l'agenda (sense llista d'esdeveniments)")
  return dades.data
}

async function baixaEsdeveniments(
  nonce: string,
  eventAttributes: string
): Promise<EventPrimeItem[]> {
  const anyActual = new Date().getFullYear()
  const anys = Array.from({ length: ANYS_ENDAVANT + 1 }, (_, i) => anyActual + i)
  const vistos = new Map<number, EventPrimeItem>()
  for (const any of anys) {
    const items = await baixaEsdevenimentsDunAny(any, nonce, eventAttributes)
    for (const item of items) vistos.set(item.event_id, item)
  }
  return [...vistos.values()]
}

interface Localitzacio {
  address?: string
  name?: string
  city?: string
  lat: number
  lng: number
}

// La pàgina de detall de cada esdeveniment porta, amagat dins un bloc de dades
// de la pàgina (camp ACF de Google Maps), l'adreça i les coordenades. Quan
// l'adreça és la comarca sencera ("Alta Ribagorça") no hi ha prou precisió per
// triar municipi: millor no assignar-ne cap que assignar-ne un a l'atzar.
async function baixaLocalitzacio(eventUrl: string): Promise<Localitzacio | null> {
  const res = await fetchAmbReintents(eventUrl)
  if (!res.ok) return null
  const html = await res.text()
  const match = html.match(/"ltw_event_localitzacio":(\{[^}]*\})/)
  if (!match) return null
  let loc: Localitzacio
  try {
    loc = JSON.parse(match[1]) as Localitzacio
  } catch {
    return null
  }
  if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) return null
  const etiqueta = loc.name ?? loc.city ?? loc.address ?? ''
  if (/^Alta Ribagor[çc]a\b/i.test(etiqueta.trim())) return null
  return loc
}

async function municipiPerPunt(lat: number, lng: number): Promise<string | null> {
  const { rows } = await pool.query<{ codi: string }>(
    `SELECT codi FROM municipis
     WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326))
     LIMIT 1`,
    [lng, lat]
  )
  return rows[0]?.codi ?? null
}

function espera(ms: number): Promise<void> {
  return new Promise((resol) => setTimeout(resol, ms))
}

async function main() {
  console.log("Baixant l'agenda de Turisme Alta Ribagorça…")
  const { nonce, eventAttributes } = await baixaConfigCalendari()
  const items = await baixaEsdeveniments(nonce, eventAttributes)
  console.log(`  ✓ ${items.length} esdeveniments rebuts`)

  const pendents: PendentClassificar[] = []
  const client = await pool.connect()
  try {
    const { rows: existents } = await client.query<{
      titol: string
      font_id: string
      municipi_codi: string | null
    }>('SELECT titol, font_id, municipi_codi FROM esdeveniments WHERE font = $1', [FONT])
    const municipiConegut = new Map(existents.map((r) => [r.font_id, r.municipi_codi]))
    // Les ocurrències repetides d'un esdeveniment recurrent (p. ex. "Visites a la
    // Formatgeria de Taüll" cada setmana) són posts diferents a EventPrime, però
    // només el post "canònic" porta el camp de localització — els altres el
    // tenen buit. Com que és la mateixa activitat al mateix lloc, un cop resolta
    // una ocurrència s'assigna el mateix municipi a la resta pel seu títol.
    const municipiPerTitol = new Map(
      existents.filter((r) => r.municipi_codi).map((r) => [r.titol, r.municipi_codi as string])
    )

    await client.query('BEGIN')
    let desats = 0
    let resoltsPerPunt = 0
    let resoltsPerTitol = 0
    let senseMunicipi = 0
    for (const item of items) {
      const titol = decodeEntitats(item.title).replace(/\s+/g, ' ').trim()
      const fontId = String(item.event_id)

      let municipiCodi = municipiConegut.get(fontId) ?? null
      if (!municipiCodi) {
        const loc = await baixaLocalitzacio(item.event_url)
        if (loc) municipiCodi = await municipiPerPunt(loc.lat, loc.lng)
        if (municipiCodi) {
          resoltsPerPunt++
          municipiPerTitol.set(titol, municipiCodi)
        } else if (municipiPerTitol.has(titol)) {
          municipiCodi = municipiPerTitol.get(titol) ?? null
          resoltsPerTitol++
        }
        await espera(200)
      }
      if (!municipiCodi) senseMunicipi++

      const hores = netejaHores(
        horaDe(item.start_time),
        horaDe(item.end_time),
        dataISO(item.start) === dataISO(item.end)
      )
      const { rows } = await client.query<{ id: number; nou: boolean }>(
        `INSERT INTO esdeveniments
           (titol, data_inici, data_fi, municipi_codi, font, font_id, font_nom, font_url,
            hora_inici, hora_fi)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (font, font_id) DO UPDATE SET
           titol = EXCLUDED.titol, data_inici = EXCLUDED.data_inici, data_fi = EXCLUDED.data_fi,
           municipi_codi = COALESCE(esdeveniments.municipi_codi, EXCLUDED.municipi_codi),
           font_url = EXCLUDED.font_url, hora_inici = EXCLUDED.hora_inici,
           hora_fi = EXCLUDED.hora_fi, actualitzat_at = now()
         RETURNING id, (xmax = 0) AS nou`,
        [
          titol,
          dataISO(item.start),
          dataISO(item.end),
          municipiCodi,
          FONT,
          fontId,
          FONT_NOM,
          item.event_url,
          hores.horaInici,
          hores.horaFi,
        ]
      )
      // Classifica sempre per Què? (norma, 22-dic-2026): vegeu classifica-agenda.ts.
      const id = rows[0]?.id
      const codis = classificaAgenda(titol)
      if (id) await desaSubtemes(client, id, codis)
      if (id && rows[0]?.nou && codis.length === 0)
        pendents.push({ id, titol, url: item.event_url })
      desats++
    }
    await client.query('COMMIT')
    console.log(
      `  ✓ ${desats} esdeveniments desats (${resoltsPerPunt} resolts per geolocalització, ${resoltsPerTitol} per títol germà, ${senseMunicipi} sense municipi)`
    )
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
  await avisaPendents('Agenda Alta Ribagorça', pendents)
}

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
