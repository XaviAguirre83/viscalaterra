// Les fonts de l'agenda del Pla de l'Estany, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Cultura Banyoles: la més completa. La llista només porta l'adreça de cada fitxa, i la fitxa, totes
//    les sessions en JSON-LD. Una exposició hi té una sessió per dia: compta el rang de la capçalera.
//  - Centre Cívic de Porqueres: la mateixa plataforma, amb el Rerelteló i altres activitats.
//  - Turisme Pla de l'Estany (Consell Comarcal): actes de tota la comarca. El dia i l'hora bons són els
//    de la llista; el text de vegades diu l'any passat. El lloc només és al text.
//  - Google Calendar de Fontcoberta i de Serinyà. Les classes de cada setmana hi són amb la data de la
//    primera. El de Fontcoberta no omple mai el lloc: l'hora i la descripció, per llegir, són al calendari.
//  - Centre d'Estudis Comarcals: The Events Calendar.
//  - Turisme Banyoles, Museus de Banyoles i la pàgina de Reis de Festes Banyoles: per llegir.
//  - Notícies: Banyoles té Plone i la resta, la web de la Diputació de Girona, amb l'agenda al mateix canal.
//  - Generalitat i Surt de Casa.
//
// Google respon 429 al servidor de staging, i Surt de Casa és molt lenta: els dos calendaris i Surt de
// Casa els baixa l'ordinador de l'usuari (recull.sh).

