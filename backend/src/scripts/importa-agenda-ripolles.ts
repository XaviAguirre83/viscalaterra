// Agenda del Ripollès (comarca 31, capital Ripoll): turisme comarcal, ajuntaments,
// Generalitat i surtdecasa. Fonts i troballes: document «Fonts d’agenda».
//
//  - Ripollès Turisme: la més completa. La llista només ensenya 16 actes; els
//    altres surten del mapa del web. Les dades bones són a cada fitxa.
//  - Ripoll: iCal de The Events Calendar (l'API és tancada).
//  - Campdevànol: calendari públic d'Outlook, en iCal. El lloc va al títol.
//  - Sant Joan de les Abadesses: JEvents (Joomla), una pàgina per mes.
//  - Campelles, Gombrèn, Queralbs i Sant Pau: webs de la Diputació de Girona. A
//    Ribes, Vallfogona i Vilallonga la data del llistat no és la de l'acte, que
//    s'ha de llegir al text.
//  - Generalitat i surtdecasa (triga: 10 s entre peticions).
//
// Sense font pròpia: Molló (bloqueja les peticions automàtiques; els seus actes
// són a Ripollès Turisme), Camprodon i Llanars (notícies en text lliure) i els
// ajuntaments que no publiquen actes.
//
// Idempotent. Ús: npm run importa-agenda-ripolles

import {
  baixaPlone,
  decodeEntitats,
  esRecinte,
  netejaTitol,
  normalitza,
  pobleExacte,
  slug,
} from './agenda-comu'
import { GENERIQUES_COMUNES, type Acte, type CriterisAparellament } from './agenda-aparella'
import { baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaDiputacioGirona,
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textPla,
} from './agenda-connectors'
import { importaAgenda, type Importacio } from './agenda-importa'
import { datesProperes, MESOS } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import { pool } from '../db'

const FONT_MUNICIPAL = 'agenda-ripolles'
const FONT_COMARCAL = 'agenda-ripolles-comarcal'
const FONT_GENERALITAT = 'agenda-ripolles-generalitat'
const FONT_SURTDECASA = 'agenda-ripolles-surtdecasa'

const CAMPDEVANOL = '170366'
const RIPOLL = '171479'
const SANT_JOAN = '171674'

// Nuclis de cada municipi (nomenclàtor), primer el nom del municipi. No hi són els
// que es repeteixen («el Riberal», «Baga Amunt») ni els que podrien ser qualsevol
// cosa («el Puig», «la Farga», «Sant Antoni»).
const POBLES: Record<string, string> = {
  '170366': 'Campdevànol,Sant Llorenç de Campdevànol',
  '170372': 'Campelles,el Baell',
  '170391': 'Camprodon,Beget,Bolòs,Creixenturri,Freixenet,Rocabruna,Salarça',
  '170806': 'Gombrèn,Aranyonet,Montgrony',
  '170911': 'Llanars,Espinalba,Feitús',
  '170963': 'les Llosses,la Farga de Bebié,Palmerola,Viladonja',
  '171077': 'Molló,Espinavell,Fabert,Ginestosa',
  '171122': 'Ogassa,Sant Martí de Surroca,Sant Martí d’Ogassa,Surroca',
  '171254': 'Pardines',
  '171349': 'Planoles,Planès',
  '170433': 'Queralbs,Fustanyà,Núria,Vall de Núria,Vilamanya',
  '171450': 'Ribes de Freser,Batet,Bruguera,Ribesaltes,Ventolà',
  '171479': 'Ripoll,Llaés,Rocafiguera',
  '171674': 'Sant Joan de les Abadesses',
  '171772': 'Sant Pau de Segúries,la Ral',
  '171925': 'Setcases,Vallter,Vallter 2000,Ull de Ter',
  '172018': 'Toses,Dòrria,Fornells de la Muntanya,Nevà',
  '171707': 'Vallfogona de Ripollès,Vallfogona',
  '172240': 'Vilallonga de Ter,Tregurà,Tregurà de Baix,Tregurà de Dalt',
}
const municipiDe = pobleExacte(POBLES)
const nomDe = (codi: string | null) => POBLES[codi ?? '']?.split(',')[0] ?? ''

