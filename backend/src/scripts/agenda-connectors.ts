// Connectors d'agenda per plataforma, comuns a les comarques. Els feeds de Plone
// són a agenda-comu.ts.
//
//  - The Events Calendar (WordPress): REST `tribe/events/v1`.
//  - EventON (WordPress): la crida interna que omple el calendari de la pàgina.
//  - Modern Events Calendar (WordPress): la crida interna que canvia de mes.
//  - JSON-LD `Event`: fitxes i llistats.
//  - Generalitat: Agenda Cultural de Catalunya (dades obertes).
//  - Webs municipals de la Diputació de Tarragona, en les dues versions: la
//    vella (`/agenda` amb filtre de dates) i la nova (un llistat per categoria).
//  - Webs municipals de la Diputació de Girona (WordPress): la categoria «Agenda».

import {
  decodeEntitats,
  esRecinte,
  espera,
  netejaTitol,
  UA_NAVEGADOR,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import type { Acte } from './acte'
import { datesProperes, type DataText } from './dates-catala'
import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores, type Hores } from './hores'
import { fetchAmbReintents } from './xarxa'

export const NAVEGADOR = { headers: { 'User-Agent': UA_NAVEGADOR } }

// «Ajuntament d'Arbolí», «Ajuntament de la Febró».
export const nomAjuntament = (municipi: string) =>
  /^els? /.test(municipi)
    ? `Ajuntament d${municipi}`
    : /^h?[aeiouàèéíòóú]/i.test(municipi)
      ? `Ajuntament d'${municipi}`
      : `Ajuntament de ${municipi}`

export async function baixaText(url: string, init?: RequestInit): Promise<string> {
  const res = await fetchAmbReintents(url, 3, init)
  if (!res.ok) throw new Error(`Error ${res.status} baixant ${url}`)
  return res.text()
}

// Una fitxa que falla no ha de fer perdre la resta de la font.
export async function baixaFitxa(url: string): Promise<string | null> {
  try {
    return await baixaText(url, NAVEGADOR)
  } catch (err) {
    console.warn(`  · no s'ha pogut llegir ${url}: ${(err as Error).message}`)
    return null
  } finally {
    await espera(150)
  }
}

export const textPla = (html: string) =>
  netejaTitol(html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' '))

// El text d'una fitxa, sense el codi que hi pugui haver.
export const textNet = (html: string) =>
  textPla(html.replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, ' '))

// Hi ha Plone que no posen el lloc al calendari, però sí a la fitxa.
export async function llocsDeLaFitxa(actes: EsdevenimentCru[]): Promise<EsdevenimentCru[]> {
  const resultats: EsdevenimentCru[] = []
  for (const a of actes) {
    if (a.lloc) {
      resultats.push(a)
      continue
    }
    const fitxa = (await baixaFitxa(a.fontUrl)) ?? ''
    const lloc = textPla(
      /class="event-location[^"]*">([\s\S]*?)<\/li>/.exec(fitxa)?.[1] ?? ''
    ).replace(/^(?:lloc|ubicaci[oó]):? */i, '')
    const text = /<h1 class="documentFirstHeading">[\s\S]*?(?=<div id="viewlet-below-content-body")/
    resultats.push({ ...a, lloc: lloc || null, text: textNet(text.exec(fitxa)?.[0] ?? '') || null })
  }
  return resultats
}

export function unAnyDespres(avui: string): string {
  return `${Number(avui.slice(0, 4)) + 1}${avui.slice(4)}`
}

// --------------------------------------------------------------------------
// The Events Calendar

export interface LlocTribe {
  venue?: string
  city?: string
}

export interface FontTribe {
  base: string
  font: string
  fontNom: string
  // Prefix del font_id: diferent per a cada web que comparteixi `font`.
  prefix?: string
  // null: sense municipi segur; undefined: és fora de la comarca i no es desa.
  municipi: (lloc: LlocTribe, organitzador: string) => string | null | undefined
  // Només els que comencen abans d'aquest dia: hi ha calendaris amb classes a més d'un any vista.
  abansDe?: string
  // Per a la web que no fa cas de `ends_after` i els dona tots: només els que comencen des d'aquest dia.
  desDe?: string
  // Quins es queden, segons el títol i les categories. Sense, tots.
  vol?: (titol: string, categories: string[]) => boolean
}