import type { Acte } from './acte'
import { baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  esActe,
  limitaRepetits,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  eventsLd,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  noticiesGirona,
  noticiesPlone,
  perLlegir,
  TRAMITS,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { classificaAgenda } from './classifica-agenda'
import { datesProperes } from './dates-catala'
import { horaDe, type Hores } from './hores'
import {
  llocPlaEstany,
  municipiDelText,
  municipiPlaEstany,
  nomPlaEstany,
  poblePlaEstany,
} from './pobles-pla-estany'

const CODI = 'pla-estany'
const FONT = `agenda-${CODI}`
const BANYOLES = '170157'
const FONTCOBERTA = '170715'
const PORQUERES = '171371'
const SERINYA = '171903'

// Serveis i cursos dels calendaris de Fontcoberta i de Serinyà, i la deixalleria.
const SERVEIS =
  /^dispensari\b|^servei de\b|\bbanca mobil\b|\bitv\b|\bdeixalleria\b|^recollida (porta a porta|de trastos)|\bcurs(et)? de (labors|sardanes)\b|^(pre)?inscripcio/

const { noEsActe, netejaTitular, directesOFitxes } = filtreDeFitxes({
  serveis: SERVEIS,
  municipiDe: municipiPlaEstany,
})

const SENSE_HORA: Hores = { horaInici: null, horaFi: null }

// --------------------------------------------------------------------------
// Cultura Banyoles i Centre Cívic de Porqueres (Eventis). Permeten tot menys `?goto=` i `?vista=`.

interface WebEventis {
  llista: string
  font: string
  fontNom: string
  prefix: string
  // On és, si el lloc no diu cap altre poble.
  municipi: string
  titol: (titol: string, subtitol: string, categories: string[], text: string) => string
  // Si la fitxa no diu el lloc.
  lloc?: (subtitol: string, categories: string[]) => string | null
}

const ALHORA = 3 // mig mega per fitxa
const MAX_SESSIONS = 5 // en un sol dia; un espectacle infantil en pot fer quatre

// De quin tipus és l'acte, quan el títol només és el de l'obra. «Teatre i dansa» no diu quina de les dues.
const TIPUS: [categoria: string, tipus: string][] = [
  ['1002', 'Exposició'],
  ['1006', 'Visita guiada'],
  ['1001', 'Concert'],
  ['1000', 'Teatre'],
  ['1007', 'Xerrada'],
  ['1010', 'Presentació'],
  ['1011', 'Cinema'],
]

// Els cicles, que es diuen sempre igual: el que canvia és el subtítol.
const CICLE =
  /^(tardes de ciencia|dijous culturals|club de lectura|contes i mots|minimot|.*mostra de cinema)/
const TIPUS_AL_SUBTITOL = /^(hora del conte|contes en angles|biblionadons)/

function titolCultura(titol: string, subtitol: string, categories: string[], text: string): string {
  const [net, sub] = [normalitza(titol), normalitza(subtitol)]
  if (sub && CICLE.test(net)) return `${titol}: ${subtitol}`
  if (TIPUS_AL_SUBTITOL.test(sub)) return `${subtitol}: ${titol}`
  const tipus = TIPUS.find(([categoria]) => categories.includes(categoria))?.[1]
  if (tipus === 'Exposició') {
    if (/exposici/.test(net)) return titol
    return sub.startsWith('exposicio documental')
      ? `Exposició documental: ${titol}`
      : `Exposició: ${titol}`
  }
  if (!tipus || /^visita\b/.test(net) || classificaAgenda(titol).length) return titol
  // Que ho decideixi qui llegeixi la fitxa.
  if (tipus === 'Teatre' && /\bdansa\b/.test(normalitza(text))) return titol
  return `${tipus}: ${titol}`
}

// «ds. 02.01.27», «Del ds. 17.10.26 al ds. 17.04.27».
const diesCurts = (text: string) =>
  [...text.matchAll(/\b(\d\d)\.(\d\d)\.(\d\d)\b/g)].map(([, d, m, a]) => `20${a}-${m}-${d}`)

// «MARIA JOVER I GERARD FRANCH», amb «Un mal normal» a sota; «VISITA GUIADA - GENER», amb el lloc.
function titolPorqueres(titol: string, subtitol: string): string {
  const net = titol
    .toLowerCase()
    .replace(/(^|[ .])(?!(?:i|de|del|la|les|els?) )\p{L}/gu, (lletra) => lletra.toUpperCase())
    .replace(
      /^Visita Guiada - (?:Gener|Febrer|Març|Abril|Maig|Juny|Juliol|Agost|Setembre|Octubre|Novembre|Desembre)$/,
      'Visita guiada'
    )
    .replace(/^Visita Guiada - /, 'Visita guiada ')
    .replace(/^la /, 'La ')
  return subtitol ? `${net}: ${subtitol}` : net
}

const CULTURA: WebEventis = {
  llista: 'https://cultura.banyoles.cat/ca/programacio.html',
  font: `${FONT}-cultura-banyoles`,
  fontNom: 'Cultura Banyoles',
  prefix: 'cb',
  municipi: BANYOLES,
  titol: titolCultura,
}
const CENTRE_CIVIC: WebEventis = {
  // Sense els tallers de tot el curs, que són en una altra llista.
  llista: 'https://www.centrecivicporqueres.cat/ca/programacio/c/activitats-28.html',
  font: `${FONT}-centre-civic`,
  fontNom: 'Centre Cívic de Porqueres',
  prefix: 'ccp',
  municipi: PORQUERES,
  titol: titolPorqueres,
  // El Rerelteló (categoria 33) es fa sempre al Centre Cívic; les visites diuen on al subtítol.
  lloc: (subtitol, categories) =>
    categories.includes('33') ? 'Centre Cívic' : /^estudi taller/i.test(subtitol) ? subtitol : null,
}

// Els actes d'una fitxa: un per sessió, o un de sol si no diuen l'hora o el lloc.
function actesEventis(web: WebEventis, html: string, url: string): Acte[] {
  const id = /\/c\/(\d+)-/.exec(url)![1]!
  const fitxa = html.slice(html.indexOf('<div id="fitxa"'))
  const camp = (patro: RegExp) => textPla(patro.exec(fitxa)?.[1] ?? '')
  const titol = camp(/<h1 class="titol[^>]*>([\s\S]*?)<\/h1>/)
  if (!titol) throw new Error(`la fitxa ha canviat: ${url}`)
  const text = [
    /<div class="descrip[\s\S]*?(?=<div class="categories")/,
    /<div id="fitxa_content"[\s\S]*?(?=<div id="contenidor-funcions"|<div class="h3 relacionats")/,
  ]
    .map((patro) => textNet(patro.exec(fitxa)?.[0] ?? ''))
    .join(' ')
    .trim()
  const categories = [...fitxa.matchAll(/class="[^"]*\bcat_small_(\d+)"/g)].map(([, c]) => c!)
  const subtitol = camp(
    /<h1 class="titol[^>]*>[\s\S]*?<\/h1>\s*<h2 class="subtitol[^>]*>([\s\S]*?)<\/h2>/
  )
  const comu = {
    titol: web.titol(titol, subtitol, categories, `${subtitol} ${text}`),
    municipiCodi: web.municipi,
    font: web.font,
    fontNom: web.fontNom,
    fontUrl: url,
    text,
  }

  // Quan el lloc no és un dels seus espais, només el diu el text («Lloc: Claustre del Monestir»).
  const llocDelText = textPla(
    /Lloc ?:(?:<[^>]+>|&nbsp;|\s)*([^<]+)/.exec(
      /<div class="descrip[\s\S]*?(?=<div id="contenidor-funcions"|<div class="h3 relacionats")/.exec(
        fitxa
      )?.[0] ?? ''
    )?.[1] ?? ''
  ).replace(/\.$/, '')
  const sessions = eventsLd(html)
    .filter((e) => e.startDate)
    .map((e) => ({
      dia: e.startDate!.slice(0, 10),
      // «20:57» és l'hora en què van crear la fitxa, no la de l'acte.
      hora: /:\d[05]:/.test(e.startDate!) ? horaDe(e.startDate!) : null,
      lloc:
        textPla(e.location?.name ?? '') || llocDelText || web.lloc?.(subtitol, categories) || null,
    }))
    .sort((a, b) => `${a.dia}${a.hora}`.localeCompare(`${b.dia}${b.hora}`))
  if (sessions.length && sessions.every((s) => s.hora && s.lloc)) {
    const perDia = new Map<string, typeof sessions>()
    for (const s of sessions) perDia.set(s.dia, [...(perDia.get(s.dia) ?? []), s])
    return [...perDia].flatMap(([dia, delDia]) =>
      // Una visita cada quart d'hora és un sol acte, des de la primera.
      (delDia.length > MAX_SESSIONS ? delDia.slice(0, 1) : delDia).map(({ hora, lloc }, i) => ({
        ...comu,
        dataInici: dia,
        dataFi: dia,
        horaInici: hora,
        horaFi: null,
        lloc,
        // La vil·la romana de Vilauba és a Camós.
        municipiCodi: municipiDelText(lloc ?? '') ?? web.municipi,
        fontId: `${web.prefix}-${id}-${dia}${i ? `-${i + 1}` : ''}`,
      }))
    )
  }

  const exposicio = categories.includes('1002')
  // Més avall hi ha les activitats relacionades, amb les seves dates.
  const capcalera = /\b[Dd]el \p{L}{2}\. [\d.]+ al \p{L}{2}\. [\d.]+/u.exec(
    textPla(fitxa.slice(0, 60_000))
  )
  const dies = [
    ...(exposicio ? diesCurts(capcalera?.[0] ?? '') : []),
    ...sessions.map((s) => s.dia),
  ].sort()
  if (!dies.length) {
    console.warn(`  · ${web.fontNom}, fitxa sense data: ${url} (${titol})`)
    return []
  }
  const [primer] = sessions
  return [
    {
      ...comu,
      // Una visita que es fa des de fa anys: compta des de la propera data.
      dataInici: exposicio ? dies[0]! : (primer?.dia ?? dies[0]!),
      dataFi: dies.at(-1)!,
      ...SENSE_HORA,
      lloc: primer?.lloc ?? null,
      fontId: `${web.prefix}-${id}`,
    },
  ]
}

async function baixaEventis(web: WebEventis, avui: string): Promise<Acte[]> {
  const llista = await baixaText(web.llista, NAVEGADOR)
  const cua = [
    ...new Set(
      [...llista.matchAll(/data-open-espectacle="(https:[^"]+\/programacio\/c\/\d+-[^"]+)"/g)].map(
        ([, url]) => url!
      )
    ),
  ]
  if (!cua.length) throw new Error('la llista ha canviat')
  const actes: Acte[] = []
  const treballa = async () => {
    for (let url = cua.pop(); url; url = cua.pop()) {
      const html = await baixaFitxa(url)
      if (html) actes.push(...actesEventis(web, html, url))
    }
  }
  await Promise.all(Array.from({ length: ALHORA }, treballa))
  if (!actes.length) throw new Error('les fitxes han canviat')
  // Una visita amb una data cada mes o dos no és cap oferta permanent: també s'ha de llegir.
  const esVisita = (a: Acte) =>
    !a.horaInici && a.dataFi > a.dataInici && a.titol.startsWith('Visita')
  const vigents = limitaRepetits(actes, avui)
  return [
    ...directesOFitxes(vigents.filter((a) => !esVisita(a))),
    ...vigents.filter((a) => esVisita(a) && a.dataFi >= avui).map(perLlegir),
  ]
}

// --------------------------------------------------------------------------
// Turisme Pla de l'Estany (Events Manager)

const TURISME = 'https://turisme.plaestany.cat/agenda/'
const MESOS_CURTS = 'gen febr març abr maig juny jul ag set oct nov des'.split(' ')

// «02 gen., 2027».
function diaTurisme(text: string): string | null {
  const [, dia = '', mes = '', any] = /(\d{1,2}) ([\p{L}]+)\.?,? (\d{4})/u.exec(text) ?? []
  const m = MESOS_CURTS.findIndex((curt) => mes && curt.slice(0, 3) === mes.slice(0, 3))
  return m < 0 ? null : `${any}-${String(m + 1).padStart(2, '0')}-${dia.padStart(2, '0')}`
}

async function baixaTurisme(): Promise<Acte[]> {
  const html = await baixaText(TURISME, NAVEGADOR)
  const targetes = html.split('<div class="data_act">').slice(1)
  if (!targetes.length) throw new Error('la llista ha canviat')
  const resultats: Acte[] = []
  for (const targeta of targetes) {
    const url = /<h5><a href="([^"]+)"/.exec(targeta)?.[1]
    const titol = textPla(/<h5>([\s\S]*?)<\/h5>/.exec(targeta)?.[1] ?? '')
    const dies = targeta.slice(0, targeta.indexOf('</div>'))
    const dataInici = diaTurisme(dies)
    if (!url || !dataInici) {
      console.warn(`  · Turisme Pla de l'Estany, data no reconeguda: «${textPla(dies)}» (${titol})`)
      continue
    }
    const fitxa = await baixaFitxa(url)
    if (fitxa === null) continue // ja ho ha dit
    const cos =
      /<div class="content-esdeveniment">([\s\S]*?)(?=<div style="border-top)/.exec(fitxa)?.[1] ??
      ''
    const quan = textPla(/Date\(s\) -([\s\S]*?)<\/p>/.exec(fitxa)?.[1] ?? '')
    const dataFi = diaTurisme(/\d{4} - (\d.*)/.exec(quan)?.[1] ?? '') ?? dataInici
    const lloc = textPla(/Lloc:([\s\S]*?)<\/p>/.exec(cos)?.[1] ?? '')
    resultats.push({
      titol,
      dataInici,
      dataFi,
      horaInici:
        dataFi === dataInici
          ? horaDe(/Hora: <i>(\d\d:\d\d)<\/i>/.exec(targeta)?.[1]?.replace('00:00', ''))
          : null,
      horaFi: null,
      lloc: lloc || null,
      municipiCodi: municipiDelText(lloc) ?? municipiDelText(titol),
      font: `${FONT}-turisme`,
      fontId: `tpe-${slug(new URL(url).pathname.split('/')[2] ?? '')}`,
      fontNom: "Turisme Pla de l'Estany",
      fontUrl: url,
      cartell: /<img src='([^']+)'/.exec(targeta)?.[1],
      text: textNet(cos),
    })
  }
  return directesOFitxes(
    // Sense poble, que el digui el text de la fitxa.
    resultats.map((a) => (a.municipiCodi ? a : { ...a, lloc: null }))
  )
}

