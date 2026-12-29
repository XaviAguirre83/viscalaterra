// Les fonts de l'agenda de la Val d'Aran, per a la recollida en la taula intermèdia
// (agenda-recull.ts):
//
//  - visitvaldaran.com (Torisme): el calendari i el PDF d'activitats de la setmana. Al calendari,
//    el dia, l'hora i el lloc bons són a la imatge de cada fitxa: l'hora que dona és la de
//    publicació, i a vegades ni el dia no és bo.
//  - nautaran.org: Modern Events Calendar. Al JSON-LD l'hora hi va avançada: es llegeix la que es
//    veu a la fitxa.
//  - Ajuntaments de Bossòst i de Bausen, i Aran Notícies: iCal.
//  - vielha-mijaran.org: l'agenda és buida; només s'avisa si deixa de ser-ho.
//  - Els agregadors de sempre: Generalitat, Pirineja, femturisme i Surt de Casa.

import { baixaPlone, decodeEntitats, netejaTitol, slug, type EsdevenimentCru } from './agenda-comu'
import { baixaFemturisme, baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import { baixaFitxa, baixaGeneralitat, baixaText, eventsLd, NAVEGADOR } from './agenda-connectors'
import type { ActeRecollit, Comarca } from './agenda-recull'
import { enCatala, titolAranes } from './aranes'
import { horaDe, netejaHores } from './hores'
import { llocAran, municipiAran, pobleAran, sensePoble } from './pobles-aran'
import { baixaPdf } from './programa-pdf/pdf'
import { llegeixTorisme } from './programa-pdf/torisme-aran'

const FONT = 'agenda-vall-aran'
const TORISME = 'https://www.visitvaldaran.com'
const PAGINA = `${TORISME}/agenda-2-2-2/`

const municipiDelText = (text: string) => municipiAran(pobleAran(text) ?? '')

// --------------------------------------------------------------------------
// Torisme: el calendari és del plugin EventON i es carrega amb una crida interna, amb la
// configuració que porta la pàgina.

interface FitxaEventOn {
  event_id: number
  // Número de la data, si l'acte es repeteix.
  ri?: number | string
  event_title: string
  event_start_unix: string | number
  event_end_unix: string | number
  event_pmv?: { _thumbnail_id?: string[] }
}

const DIES_ENDAVANT = 400
const dataDeUnix = (segons: string | number) =>
  new Date(Number(segons) * 1000).toISOString().slice(0, 10)

async function fitxesDelCalendari(): Promise<FitxaEventOn[]> {
  const html = await baixaText(PAGINA)
  const calendari = /<div id='(evcal_calendar_\d+)'/.exec(html)?.[1]
  const global = /id='evo_global_data' data-d='([^']*)'/.exec(html)?.[1]
  const opcions = /class='evo_cal_data'\s+data-sc='([^']*)'/.exec(html)?.[1]
  if (!calendari || !global || !opcions) throw new Error('no hi ha la configuració del calendari')
  const cos = new URLSearchParams({ action: 'eventon_init_load', global: decodeEntitats(global) })
  // Camp per camp: com a text sencer el plugin ignora fins quan es demana.
  for (const [clau, valor] of Object.entries({
    ...(JSON.parse(decodeEntitats(opcions)) as Record<string, unknown>),
    focus_end_date_range: Math.floor(Date.now() / 1000) + DIES_ENDAVANT * 86_400,
  }))
    cos.append(`cals[${calendari}][sc][${clau}]`, String(valor))
  const resposta = JSON.parse(
    await baixaText(`${TORISME}/wp-admin/admin-ajax.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: cos.toString(),
    })
  ) as { cals?: Record<string, { json?: FitxaEventOn[] }> }
  const fitxes = resposta.cals?.[calendari]?.json
  if (!fitxes) throw new Error('el calendari no torna cap llista')
  return fitxes
}

// Identificador de la imatge → la seva adreça.
async function adrecesDeCartells(ids: string[]): Promise<Map<string, string>> {
  const adreces = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 100) {
    const include = ids.slice(i, i + 100).join(',')
    const imatges = JSON.parse(
      await baixaText(
        `${TORISME}/wp-json/wp/v2/media?include=${include}&per_page=100&_fields=id,source_url`
      )
    ) as { id: number; source_url: string }[]
    for (const { id, source_url } of imatges) adreces.set(String(id), source_url)
  }
  return adreces
}

async function baixaCalendari(avui: string): Promise<ActeRecollit[]> {
  const perActe = new Map<number, FitxaEventOn[]>()
  for (const f of await fitxesDelCalendari()) {
    if (dataDeUnix(f.event_end_unix) < avui) continue
    perActe.set(f.event_id, [...(perActe.get(f.event_id) ?? []), f])
  }
  const imatge = ([f]: FitxaEventOn[]) => {
    const id = f?.event_pmv?._thumbnail_id?.[0]
    return id && Number(id) > 0 ? id : null
  }
  const ids = [...perActe.values()].flatMap((dates) => imatge(dates) ?? [])
  const adreces = await adrecesDeCartells([...new Set(ids)])

  return [...perActe].flatMap(([id, dates]) => {
    const titol = netejaTitol(dates[0]!.event_title)
    const poble = pobleAran(titol)
    const comuns = {
      titol: titolAranes(sensePoble(titol)),
      horaInici: null,
      horaFi: null,
      lloc: llocAran(null, poble),
      municipiCodi: municipiAran(poble ?? ''),
      font: FONT,
      fontNom: "Agenda Val d'Aran (Torisme Val d'Aran)",
      fontUrl: `${TORISME}/?p=${id}`,
    }
    const inicis = dates.map((d) => dataDeUnix(d.event_start_unix)).sort()
    const fins = dates.map((d) => dataDeUnix(d.event_end_unix)).sort()
    const cartell = imatge(dates)
    // Amb cartell, una sola fitxa per llegir; sense, l'acte és el que diu el calendari.
    if (cartell) {
      return [
        {
          ...comuns,
          dataInici: inicis[0]!,
          dataFi: fins.at(-1)!,
          fontId: String(id),
          cartell: adreces.get(cartell) ?? `${TORISME}/?attachment_id=${cartell}`,
        },
      ]
    }
    return dates.map((d) => ({
      ...comuns,
      dataInici: dataDeUnix(d.event_start_unix),
      dataFi: dataDeUnix(d.event_end_unix),
      fontId: Number(d.ri ?? 0) > 0 ? `${id}-${d.ri}` : String(id),
    }))
  })
}

// --------------------------------------------------------------------------
// Torisme: «Activitats deth 21 deseme ath 10 de gèr», un PDF nou cada setmana.

async function baixaActivitats(avui: string): Promise<ActeRecollit[]> {
  const html = await baixaText(PAGINA)
  const url = [...html.matchAll(/href="([^"]+\.pdf)"/gi)]
    .map(([, adreca = '']) => decodeEntitats(adreca))
    .find((adreca) => /activitats/i.test(adreca))
  if (!url) throw new Error("la pàgina no enllaça cap PDF d'activitats")
  const { actes, dubtes } = llegeixTorisme(await baixaPdf(url), avui, pobleAran)
  if (!actes.length) throw new Error(`no s'hi ha entès cap acte: ${url}`)
  for (const d of dubtes) console.log(`  · PDF d'activitats, no s'entén: ${d}`)
  return actes.map(({ titol, lloc, poble, pagina, ...acte }) => {
    const net = titolAranes(sensePoble(titol))
    // D'un acte que ja ha començat, la setmana que ve no se sap quin inici en dirà.
    const dia = acte.iniciDesconegut ? `fins-${acte.dataFi}` : acte.dataInici
    const id = slug([dia, net, poble].join(' '))
    return {
      ...acte,
      titol: net,
      lloc: llocAran(lloc && titolAranes(lloc), poble),
      municipiCodi: municipiAran(poble ?? ''),
      font: `${FONT}-torisme`,
      fontId: id,
      fontNom: "Activitats de la setmana (Torisme Val d'Aran)",
      fontUrl: `${url}#page=${pagina}&acte=${id}`,
    }
  })
}

// --------------------------------------------------------------------------
// Ajuntaments

// Els actes s'hi publiquen poques setmanes abans, i cada fitxa triga uns deu segons.
const DIES_ENRERE = 60

async function baixaNautAran(avui: string): Promise<ActeRecollit[]> {
  const des = new Date(Date.parse(avui) - DIES_ENRERE * 86_400_000).toISOString().slice(0, 19)
  const fitxes = JSON.parse(
    await baixaText(
      `https://www.nautaran.org/wp-json/wp/v2/mec-events?per_page=100&after=${des}&_fields=id,link`,
      NAVEGADOR
    )
  ) as { id: number; link: string }[]
  const resultats: ActeRecollit[] = []
  for (const { id, link } of fitxes) {
    const html = (await baixaFitxa(link)) ?? ''
    const [ev] = eventsLd(html)
    if (!ev?.name || !ev.startDate) continue
    const dataInici = ev.startDate.slice(0, 10)
    const dataFi = (ev.endDate ?? ev.startDate).slice(0, 10)
    if (dataFi < avui) continue
    const horari = /mec-single-event-time[\s\S]*?mec-events-abbr">([^<]*)</.exec(html)?.[1] ?? ''
    const [inici, fi] = horari.split(' - ')
    const titol = netejaTitol(ev.name)
    const recinte = ev.location?.name ? netejaTitol(ev.location.name) : null
    const poble = pobleAran(recinte ?? '') ?? pobleAran(titol)
    resultats.push({
      titol: titolAranes(titol),
      dataInici,
      dataFi,
      ...netejaHores(horaDe(inici), horaDe(fi), dataInici === dataFi),
      lloc: llocAran(recinte, poble),
      municipiCodi: municipiAran(poble ?? 'Naut Aran'),
      font: `${FONT}-nautaran`,
      fontId: `mec-${id}`,
      fontNom: 'Conselh de Naut Aran',
      fontUrl: link,
    })
  }
  return resultats
}

const baixaBossost = () =>
  baixaPlone(
    {
      codi: '250595',
      nom: 'Bossòst',
      base: 'https://bossost.org',
      ical: 'https://bossost.org/events.ics',
      senseNavegador: true,
    },
    `${FONT}-bossost`
  )

const baixaBausen = () =>
  baixaPlone({ codi: '250450', nom: 'Bausen', base: 'https://bausen.ddl.net' }, `${FONT}-bausen`)

async function baixaAranNoticies(): Promise<EsdevenimentCru[]> {
  const base = 'http://arannoticies.com'
  const actes = await baixaPlone(
    { codi: '', nom: 'Aran Notícies', base, ical: `${base}/events/?ical=1` },
    `${FONT}-arannoticies`
  )
  return actes.map((a) => ({
    ...a,
    municipiCodi: municipiDelText(a.lloc ?? '') ?? municipiDelText(a.titol),
    fontNom: 'Aran Notícies',
  }))
}

async function vigilaVielha(): Promise<ActeRecollit[]> {
  const html = await baixaText('http://www.vielha-mijaran.org/agenda/', NAVEGADOR)
  if (!html.includes('No se han encontrado resultados'))
    console.warn("  ⚠ vielha-mijaran.org ja té actes a l'agenda: cal fer-ne el lector")
  return []
}

// --------------------------------------------------------------------------

interface Opcions {
  font: string
  avui: string
  municipiDe: (text: string) => string | null
}

const agregador =
  (nom: string, baixa: (o: Opcions) => Promise<ActeRecollit[]>) =>
  async (avui: string): Promise<ActeRecollit[]> => {
    const municipiDe = (text: string) => municipiAran(text) ?? municipiDelText(text)
    const actes = await baixa({ font: `${FONT}-${nom}`, avui, municipiDe })
    return actes.map((a) => ({ ...a, titol: sensePoble(a.titol) }))
  }

export const VALL_ARAN: Comarca = {
  codi: 'vall-aran',
  fonts: [
    ['calendari', baixaCalendari],
    ['activitats', baixaActivitats],
    ['nautaran', baixaNautAran],
    ['bossost', baixaBossost],
    ['bausen', baixaBausen],
    ['arannoticies', baixaAranNoticies],
    ['vielha', vigilaVielha],
    ['generalitat', agregador('generalitat', (o) => baixaGeneralitat({ ...o, comarca: 'aran' }))],
    ['pirineja', agregador('pirineja', (o) => baixaPirineja({ ...o, comarca: 'vall-daran' }))],
    [
      'femturisme',
      agregador('femturisme', (o) =>
        baixaFemturisme({ ...o, ubicacions: ['alt-pirineu-aran-vegueria'] })
      ),
    ],
    ['surtdecasa', agregador('surtdecasa', (o) => baixaSurtdecasa({ ...o, edicio: 'pirineus' }))],
  ],
  parcials: [`${FONT}-nautaran`], // només les fitxes publicades fa poc
  pobleDe: pobleAran,
  municipiDe: municipiAran,
  llocDe: llocAran,
  enCatala: (titol) => enCatala(sensePoble(titol)),
  // Un bar musical, l'estació d'esquí i unes sessions de teràpia. «Baqueira» sol també és el nom
  // del poble.
  privats: /\bsaxo blu\b|\bbiogroove\b|\bbaqueira ?\/ ?beret\b/i,
}