interface ActeTribe {
  id: number
  title: string
  url: string
  start_date: string
  end_date: string
  all_day: boolean
  venue: LlocTribe | []
  organizer?: { organizer?: string }[]
  categories?: { slug: string }[]
  description?: string
  image?: { url?: string } | false
}

// L'id d'una repetició no és el d'una entrada, sinó un de provisional a partir de
// 10 milions: s'identifica pel final de l'enllaç («mercat-setmanal/2027-01-03»).
const idTribe = (a: ActeTribe) =>
  a.id < 10_000_000 ? a.id : new URL(a.url).pathname.split('/').filter(Boolean).slice(1).join('-')

// El cartell és la imatge de l'acte o, si no en té, la primera del text.
const cartellTribe = (a: ActeTribe) =>
  (a.image && a.image.url) || (/<img[^>]* src="([^"]+)"/.exec(a.description ?? '')?.[1] ?? null)

export async function baixaTribe(f: FontTribe, avui: string): Promise<EsdevenimentCru[]> {
  const resultats: EsdevenimentCru[] = []
  // `ends_after` compta des de l'endemà: amb la data d'avui es perdrien els d'avui.
  const ahir = new Date(Date.parse(avui) - 86_400_000).toISOString().slice(0, 10)
  let url: string | undefined =
    `${f.base}/wp-json/tribe/events/v1/events?per_page=50&ends_after=${ahir}` +
    (f.abansDe ? `&starts_before=${f.abansDe}` : '') +
    (f.desDe ? `&start_date=${f.desDe}` : '')
  while (url) {
    const dades = JSON.parse(await baixaText(url)) as {
      events: ActeTribe[]
      next_rest_url?: string
    }
    for (const a of dades.events) {
      const lloc: LlocTribe = Array.isArray(a.venue) ? {} : a.venue
      const organitzador = (a.organizer ?? []).map((o) => o.organizer ?? '').join(', ')
      const municipiCodi = f.municipi(lloc, netejaTitol(organitzador))
      if (municipiCodi === undefined) continue
      const categories = (a.categories ?? []).map((c) => c.slug)
      if (f.vol && !f.vol(netejaTitol(a.title), categories)) continue
      const dataInici = a.start_date.slice(0, 10)
      const dataFi = a.end_date.slice(0, 10)
      resultats.push({
        titol: netejaTitol(a.title),
        dataInici,
        dataFi,
        ...netejaHores(
          a.all_day ? null : horaDe(a.start_date),
          a.all_day ? null : horaDe(a.end_date),
          dataInici === dataFi
        ),
        lloc: lloc.venue ? netejaTitol(lloc.venue) : null,
        municipiCodi,
        font: f.font,
        fontId: `${f.prefix ?? 'tec'}-${idTribe(a)}`,
        fontNom: f.fontNom,
        fontUrl: a.url,
        cartell: cartellTribe(a),
        text: textNet(a.description ?? ''),
      })
    }
    url = dades.next_rest_url
  }
  return resultats
}

// --------------------------------------------------------------------------
// EventON. El calendari es carrega amb una crida interna, amb la configuració que porta la pàgina.
// Les hores no hi són de fiar: en una data repetida van en UTC i en la resta, en hora local.

const DIES_ENDAVANT = 400

interface DataEventOn {
  event_id: number
  // Número de la data, si l'acte es repeteix.
  ri?: number | string
  event_title: string
  event_start_unix: string | number
  event_end_unix: string | number
  event_pmv?: { _thumbnail_id?: string[] }
}

export interface FitxaEventOn {
  id: number
  titol: string
  // De la primera data que encara no ha passat a l'última.
  dataInici: string
  dataFi: string
  dates: { dataInici: string; dataFi: string; ri: number }[]
  imatge: string | null
}