// --------------------------------------------------------------------------
// Calendaris de Google. L'adreça que es veu a l'Agenda és la de la web de l'ajuntament.

const calendari = (codi: string, web: string, adreca: string): MunicipiPlone => ({
  codi,
  nom: nomPlaEstany(codi),
  base: web,
  ical: `https://calendar.google.com/calendar/ical/${encodeURIComponent(adreca)}/public/basic.ics`,
  horesUtc: true,
  ambText: true,
})

const CAL_FONTCOBERTA = calendari(
  FONTCOBERTA,
  'https://fontcoberta.cat/agenda/',
  'ajuntamentdefontcoberta@gmail.com'
)
const CAL_SERINYA = calendari(
  SERINYA,
  'https://serinya.cat/',
  'r7j7dop8k8edo563bo54a0at58@group.calendar.google.com'
)

async function baixaCalendari(m: MunicipiPlone, nom: string): Promise<Acte[]> {
  const actes = await baixaPlone(m, `${FONT}-${nom}`)
  return directesOFitxes(
    actes
      // El que es repeteix són classes i serveis.
      .filter((a) => !('repetitFins' in a))
      .map((a) => {
        // «Nadal a Serinyà: Cavalcada de Reis», «PAVELLÓ: DONACIÓ DE SANG».
        const titol = a.titol.replace(/^Nadal a Serinyà: /i, '')
        const [, recinte, resta] = /^(pavelló): ?(.+)$/i.exec(titol) ?? []
        return {
          ...a,
          titol: resta ?? titol,
          // «Pavelló Municipal Serinyà, Plaça de l'Ajuntament, 6, 17852 Serinyà, …».
          lloc:
            a.lloc
              ?.split(',')[0]
              ?.trim()
              .replace(/(?<=Municipal) Serinyà$/, '') || (recinte ? 'Pavelló' : null),
        }
      })
  )
}

