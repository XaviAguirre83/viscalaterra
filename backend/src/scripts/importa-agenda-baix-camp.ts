// Agenda del Baix Camp (comarca 08, capital Reus): ajuntaments, turisme, Canal
// Reus, Generalitat i agregadors. Fonts i troballes: document «Fonts d’agenda».
//
// Municipals (`agenda-baix-camp`):
//  - Reus: dades obertes (CSV) amb categoria; algun rang són dies solts (vegeu
//    CORRECCIONS). La Selva del Camp: JSON-LD de /lagenda/.
//  - Cambrils i Vandellòs: iCal de Plone. A Vandellòs la data, l'hora i el lloc
//    van dins del títol, i l'últim dia d'un acte de diversos dies surt curt.
//  - Mont-roig, Riudecols i Almoster: The Events Calendar.
//  - Webs de la Diputació (versió vella i nova), moltes sense actes futurs.
//  - L'Albiol (My Calendar) i Alforja (API pròpia).
// Turisme (`…-turisme`): Cambrils Turisme (MEC, mes a mes; el que es repeteix
// cada setmana, només a 90 dies), mont-roigmiami.cat (dates sense any),
// l'Hospitalet (iCal) i Fira de Reus.
// Comarcal (`…-comarcal`): Canal Reus. També la Generalitat (`…-generalitat`) i,
// cada un amb la seva `font` perquè es contrastin entre ells, el Patronat de
// Turisme, femturisme i surtdecasa (triga: 10 s entre peticions).
//
// Sense font pròpia: Botarell, Castellvell, Montbrió, Pratdip, Prades,
// Riudecanyes i Vilanova d'Escornalbou (només per comarcals i agregadors).
//
// Els enllaços que comparteixen diverses dates porten la data al darrere: els
// repetits es reconeixen per l'enllaç.
//
// Idempotent. Ús: npm run importa-agenda-baix-camp