// Empreses de guies de muntanya: a l'Agenda només hi van actes públics i d'entitats.
const NEGOCIS_PRIVATS = /\braquetes de neu\b|^nits màgiques a ull de ter/i

// El que no és cap acte: serveis i tràmits de les webs municipals, i la visita per
// lliure a la farga, oberta tot l'any.
const SERVEIS =
  /\b(banca|bancària) mòbil\b|mossos d['’]esquadra|\bfarmaciola\b|\bITV\b|\bimpostos\b|\bvoluminosos\b|\bcursos de català\b|^guia sardanista|^projecte trobcat|^formar part|^visita la farga palau|^fotografies\b/i

// El rang que resumeix les funcions que ripoll.cat ja dona una per una.
const RESUMS = /^els pastorets de ripoll$/i

// «Quina de NADAL🎰a SANT JOAN DE LES ABADESSES» → «Quina de NADAL».
function netejaTitular(titol: string, municipiCodi: string | null): string {
  const net = netejaTitol(
    titol
      .replace(
        /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D]+/gu,
        ' '
      )
      .replace(/([”"])(?=al? )/g, '$1 ')
      .replace(/[“”"]{2,}/g, '"')
      .replace(/ +(?=[”!])/g, '')
  )
  const [, abans, poble] = /^(.+?),? a ((?:(?! a ).)+)$/i.exec(net) ?? []
  const curt = abans && normalitza(poble ?? '') === normalitza(nomDe(municipiCodi)) ? abans : net
  return curt === curt.toUpperCase() ? curt.charAt(0) + curt.slice(1).toLowerCase() : curt
}

// --------------------------------------------------------------------------
// Ripollès Turisme

const TURISME = 'https://ripollesturisme.cat'
// Les fitxes no diuen quan es van publicar: es llegeixen les tocades fa poc. Les
// anteriors ja són desades.
const DIES_ENRERE = 120

const iso = (dia: string) => dia.split('/').reverse().join('-')

interface Quan {
  dies: [inici: string, fi: string][]
  horaInici: string | null
  horaFi: string | null
}

// «Dijous, 31 Desembre 2026 a les 17:00», «Del 05/12/2026 al 10/01/2027», «a les
// 18:00 els dies 23/01/2027, 20/03/2027». El camp del dia és el de la inauguració
// o una resta d'una edició anterior quan també hi ha rang o llista.
function quanTurisme(text: string): Quan {
  const [, horaInici, horaFi] = /\b(?:a les|de) (\d\d:\d\d)(?: a (\d\d:\d\d))?/i.exec(text) ?? []
  const hores = { horaInici: horaDe(horaInici), horaFi: horaDe(horaFi) }
  const [, llista] = /els dies ([\d/, ]+)/i.exec(text) ?? []
  if (llista) {
    const dies = llista.match(/\d\d\/\d\d\/\d{4}/g) ?? []
    return { dies: dies.map((d) => [iso(d), iso(d)]), ...hores }
  }
  const [, inici, fi] = /\bdel (\d\d\/\d\d\/\d{4}) al (\d\d\/\d\d\/\d{4})/i.exec(text) ?? []
  if (inici && fi) return { dies: [[iso(inici), iso(fi)]], horaInici: null, horaFi: null }
  const [, dia = '', mes = '', any] = /(\d{1,2}) (\p{L}+) (\d{4})/u.exec(text) ?? []
  const numMes = MESOS.split(' ').indexOf(normalitza(mes)) + 1
  if (!any || !numMes) return { dies: [], horaInici: null, horaFi: null }
  const data = `${any}-${String(numMes).padStart(2, '0')}-${dia.padStart(2, '0')}`
  return { dies: [[data, data]], ...hores }
}

// Un programa sencer dins d'una fitxa («Agenda de Nadal a Molló»): el títol en una
// línia i, a la següent, «2 de gener de 2027 | 17:30 h | Sala Polivalent».
function programaTurisme(html: string, base: Acte): Acte[] {
  const linies = html
    .split(/<br\s*\/?>|<\/(?:p|h\d|li|div)>|\n/i)
    .map((l) => netejaTitular(textPla(l), base.municipiCodi))
    .filter(Boolean)
  return linies.flatMap((linia, i) => {
    const [, dia, h, min = '00', lloc] =
      /^(\d{1,2} de \p{L}+ de \d{4}) ?\| ?(\d{1,2})(?:[:.](\d\d))? ?h(?:ores)? ?\| ?(.+)$/iu.exec(
        linia
      ) ?? []
    const titol = linies[i - 1]
    const [data] = dia ? datesProperes(dia, base.dataInici) : []
    if (!data || !titol || !h) return []
    const id = `${data.dataInici}-${slug(titol)}`
    return {
      ...base,
      titol,
      dataInici: data.dataInici,
      dataFi: data.dataInici,
      horaInici: horaDe(`${h.padStart(2, '0')}:${min}`),
      horaFi: null,
      lloc: lloc ?? null,
      fontId: `${base.fontId}-${id}`,
      fontUrl: `${base.fontUrl}#${id}`,
    }
  })
}

function actesTurisme(url: string, html: string): Acte[] {
  const camp = (patro: RegExp) => textPla(patro.exec(html)?.[1] ?? '')
  const dades = html.slice(html.search(/<div class="fitxa-agenda-rgt">/))
  const poble = textPla(/<li class="loc">([\s\S]*?)<\/li>/.exec(dades)?.[1] ?? '')
  const quan = quanTurisme(textPla(/<li class="cal">([\s\S]*?)<\/li>/.exec(dades)?.[1] ?? ''))
  const brut = camp(/<h1[^>]*>([\s\S]*?)<\/h1>/)
  const [primer] = quan.dies
  if (!brut || !primer) return []

  const municipiCodi = municipiDe(poble)
  const titol = netejaTitular(brut, municipiCodi)
  // «Teatre Casino (PLANOLES)», «Pavelló municipal de Sant Joan de les Abadesses».
  const onEs = netejaTitular(
    textPla(/<span>On es realitza\?<\/span>([\s\S]*?)<\/p>/.exec(dades)?.[1] ?? ''),
    municipiCodi
  ).replace(/\s*\(([^)]*)\)$/, (tot, dins: string) => (municipiDe(dins) ? '' : tot))
  const fontId = `rt-${slug(decodeURIComponent(url.split('/activitat/')[1] ?? ''))}`
  const base: Acte = {
    titol,
    dataInici: primer[0],
    dataFi: primer[1],
    horaInici: null,
    horaFi: null,
    lloc: onEs && !municipiDe(onEs) ? onEs : null,
    municipiCodi,
    font: FONT_COMARCAL,
    fontId,
    fontNom: 'Ripollès Turisme',
    fontUrl: url,
  }
  if (/^agenda\b/i.test(titol)) return programaTurisme(html, base)
  return quan.dies.map(([dataInici, dataFi]) => ({
    ...base,
    dataInici,
    dataFi,
    ...netejaHores(quan.horaInici, quan.horaFi, dataInici === dataFi),
    ...(quan.dies.length > 1
      ? { fontId: `${fontId}-${dataInici}`, fontUrl: `${url}#${dataInici}` }
      : {}),
  }))
}

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const des = new Date(Date.parse(avui) - DIES_ENRERE * 86_400_000).toISOString().slice(0, 10)
  const index = await baixaText(`${TURISME}/sitemap_index.xml`, NAVEGADOR)
  const mapes = index.match(/https:[^<]+\/activitat-sitemap\d*\.xml/g) ?? []
  if (!mapes.length) throw new Error('el mapa del web ha canviat')
  const urls = new Map<string, string>()
  const apunta = (url: string) => urls.set(decodeURIComponent(url), url)
  for (const mapa of mapes) {
    const xml = await baixaText(mapa, NAVEGADOR)
    for (const [, url = '', dia = ''] of xml.matchAll(
      /<loc>([^<]+)<\/loc>\s*<lastmod>(\d{4}-\d\d-\d\d)/g
    )) {
      if (url.startsWith(`${TURISME}/activitat/`) && dia >= des) apunta(url)
    }
  }
  // Els actes en marxa publicats abans surten a la llista.
  const llista = await baixaText(`${TURISME}/agenda/`, NAVEGADOR)
  for (const [, url = ''] of llista.matchAll(
    /href="(https:\/\/ripollesturisme\.cat\/activitat\/[^"]+)"/g
  ))
    apunta(url)

  const resultats: Acte[] = []
  for (const url of urls.values()) {
    const html = await baixaFitxa(url)
    if (html) resultats.push(...actesTurisme(url, html))
  }
  if (!resultats.length) throw new Error('cap acte a les fitxes (ha canviat la pàgina?)')
  return resultats
}

// --------------------------------------------------------------------------
// Ripoll i Campdevànol: iCal

async function baixaRipoll(): Promise<Acte[]> {
  const base = 'https://ripoll.cat'
  const actes = await baixaPlone(
    { codi: RIPOLL, nom: 'Ripoll', base, ical: `${base}/activitats/?ical=1` },
    FONT_MUNICIPAL
  )
  return actes.map((a) => {
    // «Cinema Comtal, C. dels Pirineus, 8, Ripoll…». Sense recinte, diu «Girona».
    const lloc = a.lloc?.split(',')[0]?.trim()
    return {
      ...a,
      lloc: lloc && lloc !== 'Girona' ? lloc : null,
      // L'UID porta l'hora: si la canvien, ha de continuar sent el mateix acte.
      fontId: `rip-${/^plone-(\d+)-/.exec(a.fontId)?.[1] ?? a.fontId}`,
    }
  })
}

const OUTLOOK =
  'https://outlook.office365.com/owa/calendar/9f2606ca7eff49218c5a5b579f58ec79@campdevanol.org/615d7612a3204b0f86c97941af70ae596128456233570639051/calendar.ics'

async function baixaCampdevanol(): Promise<Acte[]> {
  const base = 'https://campdevanol.cat/activitats/'
  const actes = await baixaPlone(
    { codi: CAMPDEVANOL, nom: 'Campdevànol', base, ical: OUTLOOK },
    FONT_MUNICIPAL
  )
  return actes.map((a) => {
    // «Ball de diumenge a la Sala Diagonal».
    const [, titol, lloc] = /^(.+?) a (?:la |l['’]|el )?(.+)$/i.exec(a.titol) ?? []
    const ambLloc = titol && lloc && esRecinte(lloc)
    return {
      ...a,
      titol: ambLloc ? titol : a.titol,
      // «Quina Unió Esportiva Campdevànol»: sola, «quina» també és una pregunta.
      subtemesFont: /^quina\b/i.test(a.titol) ? ['jocs'] : undefined,
      lloc: ambLloc ? lloc : a.lloc,
      fontId: a.fontId.replace(/^plone-/, 'cdv-'),
      // El calendari no té una adreça per acte.
      fontUrl: `${base}#${a.dataInici}-${slug(a.titol)}`,
    }
  })
}

// --------------------------------------------------------------------------
// Sant Joan de les Abadesses (JEvents): el títol i l'hora són a l'etiqueta de cada
// acte del mes, amb les entitats escapades dues vegades.

const JEVENTS = 'https://www.santjoandelesabadesses.com'
const MESOS_ENDAVANT = 4

async function baixaSantJoan(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (let i = 0; i < MESOS_ENDAVANT; i++) {
    const mes = new Date(Date.UTC(Number(avui.slice(0, 4)), Number(avui.slice(5, 7)) - 1 + i, 15))
    const dia = mes.toISOString().slice(0, 10).replace(/-/g, '/')
    const html = await baixaText(
      `${JEVENTS}/ca/ajuntament/participacio-menu/agenda-municipal-i-iciutadana/month.calendar/${dia}/-`,
      NAVEGADOR
    )
    if (!html.includes('cal_daylink')) throw new Error('el calendari ha canviat')
    for (const [, titol = '', detall = '', cami = ''] of html.matchAll(
      /<span class="editlinktip[^"]*" title="([^"]*)" data-bs-content="([^"]*)"[^>]*>\s*<a class="cal_titlelink" href="([^"]+)"/g
    )) {
      const [, any, m, d, id] =
        /icalrepeat\.detail\/(\d{4})\/(\d\d)\/(\d\d)\/(\d+)\//.exec(cami) ?? []
      if (!id) continue
      const data = `${any}-${m}-${d}`
      const hora = /\b(\d\d:\d\d)\b/.exec(textPla(decodeEntitats(detall)))?.[1]
      resultats.push({
        titol: textPla(decodeEntitats(titol)),
        dataInici: data,
        dataFi: data,
        ...netejaHores(horaDe(hora), null, true),
        lloc: null,
        municipiCodi: SANT_JOAN,
        font: FONT_MUNICIPAL,
        fontId: `jev-${id}`,
        fontNom: nomAjuntament('Sant Joan de les Abadesses'),
        fontUrl: `${JEVENTS}${cami}`,
      })
    }
  }
  return resultats
}

// --------------------------------------------------------------------------

const DIPUTACIO: [codi: string, nom: string, base: string, cami?: string, alText?: boolean][] = [
  ['170372', 'Campelles', 'https://campelles.cat'],
  ['170806', 'Gombrèn', 'https://gombren.cat'],
  ['170433', 'Queralbs', 'https://ajqueralbs.cat'],
  ['171772', 'Sant Pau de Segúries', 'https://santpauseguries.cat', '/actualitat/agenda/'],
  ['171450', 'Ribes de Freser', 'https://ajribesdefreser.cat', '/agenda/', true],
  ['171707', 'Vallfogona de Ripollès', 'https://vallfogona.cat', '/agenda/', true],
  ['172240', 'Vilallonga de Ter', 'https://vilallongadeter.cat', '/agenda/', true],
]

const CRITERIS: CriterisAparellament = {
  fonts: [FONT_MUNICIPAL, FONT_COMARCAL, FONT_GENERALITAT, FONT_SURTDECASA],
  generiques: new Set([
    ...GENERIQUES_COMUNES.filter((mot) => mot !== 'presentacio' && mot !== 'capdany'),
    ...`ripoll ripolles campdevanol campelles camprodon gombren llanars llosses mollo ogassa
      pardines planoles queralbs ribes freser abadesses seguries setcases toses vallfogona
      vilallonga museu etnografic quinto quintos quina quines concerts`.split(/\s+/),
  ]),
  comarca: 'ripolles',
  // «Pavelló municipal de Sant Joan de les Abadesses» i «Pavelló municipal».
  netejaRecinte: (nom) => {
    const [, recinte, poble] = /^(.+?) (?:de |d['’])(.+)$/i.exec(nom) ?? []
    return recinte && municipiDe(poble ?? '') ? recinte : nom
  },
  titolInclos: true,
}

function fonts(avui: string): Importacio['fonts'] {
  return [
    ['Ripoll', baixaRipoll],
    ['Campdevànol', baixaCampdevanol],
    ['Ripollès Turisme', () => baixaTurisme(avui)],
    ['Sant Joan de les Abadesses', () => baixaSantJoan(avui)],
    ...DIPUTACIO.map(([codi, nom, base, cami, alText]): [string, () => Promise<Acte[]>] => [
      nom,
      async () =>
        (await baixaDiputacioGirona({ codi, nom, base }, FONT_MUNICIPAL, avui, cami, alText)).map(
          (a) => ({ ...a, titol: netejaTitular(a.titol, codi) })
        ),
    ]),
    [
      'Generalitat',
      () => baixaGeneralitat({ comarca: 'ripolles', font: FONT_GENERALITAT, avui, municipiDe }),
    ],
    [
      'surtdecasa',
      () => baixaSurtdecasa({ font: FONT_SURTDECASA, avui, municipiDe, edicio: 'pirineus' }),
    ],
  ]
}

async function main() {
  console.log("Baixant l'agenda del Ripollès…")
  const avui = new Date().toISOString().slice(0, 10)
  await importaAgenda({
    nom: 'Ripollès',
    avui,
    fonts: fonts(avui),
    criteris: CRITERIS,
    descarta: (a) =>
      NEGOCIS_PRIVATS.test(a.titol) ||
      SERVEIS.test(a.titol) ||
      (a.font === FONT_GENERALITAT && RESUMS.test(a.titol)),
  })
}

main()
  .then(() => pool.end())
  .then(() => process.exit())
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