// --------------------------------------------------------------------------
// Centre d'Estudis Comarcals. El municipi no surt al lloc: és Banyoles (el Tint), menys a les sortides,
// que el diuen al títol i només posen on és la trobada.

async function baixaCec(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://cecbanyoles.cat',
      font: `${FONT}-cec`,
      fontNom: 'Centre d’Estudis Comarcals de Banyoles',
      municipi: () => null,
      desDe: avui,
    },
    avui
  )
  return directesOFitxes(
    actes
      .filter((a) => !/fora de la comarca/i.test(a.titol))
      .map((a) => {
        const sortida = /^lloc de trobada/i.test(a.lloc ?? '')
        return {
          ...a,
          lloc: sortida ? null : a.lloc === 'Tint' ? 'El Tint' : a.lloc,
          municipiCodi: sortida ? municipiDelText(a.titol) : BANYOLES,
        }
      })
  )
}

// --------------------------------------------------------------------------
// Banyoles: Turisme, Museus i Reis. Fitxes per llegir.

const TURISME_BANYOLES = 'https://turisme.banyoles.cat'

async function baixaTurismeBanyoles(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${TURISME_BANYOLES}/ca-es/agenda`, NAVEGADOR)
  if (!html.includes('class="agenda-list')) throw new Error('la llista ha canviat')
  const resultats: Acte[] = []
  for (const targeta of html.split('<div class="agenda-item').slice(1)) {
    const [, url, id, dia = ''] = /href='([^']+\/item\/(\d+)\/d\/(\d{8}))'/.exec(targeta) ?? []
    if (!url) continue
    const quan = textPla(
      [...targeta.matchAll(/<span class="d-block small">([\s\S]*?)<\/span>/g)].at(-1)?.[1] ?? ''
    )
    const delEnllac = `${dia.slice(4)}-${dia.slice(2, 4)}-${dia.slice(0, 2)}`
    const dates = datesProperes(quan, avui)
    const fitxa = await baixaFitxa(url)
    resultats.push(
      perLlegir({
        titol: textPla(
          /<span class="agenda-title[^>]*>([\s\S]*?)<\/span>/.exec(targeta)?.[1] ?? ''
        ),
        dataInici: dates[0]?.dataInici ?? delEnllac,
        dataFi: dates.at(-1)?.dataFi ?? delEnllac,
        font: `${FONT}-turisme-banyoles`,
        fontId: `tb-${id}`,
        fontNom: 'Turisme Banyoles',
        fontUrl: url,
        cartell: new URL(
          /<img src="([^"]+)"/.exec(targeta)?.[1]?.replace(/&amp;/g, '&') ?? url,
          TURISME_BANYOLES
        ).href,
        text:
          fitxa &&
          textNet(/<div class="fitxa_sheet">[\s\S]*?(?=Comparteix)/.exec(fitxa)?.[0] ?? ''),
      })
    )
  }
  return resultats.filter((a) => !noEsActe(a))
}

const MUSEUS = 'https://www.museusdebanyoles.cat'

async function baixaMuseus(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${MUSEUS}/VISITANS/Activitats`, NAVEGADOR)
  if (!html.includes('MuseusListArticles')) throw new Error('la llista ha canviat')
  const resultats: Acte[] = []
  for (const [, id, titol = ''] of html.matchAll(
    /<h2><a href="\/tabid\/105\/Default\.aspx\?id=(\d+)">([\s\S]*?)<\/a><\/h2>/g
  )) {
    const url = `${MUSEUS}/tabid/105/Default.aspx?id=${id}`
    const fitxa = await baixaFitxa(url)
    if (fitxa === null) continue
    const cos = /<span class="hidden">Show Details<\/span>([\s\S]*?)<script>/.exec(fitxa)?.[1] ?? ''
    const quan = textPla(/<strong>([\s\S]*?)<\/strong>/.exec(cos)?.[1] ?? '')
    const dates = datesProperes(quan, avui)
    resultats.push(
      perLlegir({
        titol: netejaTitular(textPla(titol), BANYOLES),
        // La llista només porta les properes: sense data que s'entengui, la dirà el text.
        dataInici: dates[0]?.dataInici ?? avui,
        dataFi: dates.at(-1)?.dataFi ?? `${avui.slice(0, 4)}-12-31`,
        font: `${FONT}-museus`,
        fontId: `mus-${id}`,
        fontNom: 'Museus de Banyoles',
        fontUrl: url,
        text: textNet(cos),
      })
    )
  }
  return resultats.filter((a) => !noEsActe(a))
}