import {
  baixaPlone,
  decodeEntitats,
  esActe,
  espera,
  intenta,
  netejaTitol,
  normalitza,
  pobleExacte,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import { aparellador, GENERIQUES_COMUNES } from './agenda-aparella'
import {
  baixaDiputacio,
  baixaDiputacioNova,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  eventsLd,
  NAVEGADOR,
  nomAjuntament,
  textPla,
  unAnyDespres,
} from './agenda-connectors'
import {
  baixaCostaDaurada,
  baixaFemturisme,
  baixaSurtdecasa,
  datesEnCatala,
  MESOS,
} from './agenda-agregadors'
import { horaDe, horaDesDeUtc, diaDesDeUtc, netejaHores } from './hores'
import { avisaPendents, type PendentClassificar } from './notifica-telegram'
import { fetchAmbReintents } from './xarxa'
import { pool } from '../db'

const FONT_MUNICIPAL = 'agenda-baix-camp'
const FONT_TURISME = 'agenda-baix-camp-turisme'
const FONT_COMARCAL = 'agenda-baix-camp-comarcal'
const FONT_GENERALITAT = 'agenda-baix-camp-generalitat'
const FONT_PATRONAT = 'agenda-baix-camp-patronat'
const FONT_FEMTURISME = 'agenda-baix-camp-femturisme'
const FONT_SURTDECASA = 'agenda-baix-camp-surtdecasa'
const FONTS = [
  FONT_MUNICIPAL,
  FONT_TURISME,
  FONT_COMARCAL,
  FONT_GENERALITAT,
  FONT_PATRONAT,
  FONT_FEMTURISME,
  FONT_SURTDECASA,
]

const REUS = '431233'
const SELVA = '431457'

// Municipis i pobles (nomenclàtor). En queden fora els noms repetits en més d'un
// municipi o massa corrents per reconèixer-los sols.
const POBLES: Record<string, string> = {
  '430038': "l'Albiol, Bonretorn, les Masies Catalanes",
  '430075': "l'Aleixar",
  '430094': "Alforja, les Barqueres, els Garrigots, Mas de l'Aleu, els Servians",
  '430115': 'Almoster, el Picarany, los Pontarrons',
  '430154': 'Arbolí',
  '430173': "l'Argentera",
  '430311': 'les Borges del Camp',
  '430332': 'Botarell',
  '430385': "Cambrils, l'Ardiaca, Mas d'en Bosc, Parc de Samà, Vilafortuny",
  '430398': 'Capafonts',
  '430424': 'Castellvell del Camp, les Arboceres',
  '430458': 'Colldejou',
  '430537': 'Duesaigües',
  '430574': 'la Febró',
  '430810': 'Maspujols',
  '430884': 'Montbrió del Camp',
  '430923': 'Mont-roig del Camp, Mont-roig, Miami Platja, Miami',
  '431166': 'Prades',
  '431188': 'Pratdip',
  '431233': 'Reus',
  '431270': 'Riudecanyes',
  '431286': 'Riudecols, les Irles',
  '431299': 'Riudoms',
  '431457': 'la Selva del Camp, Paretdelgada',
  '431628':
    "Vandellòs i l'Hospitalet de l'Infant, Vandellòs, l'Hospitalet de l'Infant, l'Almadrava, Masboquera, Masriudoms",
  '431671': "Vilanova d'Escornalbou, l'Arbocet",
  '431690': 'Vilaplana',
  '431785': 'Vinyols i els Arcs, Vinyols',
}
const municipiDe = pobleExacte(POBLES)

// Ajuntaments i turisme amb feed iCal de Plone.
const CAMBRILS: MunicipiPlone = {
  codi: '430385',
  nom: 'Cambrils',
  base: 'https://www.cambrils.cat',
  ical: 'https://www.cambrils.cat/ca/actualitat/que-fer-agenda/@@event_listing_ical?mode=future',
}
const VANDELLOS: MunicipiPlone = {
  codi: '431628',
  nom: "Vandellòs i l'Hospitalet de l'Infant",
  base: 'https://www.vandellos-hospitalet.cat',
}
const TURISME_HOSPITALET: MunicipiPlone = {
  codi: '431628',
  nom: "l'Hospitalet de l'Infant",
  base: 'https://www.hospitalet-valldellors.cat',
  ical: 'https://www.hospitalet-valldellors.cat/ca/agenda/@@event_listing_ical?mode=future',
}

// The Events Calendar.
const TRIBE = [
  { codi: '430923', nom: 'Mont-roig del Camp', base: 'https://mont-roig.cat' },
  { codi: '431286', nom: 'Riudecols', base: 'https://www.riudecols.cat' },
  { codi: '430115', nom: 'Almoster', base: 'https://almoster.cat' },
]

// Webs de la Diputació, versió vella.
const DIPUTACIO: MunicipiPlone[] = [
  { codi: '430075', nom: "l'Aleixar", base: 'https://aleixar.altanet.org' },
  { codi: '430154', nom: 'Arbolí', base: 'https://arboli.altanet.org' },
  { codi: '430173', nom: "l'Argentera", base: 'https://www.argentera.cat' },
  { codi: '430398', nom: 'Capafonts', base: 'https://capafonts.cat' },
  { codi: '430537', nom: 'Duesaigües', base: 'http://www.duesaigues.cat' },
  { codi: '430574', nom: 'la Febró', base: 'https://lafebro.altanet.org' },
  { codi: '430810', nom: 'Maspujols', base: 'https://maspujols.altanet.org' },
  { codi: '431299', nom: 'Riudoms', base: 'https://www.riudoms.cat' },
  { codi: '431785', nom: 'Vinyols i els Arcs', base: 'https://vinyols.altanet.org' },
]

// Versió nova, amb el camí de l'agenda.
const DIPUTACIO_NOVA = [
  {
    codi: '430311',
    nom: 'les Borges del Camp',
    base: 'https://www.lesborgesdelcamp.cat',
    cami: '/agenda',
  },
  { codi: '430458', nom: 'Colldejou', base: 'https://www.colldejou.cat', cami: '/ca/agenda' },
  { codi: '431690', nom: 'Vilaplana', base: 'https://www.vilaplana.cat', cami: '/ca/agenda' },
]

// Actes de negocis i empreses privades (un pub, un cinema, un monument que
// explota una societat): a l'Agenda només hi van els públics (ajuntament,
// entitats, mercats), encara que els anunciï turisme.
const NEGOCIS_PRIVATS = /\bbeach point\b|^casa nav[aà]s\b|^cinema rambla de l.art\b/i

// Dates publicades malament, comprovades a la web de l'acte. Sense dies, no s'agafa.
const CORRECCIONS: Record<string, { dies: string[]; horaInici?: string; horaFi?: string }> = {
  // «Recollida de cartes»: el CSV diu del 30/12 al 05/01, i la fitxa, 30/12 i 2-4/01.
  'reus-3040294': {
    dies: ['2026-12-30', '2027-01-02', '2027-01-03', '2027-01-04'],
    horaInici: '10:00',
    horaFi: '20:30',
  },
  // «Els objectes del Mas»: les metadades diuen fins al 31/12, i la fitxa, fins al 04/10.
  'mrm-61397': { dies: [] },
}

function corregeix(a: EsdevenimentCru): EsdevenimentCru[] {
  const c = CORRECCIONS[a.fontId]
  if (!c) return [a]
  return c.dies.map((dia) => ({
    ...a,
    dataInici: dia,
    dataFi: dia,
    horaInici: c.horaInici ?? null,
    horaFi: c.horaFi ?? null,
    fontId: `${a.fontId}-${dia}`,
    fontUrl: `${a.fontUrl}#${dia}`,
  }))
}

// --------------------------------------------------------------------------
// Reus (dades obertes). La categoria només compta si el títol no diu què és.

const REUS_CSV =
  'https://opendata.reus.cat/dataset/a247eb0d-961a-4577-8f0a-06b4d85b6dd7/resource/4ee4767c-92e9-460b-a3d1-c3d97f4651f4/download/agenda.csv'

const REUS_WEB = 'https://www.reus.cat'

const SUBTEMES_REUS: Record<string, string[]> = {
  Teatre: ['teatre'],
  Música: ['concert'],
  'Arts escèniques': ['espectacles'],
  'Tradició i festes populars': ['cultura-popular'],
}

// CSV amb «;»: hi ha camps amb cometes i salts de línia a dins.
function llegeixCsv(text: string): string[][] {
  const files: string[][] = []
  let fila: string[] = []
  let camp = ''
  let cometes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (cometes) {
      if (c !== '"') camp += c
      else if (text[i + 1] === '"') camp += text[++i]
      else cometes = false
    } else if (c === '"' && camp === '') cometes = true
    else if (c === ';' || c === '\n') {
      fila.push(camp)
      camp = ''
      if (c === '\n') {
        files.push(fila)
        fila = []
      }
    } else if (c !== '\r') camp += c
  }
  if (camp || fila.length) files.push([...fila, camp])
  return files
}