async function datesEventOn(pagina: string): Promise<DataEventOn[]> {
  const html = await baixaText(pagina)
  const calendari = /<div id='(evcal_calendar_\d+)'/.exec(html)?.[1]
  const global = /id='evo_global_data' data-d='([^']*)'/.exec(html)?.[1]
  const opcions = /class='evo_cal_data'\s+data-sc='([^']*)'/.exec(html)?.[1]
  if (!calendari || !global || !opcions) throw new Error('no hi ha la configuració del calendari')
  const cos = new URLSearchParams({ action: 'eventon_init_load', global: decodeEntitats(global) })
  // Hi ha webs que només responen amb aquest codi.
  const nonce = /"n":"([0-9a-f]+)"/.exec(html)?.[1]
  if (nonce) cos.append('nonce', nonce)
  // Camp per camp: com a text sencer el plugin ignora fins quan es demana.
  for (const [clau, valor] of Object.entries({
    ...(JSON.parse(decodeEntitats(opcions)) as Record<string, unknown>),
    focus_end_date_range: Math.floor(Date.now() / 1000) + DIES_ENDAVANT * 86_400,
  }))
    cos.append(`cals[${calendari}][sc][${clau}]`, String(valor))
  const resposta = JSON.parse(
    await baixaText(new URL('/wp-admin/admin-ajax.php', pagina).href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: cos.toString(),
    })
  ) as { cals?: Record<string, { json?: DataEventOn[] }> }
  const dates = resposta.cals?.[calendari]?.json
  if (!dates) throw new Error('el calendari no torna cap llista')
  return dates
}

// Identificador de la imatge → la seva adreça.
export async function adrecesDImatges(web: string, ids: string[]): Promise<Map<string, string>> {
  const adreces = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 100) {
    const include = ids.slice(i, i + 100).join(',')
    const imatges = JSON.parse(
      await baixaText(
        `${web}/wp-json/wp/v2/media?include=${include}&per_page=100&_fields=id,source_url`
      )
    ) as { id: number; source_url: string }[]
    for (const { id, source_url } of imatges) adreces.set(String(id), source_url)
  }
  return adreces
}

export async function baixaEventOn(pagina: string, avui: string): Promise<FitxaEventOn[]> {
  const web = new URL(pagina).origin
  const dia = (segons: string | number) =>
    new Date(Number(segons) * 1000).toISOString().slice(0, 10)
  const perActe = new Map<number, DataEventOn[]>()
  for (const d of await datesEventOn(pagina)) {
    if (dia(d.event_end_unix) < avui) continue
    perActe.set(d.event_id, [...(perActe.get(d.event_id) ?? []), d])
  }
  const imatge = ([d]: DataEventOn[]) => {
    const id = d?.event_pmv?._thumbnail_id?.[0]
    return id && Number(id) > 0 ? id : null
  }
  const ids = [...perActe.values()].flatMap((dates) => imatge(dates) ?? [])
  const adreces = await adrecesDImatges(web, [...new Set(ids)])
  return [...perActe].map(([id, crues]) => {
    const dates = crues.map((d) => ({
      dataInici: dia(d.event_start_unix),
      dataFi: dia(d.event_end_unix),
      ri: Number(d.ri ?? 0),
    }))
    const idImatge = imatge(crues)
    return {
      id,
      titol: netejaTitol(crues[0]!.event_title),
      dataInici: dates.map((d) => d.dataInici).sort()[0]!,
      dataFi: dates
        .map((d) => d.dataFi)
        .sort()
        .at(-1)!,
      dates,
      imatge: idImatge && (adreces.get(idImatge) ?? `${web}/?attachment_id=${idImatge}`),
    }
  })
}

// --------------------------------------------------------------------------
// Modern Events Calendar (WordPress). Ni el llistat REST ni la fitxa no diuen tots els dies d'un acte
// que en dura més d'un: només surten al calendari, que es demana mes a mes.

export interface FitxaMec {
  id: string
  titol: string
  dataInici: string
  dataFi: string
}