// Una sola pàgina amb tot el programa, que canvia cada any. Fora de temporada hi queda la de l'any passat.
async function baixaReis(avui: string): Promise<Acte[]> {
  const mes = Number(avui.slice(5, 7))
  if (mes > 1 && mes < 12) return []
  const any = Number(avui.slice(0, 4)) + (mes === 12 ? 1 : 0)
  const html = await baixaText('https://festesbanyoles.cat/', NAVEGADOR)
  const text = textNet(/<body[\s\S]*/.exec(html)?.[0] ?? '')
  if (!/cavalcada/i.test(text)) throw new Error('la pàgina ha canviat')
  return [
    perLlegir({
      titol: 'Reis a Banyoles',
      dataInici: `${any - 1}-12-01`,
      dataFi: `${any}-01-06`,
      font: `${FONT}-reis`,
      fontId: `reis-${any}`,
      fontNom: 'Festes Banyoles',
      fontUrl: 'https://festesbanyoles.cat/',
      text,
    }),
  ].filter((a) => a.dataFi >= avui)
}

// --------------------------------------------------------------------------
// Notícies

const AMB_GIRONA: Record<string, string> = {
  '170353': 'camos',
  '170561': 'cornelladelterri',
  '170583': 'crespia',
  '170656': 'esponella',
  [FONTCOBERTA]: 'fontcoberta',
  '171236': 'palol',
  [PORQUERES]: 'porqueres',
  '171740': 'santmiqueldecampmajor',
  [SERINYA]: 'serinya',
  '172180': 'vilademuls',
}
// Porqueres publica de cop tots els actes del mes.
const MAX_PAGINES = 4