// El CSV porta actes sense fitxa publicada (403) i, en els de diversos dies, a
// vegades la fi és la de la primera sessió: els que el llistat web mostra en
// marxa agafen les dates de la seva fitxa.
async function baixaReus(avui: string): Promise<EsdevenimentCru[]> {
  const llistat = await baixaText(`${REUS_WEB}/agenda`, NAVEGADOR)
  const enMarxa = new Set(
    [...llistat.matchAll(/href="(\/agenda\/[a-z0-9-]+)"/g)].map((m) => `${REUS_WEB}${m[1]}`)
  )
  const [capcalera = [], ...files] = llegeixCsv(await baixaText(REUS_CSV))
  const columnes = capcalera.map((c) => c.replace(/^\uFEFF/, ''))
  const falten = ['nid', 'path', 'title', 'data_inici', 'data_fi'].filter(
    (c) => !columnes.includes(c)
  )
  if (falten.length) throw new Error(`al CSV hi falten les columnes ${falten.join(', ')}`)
  const candidats = files.flatMap((fila) => {
    const v = (nom: string) => fila[columnes.indexOf(nom)] ?? ''
    const inici = v('data_inici')
    const fi = v('data_fi') || inici
    if (!v('nid') || !v('title') || !inici) return []
    const dataInici = inici.slice(0, 10)
    const dataFi = fi.slice(0, 10) < dataInici ? dataInici : fi.slice(0, 10)
    if (dataFi < avui && !enMarxa.has(v('path'))) return []
    return {
      titol: netejaTitol(v('title')),
      dataInici,
      dataFi,
      ...netejaHores(horaDe(inici), horaDe(fi), dataInici === dataFi),
      lloc: netejaTitol(v('localitzacio')) || null,
      municipiCodi: REUS,
      font: FONT_MUNICIPAL,
      fontId: `reus-${v('nid')}`,
      fontNom: 'Ajuntament de Reus',
      fontUrl: v('path'),
      subtemesFont: SUBTEMES_REUS[v('agenda_categoria')],
    }
  })

  const resultats: EsdevenimentCru[] = []
  let senseFitxa = 0
  for (const a of candidats) {
    const res = await fetchAmbReintents(a.fontUrl, 3, NAVEGADOR)
    await espera(300)
    if (!res.ok) {
      senseFitxa++
      continue
    }
    if (a.dataFi >= avui) {
      resultats.push(a)
      continue
    }
    const d = /QUAN Del (\d\d)\/(\d\d)\/(\d{4}) al (\d\d)\/(\d\d)\/(\d{4})/.exec(
      textPla(await res.text())
    )
    if (!d) continue
    const [, dia1, mes1, any1, dia2, mes2, any2] = d
    resultats.push({
      ...a,
      dataInici: `${any1}-${mes1}-${dia1}`,
      dataFi: `${any2}-${mes2}-${dia2}`,
      horaInici: null,
      horaFi: null,
    })
  }
  if (senseFitxa) console.log(`  · Reus: ${senseFitxa} actes sense fitxa publicada`)
  return resultats
}

// --------------------------------------------------------------------------
// La Selva del Camp (Modern Events Calendar): el llistat porta tots els actes.