const MESOS_MEC = 12
// Si no es diu res, el calendari només torna 12 actes per dia.
const LIMIT_MEC = `${encodeURIComponent('atts[sk-options][monthly_view][limit]')}=200`

// Un bloc per dia, amb els seus actes.
async function diesMec(pagina: string, avui: string) {
  // Sense la configuració de la pàgina (`atts`, ja codificada), el calendari torna buit.
  const atts = /atts:\s*"([^"]+)"/.exec(await baixaText(pagina))?.[1]
  if (!atts) throw new Error('no hi ha la configuració del calendari')
  const [any, mes] = [Number(avui.slice(0, 4)), Number(avui.slice(5, 7))]
  const dies: { data: string; bloc: string }[] = []
  let darrerMes = ''
  for (let i = 0; i < MESOS_MEC; i++) {
    darrerMes = new Date(Date.UTC(any, mes - 1 + i, 1)).toISOString().slice(0, 7)
    const [a, m] = darrerMes.split('-')
    const resposta = JSON.parse(
      await baixaText(`${new URL(pagina).origin}/wp-admin/admin-ajax.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `action=mec_monthly_view_load_month&mec_year=${a}&mec_month=${m}&${atts}&${LIMIT_MEC}`,
      })
    ) as { month?: string }
    if (!resposta.month) throw new Error('el calendari no torna cap mes')
    for (const bloc of resposta.month.split('class="mec-calendar-events-sec"').slice(1)) {
      const data = /data-mec-cell="(\d{4})(\d{2})(\d{2})"/.exec(bloc)?.slice(1).join('-')
      if (!data) throw new Error('un dia del calendari no diu la data')
      dies.push({ data, bloc })
    }
  }
  return { dies, darrerMes }
}

export async function baixaMec(pagina: string, avui: string): Promise<FitxaMec[]> {
  const { dies: calendari, darrerMes } = await diesMec(pagina, avui)
  const any = Number(avui.slice(0, 4))
  const perActe = new Map<string, { titol: string; dies: string[] }>()
  for (const { data, bloc } of calendari) {
    for (const [, id = '', titol = ''] of bloc.matchAll(
      /data-event-id="(\d+)"[^>]*>([\s\S]*?)<\/a>/g
    )) {
      const acte = perActe.get(id) ?? { titol: netejaTitol(textPla(titol)), dies: [] }
      acte.dies.push(data)
      perActe.set(id, acte)
    }
  }
  if (!perActe.size) throw new Error('cap acte al calendari (ha canviat la pàgina?)')
  return [...perActe].map(([id, { titol, dies }]) => {
    dies.sort()
    const fi = dies.at(-1)!
    return {
      id,
      titol,
      dataInici: dies[0]!,
      // Un curs de cada setmana arriba fins a l'últim mes demanat: amb la fi de debò, la data
      // canviaria cada mes i s'hauria de tornar a llegir.
      dataFi: fi.slice(0, 7) >= darrerMes ? `${any + 1}-12-31` : fi,
    }
  })
}

// Hi ha calendaris que a cada targeta porten també l'hora i, al JSON-LD, el recinte, l'adreça i el
// cartell: una sessió per dia i acte.
export interface SessioMec extends Hores {
  id: string
  titol: string
  data: string
  lloc: string | null
  adreca: string
  url: string
  cartell: string | null
}

export async function baixaSessionsMec(pagina: string, avui: string): Promise<SessioMec[]> {
  const { dies } = await diesMec(pagina, avui)
  const sessions = new Map<string, SessioMec>()
  for (const { data, bloc } of dies) {
    // Els mesos porten també els dies dels costats: cada sessió, una sola vegada.
    for (const tros of bloc.split(/(?=<script[^>]*application\/ld\+json)/).slice(1)) {
      const enllac = /data-event-id="(\d+)" href="([^"?]+)[^>]*>([\s\S]*?)<\/a>/.exec(tros)
      if (!enllac) continue
      const [, id = '', url = '', titol = ''] = enllac
      const ld = eventsLd(tros)[0]
      const adreca = ld?.location?.address
      const [inici = null, fi = null] = [
        ...(/mec-event-time[\s\S]*?<\/div>/.exec(tros)?.[0].matchAll(/\d{1,2}:\d{2}/g) ?? []),
      ].map(([hora]) => horaDe(hora.padStart(5, '0')))
      sessions.set(`${id}-${data}`, {
        id,
        titol: textPla(titol),
        data,
        ...netejaHores(inici, fi, true),
        lloc: netejaTitol(ld?.location?.name ?? '') || null,
        adreca: typeof adreca === 'string' ? netejaTitol(adreca) : '',
        url,
        cartell: ld?.image || null,
      })
    }
  }
  if (!sessions.size) throw new Error('cap acte al calendari (ha canviat la pàgina?)')
  return [...sessions.values()]
}

// Les webs que no fan servir la vista per mesos responen igualment si se'ls demana sense configuració: la llista
// del costat porta l'hora i el recinte de cada acte.
const MESOS_CALENDARI = 4

export async function baixaCalendariMec(
  web: string,
  avui: string
): Promise<Omit<SessioMec, 'adreca' | 'cartell'>[]> {
  const sessions = new Map<string, Omit<SessioMec, 'adreca' | 'cartell'>>()
  for (let i = 0; i < MESOS_CALENDARI; i++) {
    const mes = new Date(Date.UTC(Number(avui.slice(0, 4)), Number(avui.slice(5, 7)) - 1 + i, 1))
    const [any, numMes] = mes.toISOString().split('-')
    const { events_side = '' } = JSON.parse(
      await baixaText(`${web}/wp-admin/admin-ajax.php`, {
        method: 'POST',
        headers: { ...NAVEGADOR.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `action=mec_monthly_view_load_month&mec_year=${any}&mec_month=${numMes}`,
      })
    ) as { events_side?: string }
    for (const bloc of events_side.split('class="mec-calendar-events-sec"').slice(1)) {
      const data = /data-mec-cell="(\d{4})(\d{2})(\d{2})"/.exec(bloc)?.slice(1).join('-')
      for (const tros of bloc.split('<article class="mec-event-article').slice(1)) {
        const [, id, url = '', titol = ''] =
          /data-event-id="(\d+)" href="([^"?]+)[^>]*>([\s\S]*?)<\/a>/.exec(tros) ?? []
        if (!data || !id) continue
        const [inici = null, fi = null] = [
          ...(/mec-event-time[\s\S]*?<\/div>/.exec(tros)?.[0].matchAll(/\d{1,2}:\d{2}/g) ?? []),
        ].map(([hora]) => horaDe(hora.padStart(5, '0')))
        const lloc = /class="mec-event-loc-place"[^>]*>([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? ''
        sessions.set(`${id}-${data}`, {
          id,
          titol: textPla(titol),
          data,
          ...netejaHores(inici, fi, true),
          lloc: textPla(lloc) || null,
          url,
        })
      }
    }
  }
  if (!sessions.size) throw new Error('cap acte al calendari (ha canviat la pàgina?)')
  return [...sessions.values()]
}

// --------------------------------------------------------------------------
// JSON-LD

export interface EventLd {
  '@type'?: string
  name?: string
  startDate?: string
  endDate?: string
  url?: string
  description?: string
  image?: string
  location?: { name?: string; address?: string | { addressLocality?: string } }
}

export function eventsLd(html: string): EventLd[] {
  const events: EventLd[] = []
  for (const [, bloc = ''] of html.matchAll(
    /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g
  )) {
    try {
      // Hi ha webs que deixen salts de línia dins dels textos, que JSON no admet.
      const dades = JSON.parse(bloc.replace(/\p{Cc}+/gu, ' ')) as EventLd | EventLd[]
      events.push(...[dades].flat().filter((d) => d['@type'] === 'Event'))
    } catch {
      // Un JSON-LD mal format: es prova el següent.
    }
  }
  return events
}

// --------------------------------------------------------------------------
// Generalitat (Agenda Cultural de Catalunya)

const GENERALITAT = 'https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json'

interface ActeGeneralitat {
  codi: string
  denominaci: string
  data_inici: string
  data_fi: string
  horari?: string
  espai?: string
  comarca_i_municipi: string
}

// `horari` és text lliure: només val quan és una sola hora («20 h»).
function horaGeneralitat(horari = ''): string | null {
  const m = /^\s*(?:a (?:partir de )?les )?(\d{1,2})(?:[.:](\d{2}))?\s*h\.?(?:\s+durada.*)?$/i.exec(
    horari
  )
  return m ? horaDe(`${(m[1] ?? '').padStart(2, '0')}:${m[2] ?? '00'}`) : null
}

export async function baixaGeneralitat(o: {
  // Com surt a `comarca_i_municipi`: «pallars-jussa».
  comarca: string
  font: string
  avui: string
  municipiDe: (text: string) => string | null
}): Promise<EsdevenimentCru[]> {
  const consulta = new URLSearchParams({
    $where: `data_fi >= '${o.avui}' AND comarca_i_municipi like '%/${o.comarca}/%'`,
    $limit: '500',
  })
  const actes = JSON.parse(await baixaText(`${GENERALITAT}?${consulta}`)) as ActeGeneralitat[]
  return actes.map((a) => {
    const lloc = a.espai ? netejaTitol(a.espai) : null
    return {
      titol: netejaTitol(a.denominaci),
      dataInici: a.data_inici.slice(0, 10),
      dataFi: a.data_fi.slice(0, 10),
      horaInici: horaGeneralitat(a.horari),
      horaFi: null,
      lloc,
      municipiCodi:
        o.municipiDe(a.comarca_i_municipi.split('/').pop() ?? '') ?? o.municipiDe(lloc ?? ''),
      font: o.font,
      fontId: `gencat-${a.codi}`,
      fontNom: 'Agenda Cultural de Catalunya (Generalitat)',
      fontUrl: `https://agenda.cultura.gencat.cat/ca/activitat.html/${a.codi}`,
    }
  })
}