const NOTICIES: WebNoticies[] = [
  {
    codi: BANYOLES,
    fontNom: nomAjuntament('Banyoles'),
    baixa: () => noticiesPlone('https://www.banyoles.cat'),
  },
  ...Object.entries(AMB_GIRONA).map(([codi, web]) => ({
    codi,
    fontNom: nomAjuntament(nomPlaEstany(codi)),
    baixa: (des: string) => noticiesGirona(web, des, MAX_PAGINES),
  })),
]

// --------------------------------------------------------------------------

export const PLA_ESTANY: Comarca = {
  codi: CODI,
  fonts: [
    ['cultura-banyoles', (avui) => baixaEventis(CULTURA, avui)],
    ['centre-civic', (avui) => baixaEventis(CENTRE_CIVIC, avui)],
    ['turisme', baixaTurisme],
    ['fontcoberta', () => baixaCalendari(CAL_FONTCOBERTA, 'fontcoberta')],
    ['serinya', () => baixaCalendari(CAL_SERINYA, 'serinya')],
    ['cec', baixaCec],
    ['turisme-banyoles', baixaTurismeBanyoles],
    ['museus', baixaMuseus],
    ['reis', baixaReis],
    [
      'noticies',
      async (avui) =>
        (await baixaNoticies(NOTICIES, `${FONT}-noticies`, avui)).filter(
          // Palol hi posa el programa de cada mes: «L'agenda d'activitats d'aquest desembre».
          (n) => (esActe(n) && !TRAMITS.test(n.titol)) || /^L.agenda d.activitats d/i.test(n.titol)
        ),
    ],
    [
      'generalitat',
      async (avui) =>
        directesOFitxes(
          await baixaGeneralitat({
            comarca: 'pla-de-l-estany',
            font: `${FONT}-generalitat`,
            avui,
            municipiDe: (text) => municipiPlaEstany(text.replace(/-/g, ' ')),
          })
        ),
    ],
    [
      'surtdecasa',
      (avui) =>
        baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiPlaEstany,
          edicio: 'girona',
          perLlegir: true,
        }),
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: poblePlaEstany,
  municipiDe: municipiPlaEstany,
  llocDe: llocPlaEstany,
  // «Els Pastorets de Banyoles», «Cavalcada de reis a Serinyà».
  enCatala: (titol) =>
    normalitza(titol)
      .replace(
        /\b(?:(?:al?|del?) |d)?(?:banyoles|camos|crespia|esponella|fontcoberta|porqueres|serinya|vilademuls|vilavenut)\b/g,
        ''
      )
      .trim(),
  generics:
    'actiu biblioteca ciencia cicle cinema club concert conte dansa diversitat documental espectacle exposicio familia familiar festa festival guiada inauguracio infantil lectura llibre monestir mostra museu musica musical nadal presentacio reial reis sessio sobre taller tardes teatre vermut visita xerrada'.split(
      ' '
    ),
  unActePerFitxa: [CULTURA.font, CENTRE_CIVIC.font],
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