async function baixaSelva(): Promise<EsdevenimentCru[]> {
  const url = 'https://laselvadelcamp.cat/lagenda/'
  const events = eventsLd(await baixaText(url, NAVEGADOR))
  if (!events.length) throw new Error('cap acte a la pàgina d’agenda (ha canviat?)')
  return events.flatMap((ev) => {
    if (!ev.name || !ev.startDate || !ev.url) return []
    const dataInici = ev.startDate.slice(0, 10)
    let dataFi = (ev.endDate ?? ev.startDate).slice(0, 10)
    const horaInici = horaDe(ev.startDate)
    const horaFi = horaDe(ev.endDate)
    // Un acte de nit que acaba l'endemà és d'un sol dia.
    const acabaDeNit =
      Date.parse(dataFi) - Date.parse(dataInici) === 86_400_000 && !!horaFi && horaFi < '06:00'
    if (acabaDeNit || dataFi < dataInici) dataFi = dataInici
    return {
      titol: netejaTitol(ev.name),
      dataInici,
      dataFi,
      ...netejaHores(horaInici, acabaDeNit ? null : horaFi, dataInici === dataFi),
      lloc: ev.location?.name ? netejaTitol(ev.location.name) : null,
      municipiCodi: SELVA,
      font: FONT_MUNICIPAL,
      fontId: `mec-selva-${ev.url.split('/').filter(Boolean).pop()}-${dataInici}`,
      fontNom: 'Ajuntament de la Selva del Camp',
      fontUrl: ev.url,
    }
  })
}

// --------------------------------------------------------------------------
// Vandellòs: «Títol / data / hora / lloc».