// --------------------------------------------------------------------------
// Diputació de Tarragona, versió vella. Cada fila del llistat porta el títol i
// «20/3/2027 16:45h - 22/3/2027 19:00h» (l'hora i el final són opcionals). Sense
// el filtre de dates només surten els actes del moment.

export async function baixaDiputacio(
  m: MunicipiPlone,
  font: string,
  avui: string
): Promise<EsdevenimentCru[]> {
  const diaMes = (iso: string) => iso.split('-').reverse().join('/')
  const iso = (dia = '', mes = '', any = '') =>
    `${any}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
  const hora = (valor?: string) => (valor ? horaDe(valor.padStart(5, '0')) : null)
  const resultats: EsdevenimentCru[] = []
  for (let pagina = 0; pagina < 20; pagina++) {
    const consulta = new URLSearchParams({
      'date[value][date]': diaMes(avui),
      'date_filter_1[value][date]': diaMes(unAnyDespres(avui)),
      page: String(pagina),
    })
    const html = await baixaText(`${m.base}/agenda?${consulta}`, NAVEGADOR)
    if (!html.includes('view-id-agenda')) throw new Error('la pàgina d’agenda ha canviat')
    for (const [, cami = '', titol = '', info = ''] of html.matchAll(
      /<h2><a href="(\/agenda\/[^"]+)">([^<]*)<\/a><\/h2>[\s\S]*?<ul class="infoagenda">([\s\S]*?)<\/ul>/g
    )) {
      const d =
        /<b>\s*(\d+)\/(\d+)\/(\d{4})\s*<\/b>(?:\s*(\d+:\d\d)h)?(?:\s*-\s*(?:<b>\s*(\d+)\/(\d+)\/(\d{4})\s*<\/b>)?(?:\s*(\d+:\d\d)h)?)?/.exec(
          info
        )
      if (!d) continue
      const dataInici = iso(d[1], d[2], d[3])
      const dataFi = d[5] ? iso(d[5], d[6], d[7]) : dataInici
      const lloc = /<span class="lloc">([\s\S]*?)<\/span>/.exec(info)?.[1]
      resultats.push({
        titol: netejaTitol(titol),
        dataInici,
        dataFi: dataFi < dataInici ? dataInici : dataFi,
        ...netejaHores(hora(d[4]), hora(d[8]), dataFi <= dataInici),
        municipiCodi: m.codi,
        lloc: lloc ? textPla(lloc) || null : null,
        font,
        fontId: `dipta-${m.codi}-${cami.slice('/agenda/'.length)}`,
        fontNom: nomAjuntament(m.nom),
        fontUrl: `${m.base}${cami}`,
      })
    }
    if (!html.includes('pager-next')) break
  }
  return resultats
}

// --------------------------------------------------------------------------
// Diputació de Tarragona, versió nova. `/agenda` enllaça un llistat per
// categoria (o és ell mateix el llistat), del més nou al més vell; la data de
// cada acte va en UTC i el lloc, només a la fitxa.

export async function baixaDiputacioNova(
  m: MunicipiPlone,
  font: string,
  avui: string,
  cami = '/agenda'
): Promise<EsdevenimentCru[]> {
  const inici = await baixaText(`${m.base}${cami}`, NAVEGADOR)
  const categories = [
    ...inici.matchAll(/<div class="views-row"><a href="(\/[a-z/]*agenda\/[^"]+)"/g),
  ]
  // Hi ha agendes buides amb una vista que no se sap com pinta els actes.
  if (!categories.length && !inici.includes('node--type-event') && !inici.includes('view-empty')) {
    throw new Error('la pàgina d’agenda té un marcatge que no es reconeix')
  }
  const llistats = categories.length ? categories.map((c) => c[1] ?? '') : [cami]

  const resultats: EsdevenimentCru[] = []
  const vistos = new Set<string>()
  for (const llistat of llistats) {
    for (let pagina = 0; pagina < 10; pagina++) {
      const html = await baixaText(`${m.base}${llistat}?page=${pagina}`, NAVEGADOR)
      let vigents = 0
      for (const [article, id = ''] of html.matchAll(
        /<article data-history-node-id="(\d+)"[^>]*node--type-event[\s\S]*?<\/article>/g
      )) {
        const dates = [...article.matchAll(/<time datetime="([^"]+)"/g)].map((t) => t[1] ?? '')
        const [primera, ultima = primera] = dates
        const dataInici = diaDesDeUtc(primera)
        const dataFi = diaDesDeUtc(ultima)
        if (!dataInici || !dataFi || dataFi < avui) continue
        vigents++
        const titol = textPla(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(article)?.[1] ?? '')
        const ruta = /about="([^"]+)"/.exec(article)?.[1]
        if (!titol || !ruta || vistos.has(id)) continue
        vistos.add(id)
        const fitxa = await baixaText(`${m.base}${ruta}`, NAVEGADOR)
        await espera(200)
        const lloc = /field--name-field-lloc-event[\s\S]*?field__item">([\s\S]*?)<\/div>/.exec(
          fitxa
        )?.[1]
        resultats.push({
          titol,
          dataInici,
          dataFi,
          ...netejaHores(
            horaDesDeUtc(primera),
            dates.length > 1 ? horaDesDeUtc(ultima) : null,
            dataInici === dataFi
          ),
          municipiCodi: m.codi,
          lloc: lloc ? textPla(lloc) || null : null,
          font,
          fontId: `dipta-${m.codi}-${id}`,
          fontNom: nomAjuntament(m.nom),
          fontUrl: `${m.base}${ruta}`,
        })
      }
      if (vigents === 0 || !html.includes('pager__item--next')) break
    }
  }
  return resultats
}

// --------------------------------------------------------------------------
// Diputació de Girona (tema «ajuntaments_ddgi»). La categoria «Agenda» barreja
// actes i avisos: només s'agafa el que porta data, que pot ser «27/12/2026»,
// «21/12/2026 - 23/12/2026», «- 17/05/2026» o un text («Divendres, 18 de desembre a
// les 19.00h»).
// L'hora i el lloc, si hi són, van a l'extracte. Totes aquestes webs són al mateix
// servidor, que deixa de respondre si rep moltes peticions seguides.

const ESPERA_GIRONA = 5_000

type DataGirona = DataText & { iniciDesconegut?: boolean }

function datesGirona(text: string, avui: string): DataGirona[] {
  const dates = /^(?:(\d\d)\/(\d\d)\/(\d{4}))?(?:(?:^| )- (\d\d)\/(\d\d)\/(\d{4}))?$/.exec(text)
  if (!dates || !text) return datesProperes(text, avui)
  const [, dia1, mes1, any1, dia2, mes2, any2] = dates
  const dataFi = dia2 ? `${any2}-${mes2}-${dia2}` : `${any1}-${mes1}-${dia1}`
  // «- 17/05/2026»: només diu fins quan.
  if (!dia1) {
    return [{ dataInici: avui < dataFi ? avui : dataFi, dataFi, hora: null, iniciDesconegut: true }]
  }
  const dataInici = `${any1}-${mes1}-${dia1}`
  // Tot un mes sencer és el cartell del mes, no un acte.
  const mesSencer = dia1 === '01' && mes1 === mes2 && Number(dia2) >= 28
  return mesSencer || dataFi < dataInici ? [] : [{ dataInici, dataFi, hora: null }]
}

export async function baixaDiputacioGirona(
  m: MunicipiPlone,
  font: string,
  avui: string,
  cami = '/agenda/'
): Promise<Acte[]> {
  const html = await baixaText(`${m.base}${cami}`, NAVEGADOR).finally(() => espera(ESPERA_GIRONA))
  if (!html.includes('ajuntaments_ddgi')) throw new Error('la web ha canviat de plataforma')
  const resultats: Acte[] = []
  for (const fitxa of html.split(/(?=<(?:article|li) id="post-\d)/).slice(1)) {
    const id = /id="post-(\d+)"/.exec(fitxa)?.[1]
    const [, url, brut = ''] =
      /<h[23][^>]*>\s*<a href="?([^\s">]+)"?[^>]*>([\s\S]*?)<\/a>/.exec(fitxa) ?? []
    const quan = /<(?:span class="post_date"|h6)>([\s\S]*?)<\/(?:span|h6)>/.exec(fitxa)?.[1]
    if (!id || !url || !quan) continue
    const titol = textPla(brut)
    const extracte = textPla(/<p\b[^>]*>([\s\S]*?)<\/p>/.exec(fitxa)?.[1] ?? '')
    const hores = new Set(
      [...extracte.matchAll(/(?<!fins )\b(?:hora:?|a les) (\d{1,2})(?:[.:](\d\d))? ?h\b/gi)].map(
        ([, h = '', min = '00']) => horaDe(`${h.padStart(2, '0')}:${min}`)
      )
    )
    const [unica = null] = hores.size === 1 ? hores : []
    const lloc =
      /(?:\blloc:|📍)\s*(?:als? |a les |a la |a l['’])?([^.!|[\p{Extended_Pictographic}]+)/iu
        .exec(extracte)?.[1]
        ?.trim()
    const dates = datesGirona(textPla(quan), avui)
    dates.forEach((d, i) => {
      resultats.push({
        // «Quina a Das 29/12/26»: la data del final sobra.
        titol: titol.replace(/[\s-]*\b\d{1,2}[./]\d{1,2}[./]\d{2,4}$/, ''),
        dataInici: d.dataInici,
        dataFi: d.dataFi,
        ...netejaHores(d.dataInici === d.dataFi ? (d.hora ?? unica) : null, null, true),
        lloc: lloc && esRecinte(lloc) ? lloc : null,
        municipiCodi: m.codi,
        font,
        fontId: `ddgi-${m.codi}-${id}${i > 0 ? `-${i + 1}` : ''}`,
        fontNom: nomAjuntament(m.nom),
        fontUrl: i > 0 ? `${url}#${d.dataInici}` : url,
        iniciDesconegut: d.iniciDesconegut,
      })
    })
  }
  return resultats
}