const SEPARA_VANDELLOS =
  /\s+\/\s*(?=(?:\d{1,2}\/\d{1,2}\/|d['’]\s?\d|del |dels |des del |dies? |a les |de les |dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge))/i
const ES_DATA_O_HORA =
  /^(?:\d{1,2}\/|d['’]\s?\d|del |dels |des del |dies? |a les|de les|a partir|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge)/i

function netejaVandellos(a: EsdevenimentCru): EsdevenimentCru {
  const tall = SEPARA_VANDELLOS.exec(a.titol)
  if (!tall) return a
  const resta = a.titol.slice(tall.index + tall[0].length)
  const trossos = resta.split(/\s+\/\s*|\s*\/\s+/).map((t) => t.trim())

  let { horaInici, horaFi, dataInici, dataFi } = a
  if (!horaInici) {
    const rang = /de les (\d{1,2})[.:](\d{2}) (?:h )?a les (\d{1,2})[.:](\d{2})/i.exec(resta)
    const soles = [...resta.matchAll(/a(?: partir de)? les (\d{1,2})(?:[.:](\d{2}))? ?h/gi)]
    const hora = (h = '', m = '00') => horaDe(`${h.padStart(2, '0')}:${m}`)
    if (rang) {
      horaInici = hora(rang[1], rang[2])
      horaFi = hora(rang[3], rang[4])
    } else if (soles.length === 1) horaInici = hora(soles[0]?.[1], soles[0]?.[2])
  }
  // «Del 2 al 4 de gener» o «Dies 27, 28 i 29 de desembre»: només allarga.
  const textData = (trossos[0] ?? '').split(/,\s*(?=a\s|de les)/)[0] ?? ''
  const dates = datesEnCatala(textData, Number(dataInici.slice(0, 4)))
  const primera = dates[0]?.dataInici
  const ultima = dates.at(-1)?.dataFi
  if (primera === dataInici && ultima && ultima > dataFi) dataFi = ultima

  return {
    ...a,
    titol: a.titol.slice(0, tall.index).trim(),
    dataInici,
    dataFi,
    horaInici,
    horaFi: dataInici === dataFi && horaFi && horaInici && horaFi < horaInici ? null : horaFi,
    lloc: a.lloc ?? trossos.find((t) => t && !ES_DATA_O_HORA.test(t)) ?? null,
  }
}

// --------------------------------------------------------------------------
// L'Albiol (My Calendar). Barreja actes amb festius i el calendari de la banca.

interface ActeAlbiol {
  occur_id: string
  occur_begin: string
  occur_end: string
  event_title: string
  event_link: string
  event_post: string
  category_name: string
  location?: { location_label?: string }
}

const FESTIUS = /^(nadal|sant esteve|cap dany|any nou|(dia de )?reis|divendres sant)$/

async function baixaAlbiol(avui: string): Promise<EsdevenimentCru[]> {
  const url = `https://albiol.cat/wp-json/my-calendar/v1/events?from=${avui}&to=${unAnyDespres(avui)}`
  const dies = JSON.parse(await baixaText(url, NAVEGADOR)) as Record<string, ActeAlbiol[]>
  const actes = new Map(
    Object.values(dies)
      .flat()
      .map((a) => [a.occur_id, a])
  )
  const net = (text: string) => netejaTitol(text.replace(/\\(?=['"])/g, ''))
  return [...actes.values()]
    .filter((a) => a.category_name !== 'Banca' && !FESTIUS.test(normalitza(net(a.event_title))))
    .map((a) => {
      const dataInici = a.occur_begin.slice(0, 10)
      const dataFi = a.occur_end.slice(0, 10)
      const lloc = a.location?.location_label
      return {
        titol: net(a.event_title),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(a.occur_begin), horaDe(a.occur_end), dataInici === dataFi),
        lloc: lloc ? net(lloc) : null,
        municipiCodi: '430038',
        font: FONT_MUNICIPAL,
        fontId: `albiol-${a.occur_id}`,
        fontNom: "Ajuntament de l'Albiol",
        fontUrl: `${a.event_link || `https://albiol.cat/?p=${a.event_post}`}#${dataInici}`,
      }
    })
}

// --------------------------------------------------------------------------
// Alforja (API pròpia, hores en UTC).

interface ActeAlforja {
  slug: string
  title: { ca?: string }
  startsAt: string
  endsAt?: string | null
  location?: string | null
}

async function baixaAlforja(): Promise<EsdevenimentCru[]> {
  const dades = JSON.parse(
    await baixaText('https://api.alforja.cat/api/public/content', NAVEGADOR)
  ) as { data?: { events?: ActeAlforja[] } }
  const events = dades.data?.events
  if (!events) throw new Error('la resposta de l’API ha canviat')
  return events.flatMap((a) => {
    const inici = a.startsAt.replace(/\.\d+/, '')
    const fi = (a.endsAt ?? a.startsAt).replace(/\.\d+/, '')
    const dataInici = diaDesDeUtc(inici)
    const dataFi = diaDesDeUtc(fi) ?? dataInici
    if (!a.title.ca || !dataInici || !dataFi) return []
    return {
      titol: netejaTitol(a.title.ca),
      dataInici,
      dataFi,
      ...netejaHores(horaDesDeUtc(inici), a.endsAt ? horaDesDeUtc(fi) : null, dataInici === dataFi),
      lloc: a.location ? netejaTitol(a.location) : null,
      municipiCodi: '430094',
      font: FONT_MUNICIPAL,
      fontId: `alforja-${a.slug}`,
      fontNom: "Ajuntament d'Alforja",
      fontUrl: `https://www.alforja.cat/agenda/${a.slug}`,
    }
  })
}

// --------------------------------------------------------------------------
// Cambrils Turisme (Modern Events Calendar, vista de mosaic): es demana mes a mes.
// L'hora i el lloc són a la targeta; el nom i les dates, al JSON-LD (mateix ordre).

const CAMBRILS_TURISME = 'https://cambrils-turisme.com'
// Els mercats setmanals omplirien l'any sencer.
const REPETIT = 5
const DIES_REPETITS = 90

async function baixaCambrilsTurisme(avui: string): Promise<EsdevenimentCru[]> {
  const pagina = await baixaText(`${CAMBRILS_TURISME}/agenda/`, NAVEGADOR)
  const atts = /mecTileView\([\s\S]*?atts:\s*"([^"]+)"/.exec(pagina)?.[1]
  if (!atts) throw new Error('no es troben els paràmetres del calendari (ha canviat la pàgina?)')

  const actes = new Map<string, EsdevenimentCru>()
  for (let i = 0; i < 12; i++) {
    const mes = new Date(`${avui.slice(0, 7)}-01T00:00:00Z`)
    mes.setUTCMonth(mes.getUTCMonth() + i)
    const [any, numero] = mes.toISOString().slice(0, 7).split('-')
    const resposta = JSON.parse(
      await baixaText(`${CAMBRILS_TURISME}/wp-admin/admin-ajax.php`, {
        method: 'POST',
        headers: {
          ...NAVEGADOR.headers,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `action=mec_tile_load_month&mec_year=${any}&mec_month=${numero}&${atts}&apply_sf_date=0`,
      })
    ) as { month: string }
    const dades = eventsLd(resposta.month)
    const targetes = [
      ...resposta.month.matchAll(/<article data-href="([^"]*)"([\s\S]*?)<\/article>/g),
    ]
    // S'aparellen per posició: si en falta un, les dates es correrien.
    if (dades.length !== targetes.length) {
      throw new Error(`${numero}/${any}: ${targetes.length} targetes i ${dades.length} fitxes`)
    }
    targetes.forEach(([, href = '', cos = ''], n) => {
      const ev = dades[n]
      if (!ev?.name || !ev.startDate || ev.url !== href) return
      const dataInici = ev.startDate.slice(0, 10)
      const dataFi = (ev.endDate ?? ev.startDate).slice(0, 10)
      const hora = /mec-sl-clock"><\/i>\s*(\d{1,2}:\d\d)/.exec(cos)?.[1]
      const lloc = /mec-event-loc-place">(?:<i[^>]*><\/i>)?([^<]*)</.exec(cos)?.[1]
      const slug = href.split('/').filter(Boolean).pop()
      actes.set(`${slug}-${dataInici}`, {
        titol: netejaTitol(ev.name),
        dataInici,
        dataFi: dataFi < dataInici ? dataInici : dataFi,
        ...netejaHores(hora ? horaDe(hora.padStart(5, '0')) : null, null, dataInici === dataFi),
        lloc: lloc ? netejaTitol(lloc) || null : null,
        municipiCodi: CAMBRILS.codi,
        font: FONT_TURISME,
        fontId: `camtur-${slug}-${dataInici}`,
        fontNom: 'Cambrils Turisme',
        fontUrl: `${href}?occurrence=${dataInici}`,
      })
    })
  }
  if (!actes.size) throw new Error('cap acte en dotze mesos (ha canviat el calendari?)')

  const vegades = new Map<string, number>()
  for (const a of actes.values()) {
    vegades.set(normalitza(a.titol), (vegades.get(normalitza(a.titol)) ?? 0) + 1)
  }
  const limit = new Date(Date.parse(avui) + DIES_REPETITS * 86_400_000).toISOString().slice(0, 10)
  return [...actes.values()].filter(
    (a) => (vegades.get(normalitza(a.titol)) ?? 0) < REPETIT || a.dataInici <= limit
  )
}

// --------------------------------------------------------------------------
// mont-roigmiami.cat (turisme): les dates van sense any («27 de desembre»).

const MIAMI = 'https://mont-roigmiami.cat'
// Informació permanent, no un acte.
const NO_ACTE_MIAMI = /^(cami natural|prova|prueba|test)\b/

interface RecursMiami {
  id: number
  title: string
  permalink: string
  meta_data: { fecha_inicio?: string; fecha_fin?: string }
}

// «27 de desembre» → la primera data a partir de `referencia` (sentit 1) o
// l'última fins a ella (-1); null si el text no és un dia.
function diaSenseAny(text: string, referencia: string, sentit: 1 | -1): string | null {
  const [, dia = '', mes = ''] = /^(\d{1,2}) (?:de |d['’])(\S+)$/.exec(text.trim()) ?? []
  const numero = MESOS.split(' ').indexOf(normalitza(mes)) + 1
  if (!numero) return null
  const any = Number(referencia.slice(0, 4))
  const data = (a: number) => `${a}-${String(numero).padStart(2, '0')}-${dia.padStart(2, '0')}`
  if (sentit === 1) return data(any) >= referencia ? data(any) : data(any + 1)
  return data(any) <= referencia ? data(any) : data(any - 1)
}

async function baixaMontroigMiami(avui: string): Promise<EsdevenimentCru[]> {
  const pagina = await baixaText(`${MIAMI}/esdeveniments-llistat/?sort_by=fecha_inicio`, NAVEGADOR)
  const nonce = /"nonce":"([0-9a-f]+)"/.exec(pagina)?.[1]
  if (!nonce) throw new Error('la pàgina d’actes ha canviat')
  const resposta = JSON.parse(
    await baixaText(`${MIAMI}/wp-admin/admin-ajax.php`, {
      method: 'POST',
      headers: { ...NAVEGADOR.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        action: 'load_filtered_resources',
        nonce,
        config_id: 'esdeveniments',
        filters: '{}',
        sort_by: 'fecha_inicio',
        sort_order: 'ASC',
        lang: 'ca',
        page: '1',
        posts_per_page: '-1',
      }).toString(),
    })
  ) as { data?: { resources?: RecursMiami[] } }
  const recursos = resposta.data?.resources
  if (!recursos) throw new Error('la resposta del llistat ha canviat')

  const resultats: EsdevenimentCru[] = []
  for (const r of recursos) {
    const titol = netejaTitol(r.title)
    if (NO_ACTE_MIAMI.test(normalitza(titol))) continue
    const { fecha_inicio: primer = '', fecha_fin: ultim = primer } = r.meta_data
    const dataFi = diaSenseAny(ultim || primer, avui, 1)
    const dataInici = dataFi && diaSenseAny(primer, dataFi, -1)
    if (!dataFi || !dataInici) continue
    const fitxa = JSON.parse(
      await baixaText(`${MIAMI}/wp-json/wp/v2/infotourist_event/${r.id}`, NAVEGADOR)
    ) as { content: { rendered: string } }
    const text = textPla(fitxa.content.rendered)
    const hora =
      /(?:Data\s*:[^|]{0,60}?a les|Hora d['’]in\w*\s*:)\s*(\d{1,2})(?:[.:](\d\d))?\s*h/.exec(text)
    const lloc =
      /Ubicació\s*:\s*(.{3,80}?)(?=\s+(?:Consulta|I ?nf|Més|Preu|Data|Hora|Inscripc)|$)/.exec(
        text
      )?.[1]
    resultats.push({
      titol,
      dataInici,
      dataFi,
      horaInici: hora ? horaDe(`${(hora[1] ?? '').padStart(2, '0')}:${hora[2] ?? '00'}`) : null,
      horaFi: null,
      lloc: lloc ? netejaTitol(lloc) : null,
      municipiCodi: '430923',
      font: FONT_TURISME,
      fontId: `mrm-${r.id}`,
      fontNom: 'Turisme de Mont-roig del Camp i Miami Platja',
      fontUrl: r.permalink,
    })
  }
  return resultats
}

// --------------------------------------------------------------------------
// Fira de Reus

async function baixaFiraReus(): Promise<EsdevenimentCru[]> {
  const html = await baixaText(
    'https://www.firareus.com/calendari-activitats-auditori-convencio-fira/',
    NAVEGADOR
  )
  const inici = html.indexOf('>Esdeveniments</p>')
  const fi = html.indexOf('Esdeveniments realitzats')
  if (inici < 0 || fi < inici) throw new Error('la pàgina del calendari ha canviat')
  const iso = (data: string) => data.split('-').reverse().join('-')
  return [
    ...html
      .slice(inici, fi)
      .matchAll(
        /<a style="display: block" href="([^"]+)" title="([^"]+)">[\s\S]*?<div class="t-secundari">(\d\d-\d\d-\d{4})(?: a (\d\d-\d\d-\d{4}))?</g
      ),
  ].map(([, url = '', titol = '', primer = '', ultim = primer]) => ({
    titol: netejaTitol(titol),
    dataInici: iso(primer),
    dataFi: iso(ultim),
    horaInici: null,
    horaFi: null,
    lloc: 'Fira de Reus',
    municipiCodi: REUS,
    font: FONT_TURISME,
    fontId: `fira-${url.split('/').filter(Boolean).pop()}`,
    fontNom: 'Fira de Reus',
    fontUrl: url,
  }))
}

// --------------------------------------------------------------------------
// Canal Reus (The Events Calendar). Molts actes no porten recinte; el poble pot
// anar al títol («Nadal | Castellvell del Camp»).

async function baixaCanalReus(avui: string): Promise<EsdevenimentCru[]> {
  const actes = await baixaTribe(
    {
      base: 'https://canalreus.cat',
      font: FONT_COMARCAL,
      fontNom: 'Canal Reus',
      municipi: (l) => (l.city ? (municipiDe(l.city) ?? undefined) : null),
    },
    avui
  )
  return actes.map((a) => {
    const poble = a.titol.split('|')[1]
    return { ...a, municipiCodi: a.municipiCodi ?? (poble ? municipiDe(poble.trim()) : null) }
  })
}

// --------------------------------------------------------------------------
// Aparellament entre fonts (agenda-aparella.ts). Aquí hi ha molts actes per dia:
// les paraules que no identifiquen un acte no serveixen per ajuntar-ne dos.

const { desa } = aparellador({
  fonts: FONTS,
  generiques: new Set([
    ...GENERIQUES_COMUNES,
    ...`reus cambrils miami platja hospitalet infant vandellos selva riudoms riudecols riudecanyes
      castellvell montbrio botarell vinyols borges prades pratdip alforja albiol aleixar argentera
      arboli almoster capafonts colldejou duesaigues febro maspujols vilanova escornalbou vilaplana
      tarragona daurada costa catalunya concerts contes tallers visita visites guiada guiades
      teatralitzada mercat mercats cinema karaoke salsa bachata super arribada patge patges
      reial reials cartes recollida orient cavalcada cercavila museu bartrina fortuny personal
      intransferible llucia santa palma tradicional solidari solidaria popular cultural familia
      families infantils familiars nadalenc nadalenca nadales campanades revetlla club lectura
      pessebres`.split(/\s+/),
  ]),
  comarca: 'baixcamp',
  titolInclos: true,
})

// El feed de Cambrils posa «00:00–02:30» als espectacles sense hora.
async function baixaCambrils(): Promise<EsdevenimentCru[]> {
  return (await baixaPlone(CAMBRILS, FONT_MUNICIPAL)).map((a) =>
    a.horaInici === '00:00' ? { ...a, horaInici: null, horaFi: null } : a
  )
}

// Les fonts amb una fila per data van davant de les que les resumeixen en rangs.
function fonts(avui: string): [string, () => Promise<EsdevenimentCru[]>][] {
  const agregador = (font: string) => ({ font, avui, municipiDe })
  return [
    ['Cambrils', baixaCambrils],
    [
      "Vandellòs i l'Hospitalet",
      async () => (await baixaPlone(VANDELLOS, FONT_MUNICIPAL)).map(netejaVandellos),
    ],
    ['Cambrils Turisme', () => baixaCambrilsTurisme(avui)],
    ['Reus', () => baixaReus(avui)],
    ['la Selva del Camp', baixaSelva],
    ...TRIBE.map((m): [string, () => Promise<EsdevenimentCru[]>] => [
      m.nom,
      () =>
        baixaTribe(
          {
            base: m.base,
            font: FONT_MUNICIPAL,
            fontNom: nomAjuntament(m.nom),
            prefix: `tec-${m.codi}`,
            municipi: () => m.codi,
          },
          avui
        ),
    ]),
    ...DIPUTACIO.map((m): [string, () => Promise<EsdevenimentCru[]>] => [
      m.nom,
      () => baixaDiputacio(m, FONT_MUNICIPAL, avui),
    ]),
    ...DIPUTACIO_NOVA.map((m): [string, () => Promise<EsdevenimentCru[]>] => [
      m.nom,
      () => baixaDiputacioNova(m, FONT_MUNICIPAL, avui, m.cami),
    ]),
    ["l'Albiol", () => baixaAlbiol(avui)],
    ['Alforja', baixaAlforja],
    ['mont-roigmiami.cat', () => baixaMontroigMiami(avui)],
    [
      "turisme de l'Hospitalet",
      async () =>
        (await baixaPlone(TURISME_HOSPITALET, FONT_TURISME)).map((a) => ({
          ...a,
          fontNom: "Turisme de l'Hospitalet de l'Infant",
        })),
    ],
    ['Fira de Reus', baixaFiraReus],
    ['Canal Reus', () => baixaCanalReus(avui)],
    [
      'Generalitat',
      () => baixaGeneralitat({ ...agregador(FONT_GENERALITAT), comarca: 'baix-camp' }),
    ],
    ['surtdecasa', () => baixaSurtdecasa({ ...agregador(FONT_SURTDECASA), edicio: 'camp' })],
    ['Patronat de Turisme', () => baixaCostaDaurada(agregador(FONT_PATRONAT))],
    [
      'femturisme',
      () =>
        baixaFemturisme({
          ...agregador(FONT_FEMTURISME),
          ubicacions: ['baix-camp', 'reus', 'cambrils', 'prades'],
        }),
    ],
  ]
}

async function main() {
  console.log("Baixant l'agenda del Baix Camp…")
  const avui = new Date().toISOString().slice(0, 10)

  // Les descàrregues van fora de la transacció: triguen uns quants minuts.
  const lots: [string, EsdevenimentCru[]][] = []
  for (const [nom, baixa] of fonts(avui)) {
    const rebuts = await intenta(nom, baixa)
    if (!rebuts) continue
    const vistos = new Set<string>()
    const nets = rebuts
      .flatMap(corregeix)
      .map((a) => ({ ...a, lloc: a.lloc ? decodeEntitats(a.lloc) : null }))
      .filter((a) => a.dataFi >= avui && esActe(a) && !NEGOCIS_PRIVATS.test(a.lloc ?? ''))
      // Una mateixa font de vegades anuncia dues vegades el mateix acte.
      .filter((a) => {
        const clau = [normalitza(a.titol), a.municipiCodi, a.dataInici, a.horaInici].join('|')
        if (vistos.has(clau)) return false
        vistos.add(clau)
        return true
      })
    console.log(`  · ${nom}: ${nets.length} actes vigents de ${rebuts.length}`)
    lots.push([nom, nets])
  }

  const pendents: PendentClassificar[] = []
  const { rows } = await pool.query<{ titol: string }>(
    'SELECT DISTINCT titol FROM esdeveniments WHERE font = ANY($1)',
    [FONTS]
  )
  const coneguts = new Set(rows.map((r) => r.titol))

  for (const [nom, actes] of lots) {
    if (!actes.length) continue
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      let repetits = 0
      for (const a of actes) {
        if ((await desa(client, a, pendents)) === 'repetit') repetits++
      }
      await client.query('COMMIT')
      const sense = actes.filter((a) => !a.municipiCodi).length
      console.log(
        `  ✓ ${nom}: ${actes.length} actes (${repetits} repetits, ${sense} sense municipi)`
      )
    } catch (err) {
      await client.query('ROLLBACK')
      console.error(`  ✗ ${nom}: ${(err as Error).message}`)
      process.exitCode = 1
    } finally {
      client.release()
    }
  }

  // La fila pot haver passat a una font més completa: l'avís porta el que hi ha
  // ara. D'un títol que ja hi era no es torna a avisar.
  const { rows: finals } = await pool.query<PendentClassificar>(
    `SELECT id, titol, font_url AS url FROM esdeveniments e WHERE id = ANY($1)
     AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes WHERE esdeveniment_id = e.id)
     ORDER BY data_inici, id`,
    [pendents.map((p) => p.id)]
  )
  await avisaPendents(
    'Agenda Baix Camp',
    finals.filter((p) => !coneguts.has(p.titol))
  )
}

main()
  .then(() => pool.end())
  .then(() => process.exit())
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
