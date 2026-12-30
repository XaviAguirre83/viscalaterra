// Les fonts de l'agenda del Ripollès, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Ripollès Turisme: la més completa. La llista només ensenya 16 actes; els altres surten del mapa
//    del web. Va per llegir: l'hora i el programa bons són al text o al cartell.
//  - Vall de Camprodon (valldecamprodon.online): els sis pobles de la vall, una pàgina per mes. El lloc
//    només és a la fitxa. El que dura més d'un dia, per llegir.
//  - Ripoll: iCal de The Events Calendar (l'API és tancada). El cinema i el que dura més d'un dia, per
//    llegir: les sessions són al cartell.
//  - Campdevànol: calendari públic d'Outlook, en iCal. El lloc va al títol.
//  - Sant Joan de les Abadesses: JEvents (Joomla), una pàgina per mes.
//  - Notícies dels ajuntaments. Tretze tenen la web de la Diputació de Girona, on l'agenda i les
//    notícies surten juntes al canal RSS, amb el text sencer. A Camprodon i Llanars, els actes només
//    surten a les notícies o a la web de la vall.
//  - Molló (Wix): notícies, i una pàgina fixa per a cada festa, amb el cartell de l'any.
//  - Generalitat i Surt de Casa.

import type { Acte } from './agenda-aparella'
import {
  baixaPlone,
  decodeEntitats,
  esActe,
  esRecinte,
  limitaRepetits,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import { baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesRss,
  perLlegir,
  suma,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { horariDinsText, MESOS } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import { llocRipolles, municipiDelText, municipiRipolles, pobleRipolles } from './pobles-ripolles'

const CODI = 'ripolles'
const FONT = `agenda-${CODI}`

// --------------------------------------------------------------------------
// Ripollès Turisme

const TURISME = 'https://ripollesturisme.cat'
// Les fitxes no diuen quan es van publicar: es llegeixen les tocades fa poc.
const DIES_ENRERE = 120

const iso = (dia: string) => dia.split('/').reverse().join('-')

// El primer dia i l'últim: «Dijous, 31 Desembre 2026 a les 17:00», «Del 05/12/2026 al 10/01/2027», «a
// les 18:00 els dies 23/01/2027, 20/03/2027». El dia escrit amb lletres és el de la inauguració, o una
// resta d'una edició anterior, quan també n'hi ha amb xifres.
function diesTurisme(text: string): string[] {
  const xifres = [...text.matchAll(/\d\d\/\d\d\/\d{4}/g)].map(([dia]) => iso(dia)).sort()
  if (xifres.length) return xifres
  const [, dia = '', mes = '', any] = /(\d{1,2}) (\p{L}+) (\d{4})/u.exec(text) ?? []
  const numMes = MESOS.split(' ').indexOf(normalitza(mes)) + 1
  return any && numMes ? [`${any}-${String(numMes).padStart(2, '0')}-${dia.padStart(2, '0')}`] : []
}

function fitxaTurisme(url: string, html: string): Acte | null {
  const cos = html.slice(html.search(/<div class="fitxa-agenda-img">/)).split('Comparteix</h2>')[0]!
  const dies = diesTurisme(textPla(/<li class="cal">([\s\S]*?)<\/li>/.exec(cos)?.[1] ?? ''))
  const titol = textPla(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '')
  if (!titol || !dies.length) return null
  return perLlegir({
    titol,
    dataInici: dies[0]!,
    dataFi: dies.at(-1)!,
    font: `${FONT}-comarcal`,
    fontId: `rt-${slug(decodeURIComponent(url.split('/activitat/')[1] ?? ''))}`,
    fontNom: 'Ripollès Turisme',
    fontUrl: url,
    cartell: /<noscript><img[^>]* src="([^"]+\/uploads\/[^"]+)"/.exec(cos)?.[1],
    text: textNet(cos),
  })
}

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const des = suma(avui, -DIES_ENRERE)
  const index = await baixaText(`${TURISME}/sitemap_index.xml`, NAVEGADOR)
  const mapes = index.match(/https:[^<]+\/activitat-sitemap\d*\.xml/g) ?? []
  if (!mapes.length) throw new Error('el mapa del web ha canviat')
  const urls = new Map<string, string>()
  const apunta = (url: string) => urls.set(decodeURIComponent(url), url)
  for (const mapa of mapes) {
    const xml = await baixaText(mapa, NAVEGADOR)
    for (const [, url = '', dia = ''] of xml.matchAll(
      /<loc>([^<]+)<\/loc>\s*<lastmod>(\d{4}-\d\d-\d\d)/g
    ))
      if (url.startsWith(`${TURISME}/activitat/`) && !url.endsWith('/activitat/') && dia >= des)
        apunta(url)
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
    if (html === null) continue // ja ho ha dit
    const fitxa = fitxaTurisme(url, html)
    if (fitxa) resultats.push(fitxa)
    else console.log(`  · Ripollès Turisme, fitxa sense data: ${url}`)
  }
  if (!resultats.length) throw new Error('cap acte a les fitxes (ha canviat la pàgina?)')
  return resultats
}

// --------------------------------------------------------------------------
// Vall de Camprodon

const VALL = 'https://www.valldecamprodon.online/ca/agenda'
// El lloc, de vegades, només és el poble. I n'hi ha títols que l'hi porten al final: «Cavalcada dels
// Reis a Molló!».
const POBLES_VALL = new Set(
  'Camprodon,Llanars,Molló,Sant Pau de Segúries,Setcases,Vilallonga de Ter'.split(',')
)
const MESOS_ENDAVANT = 4
const POBLE_AL_FINAL = new RegExp(` a (?:${[...POBLES_VALL].join('|')})$`)
const ALHORA = 3
const MESOS_CURTS = 'gen feb mar abr mai jun jul ago set oct nov des'.split(' ')

// Els mesos que es miren, amb l'actual.
const mesosEndavant = (avui: string, quants: number) =>
  Array.from({ length: quants }, (_, i) =>
    new Date(Date.UTC(Number(avui.slice(0, 4)), Number(avui.slice(5, 7)) - 1 + i, 15))
      .toISOString()
      .slice(0, 10)
  )

// «2 gen - 18:30 h», «18 oct - 10 gen». L'any no hi és: surt del mes de la pàgina. El gener, de
// vegades, hi és en anglès.
function diesVall(text: string, mesPagina: string) {
  const [, dia, mes, hora, diaFi = dia, mesFi = mes] =
    /^(\d{1,2}) (\p{L}{3})\p{L}*(?: - (?:(\d{1,2}:?\d{0,2}) h|(\d{1,2}) (\p{L}{3})\p{L}*))?$/u.exec(
      text
    ) ?? []
  const num = (nom = '') => MESOS_CURTS.indexOf(nom === 'jan' ? 'gen' : nom) + 1
  if (!dia || !num(mes) || !num(mesFi)) return null
  const any = Number(mesPagina.slice(0, 4))
  const anyFi = num(mesFi) < Number(mesPagina.slice(5, 7)) ? any + 1 : any
  const data = (a: number, m: number, d = '') =>
    `${a}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`
  return {
    dataInici: data(num(mes) > num(mesFi) ? anyFi - 1 : anyFi, num(mes), dia),
    dataFi: data(anyFi, num(mesFi), diaFi),
    hora: horaDe(hora && (hora.includes(':') ? hora : `${hora}:00`).padStart(5, '0')),
  }
}

function fitxaVall({ hora, ...acte }: Acte & { hora: string | null }, html: string): Acte {
  const cos = html.slice(html.search(/<h1/)).split('Comparteix:')[0]!
  const text = textNet(cos)
  if (!hora || acte.dataFi > acte.dataInici) {
    const cartell = /<figure>\s*<img[^>]* src="([^"]+)"/.exec(cos)?.[1]
    return perLlegir({ ...acte, cartell, text })
  }
  const lloc = textPla(/Lloc:\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/.exec(cos)?.[1] ?? '')
  const horari = horariDinsText(text)
  return {
    ...acte,
    ...netejaHores(hora, horari?.horaInici === hora ? horari.horaFi : null, true),
    lloc: lloc && !POBLES_VALL.has(lloc) ? lloc : null,
  }
}

async function baixaVall(avui: string): Promise<Acte[]> {
  const llista = new Map<string, Acte & { hora: string | null }>()
  for (const mes of mesosEndavant(avui, MESOS_ENDAVANT)) {
    const [any, m] = mes.split('-')
    const html = await baixaText(`${VALL}/${Number(m)}/${any}`, NAVEGADOR)
    const articles = html.match(/<article class="c-posts__article[\s\S]*?<\/article>/g) ?? []
    if (!articles.length && mes.slice(0, 7) === avui.slice(0, 7))
      throw new Error('la llista ha canviat')
    for (const article of articles) {
      const [, url = '', id = ''] =
        /href="(https:[^"]+\/activitat\/(\d+)\/[^"]*)"/.exec(article) ?? []
      const camp = (patro: RegExp) => textPla(patro.exec(article)?.[1] ?? '')
      const dies = diesVall(camp(/item-day-momth[^>]*>([\s\S]*?)<\/span>/), mes) // «Cada dia»: museus
      const titol = camp(/<h2>([\s\S]*?)<\/h2>/)
        .replace(/!+$/, '')
        .replace(POBLE_AL_FINAL, '')
      if (!id || !titol || !dies || dies.dataFi < avui || llista.has(id)) continue
      llista.set(id, {
        titol,
        ...dies,
        horaInici: null,
        horaFi: null,
        lloc: null,
        municipiCodi: municipiRipolles(camp(/<b>([\s\S]*?)<\/b>/)),
        font: `${FONT}-vall`,
        fontId: `vcc-${id}`,
        fontNom: 'Vall de Camprodon',
        fontUrl: url,
      })
    }
  }
  const actes = [...llista.values()].filter(
    (a) => esActe(a) && !TRAMITS.test(a.titol) && !/\bpermanent\b/i.test(a.titol)
  )
  const cua = limitaRepetits(actes, avui) as typeof actes
  const resultats: Acte[] = []
  const treballa = async () => {
    for (let acte = cua.shift(); acte; acte = cua.shift()) {
      const html = await baixaFitxa(acte.fontUrl)
      if (html !== null) resultats.push(fitxaVall(acte, html)) // si és null, ja ho ha dit
    }
  }
  await Promise.all(Array.from({ length: ALHORA }, treballa))
  return resultats
}

// --------------------------------------------------------------------------
// Ripoll i Campdevànol: iCal

async function baixaRipoll(): Promise<Acte[]> {
  const base = 'https://ripoll.cat'
  const actes = await baixaPlone(
    { codi: '171479', nom: 'Ripoll', base, ical: `${base}/activitats/?ical=1` },
    `${FONT}-ripoll`
  )
  return actes.filter(esActe).map((a): Acte => {
    // «Cinema Comtal, C. dels Pirineus, 8, Ripoll…». Sense recinte, diu «Girona».
    const lloc = a.lloc?.split(',')[0]?.trim()
    const acte = {
      ...a,
      lloc: lloc && lloc !== 'Girona' ? lloc : null,
      // L'UID porta l'hora: si la canvien, ha de continuar sent el mateix acte.
      fontId: `rip-${/^plone-(\d+)-/.exec(a.fontId)?.[1] ?? a.fontId}`,
    }
    return a.dataFi > a.dataInici || /\bcinema\b/i.test(a.titol) ? perLlegir(acte) : acte
  })
}

const OUTLOOK =
  'https://outlook.office365.com/owa/calendar/9f2606ca7eff49218c5a5b579f58ec79@campdevanol.org/615d7612a3204b0f86c97941af70ae596128456233570639051/calendar.ics'

async function baixaCampdevanol(): Promise<Acte[]> {
  const base = 'https://campdevanol.cat/activitats/'
  const actes = await baixaPlone(
    { codi: '170366', nom: 'Campdevànol', base, ical: OUTLOOK },
    `${FONT}-campdevanol`
  )
  return actes.filter(esActe).map((a) => {
    // «Ball de diumenge a la Sala Diagonal».
    const [, titol, lloc] = /^(.+?) a (?:la |l['’]|el )?(.+)$/i.exec(a.titol) ?? []
    const ambLloc = titol && lloc && esRecinte(lloc)
    return {
      ...a,
      titol: ambLloc ? titol : a.titol,
      lloc: ambLloc ? lloc : a.lloc,
      fontId: a.fontId.replace(/^plone-/, 'cdv-'),
      // El calendari no té una adreça per acte.
      fontUrl: `${base}#${a.dataInici}-${slug(a.titol)}`,
    }
  })
}

// --------------------------------------------------------------------------
// Sant Joan de les Abadesses (JEvents): el títol i l'hora són a l'etiqueta de cada acte del mes, amb
// les entitats escapades dues vegades.

const JEVENTS = 'https://www.santjoandelesabadesses.com'

async function baixaSantJoan(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (const mes of mesosEndavant(avui, MESOS_ENDAVANT)) {
    const dia = mes.replace(/-/g, '/')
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
        municipiCodi: '171674',
        font: `${FONT}-sant-joan`,
        fontId: `jev-${id}`,
        fontNom: nomAjuntament('Sant Joan de les Abadesses'),
        fontUrl: `${JEVENTS}${cami}`,
      })
    }
  }
  return resultats.filter(esActe)
}

// --------------------------------------------------------------------------
// Molló: cada festa té una pàgina fixa, que l'ajuntament actualitza amb el programa de l'any. S'hi mira
// quan s'acosta; l'últim dia només serveix per saber fins quan és vigent.

const MOLLO = 'https://www.mollo.cat'
const FESTES_MOLLO = [
  ['nadal', 'Agenda de Nadal de Molló', '01-07'],
  ['reis', 'Cavalcada de Reis de Molló', '01-07'],
  ['festasantsebastia', 'Festa de Sant Sebastià de Molló', '01-31'],
] as const
const DIES_ABANS = 60

async function baixaMollo(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (const [pagina, titol, ultim] of FESTES_MOLLO) {
    const any = Number(avui.slice(0, 4))
    const dataFi = `${avui.slice(5) <= ultim ? any : any + 1}-${ultim}`
    const dataInici = suma(dataFi, -DIES_ABANS)
    if (dataInici > avui) continue
    const url = `${MOLLO}/${pagina}`
    const html = await baixaText(url, NAVEGADOR)
    const cos = html.slice(html.indexOf('id="PAGES_CONTAINER"')).split('id="SITE_FOOTER')[0]!
    if (cos.length === html.length) throw new Error('la web ha canviat')
    resultats.push(
      perLlegir({
        titol,
        dataInici,
        dataFi,
        font: `${FONT}-mollo`,
        fontId: `mollo-${pagina}-${dataFi.slice(0, 4)}`,
        fontNom: nomAjuntament('Molló'),
        fontUrl: url,
        cartell: /https:\/\/static\.wixstatic\.com\/media\/[^"/ ]+/.exec(cos)?.[0],
        text: textNet(cos),
      })
    )
  }
  return resultats
}

// --------------------------------------------------------------------------
// Notícies

// Tràmits i serveis que els ajuntaments pengen al mateix lloc que els actes.
const TRAMITS =
  /\b(banca|bancària) mòbil\b|mossos d['’]esquadra|\bdels mossos\b|\bfarmaciola\b|\bITV\b|\bimpostos\b|\bvoluminosos\b|\bcursos de català\b|\bsubvenci(ó|ons)\b|\bcalendari fiscal\b|\beleccions\b|\bpressupost(os)?\b|\bordenances\b|\bplens?\b|\bedicte\b|\btall de (llum|subministrament)|\bafectacions de trànsit\b|\bvacunació\b|\bprocés selectiu\b/i

const AMB_GIRONA: MunicipiPlone[] = [
  { codi: '170372', nom: 'Campelles', base: 'https://campelles.cat' },
  { codi: '170433', nom: 'Queralbs', base: 'https://ajqueralbs.cat' },
  { codi: '170806', nom: 'Gombrèn', base: 'https://gombren.cat' },
  { codi: '170963', nom: 'les Llosses', base: 'https://lesllosses.cat' },
  { codi: '171122', nom: 'Ogassa', base: 'https://ogassa.cat' },
  { codi: '171254', nom: 'Pardines', base: 'https://pardines.cat' },
  { codi: '171349', nom: 'Planoles', base: 'https://planoles.cat' },
  { codi: '171450', nom: 'Ribes de Freser', base: 'https://ajribesdefreser.cat' },
  { codi: '171707', nom: 'Vallfogona de Ripollès', base: 'https://vallfogona.cat' },
  { codi: '171772', nom: 'Sant Pau de Segúries', base: 'https://santpauseguries.cat' },
  { codi: '171925', nom: 'Setcases', base: 'https://setcases.cat' },
  { codi: '172018', nom: 'Toses', base: 'https://toses.cat' },
  { codi: '172240', nom: 'Vilallonga de Ter', base: 'https://vilallongadeter.cat' },
]
const AMB_WORDPRESS: MunicipiPlone[] = [
  { codi: '170366', nom: 'Campdevànol', base: 'https://campdevanol.cat' },
  { codi: '170391', nom: 'Camprodon', base: 'https://www.camprodon.cat' },
  { codi: '170911', nom: 'Llanars', base: 'https://www.llanars.cat' },
]

// Totes les de la Diputació són al mateix servidor, que talla si rep moltes peticions seguides: cada
// una espera que acabi l'anterior.
let torn: Promise<unknown> = Promise.resolve()
function enCua<T>(baixa: () => Promise<T>): Promise<T> {
  const resultat = torn.then(baixa)
  torn = resultat.catch(() => {})
  return resultat
}

const NOTICIES: WebNoticies[] = [
  ...AMB_GIRONA.map(({ codi, nom, base }) => ({
    codi,
    fontNom: nomAjuntament(nom),
    baixa: () => enCua(() => noticiesRss(`${base}/feed/`)),
  })),
  ...AMB_WORDPRESS.map(({ codi, nom, base }) => ({
    codi,
    fontNom: nomAjuntament(nom),
    baixa: (des: string) => entradesWordPress(base, 'posts', des),
  })),
  {
    codi: '171077',
    fontNom: nomAjuntament('Molló'),
    baixa: () => noticiesRss(`${MOLLO}/blog-feed.xml`),
  },
]

// --------------------------------------------------------------------------

export const RIPOLLES: Comarca = {
  codi: CODI,
  fonts: [
    ['turisme', baixaTurisme],
    ['vall', baixaVall],
    ['ripoll', baixaRipoll],
    ['campdevanol', baixaCampdevanol],
    ['sant-joan', baixaSantJoan],
    ['mollo', baixaMollo],
    [
      'noticies',
      async (avui) => {
        const noticies = await baixaNoticies(NOTICIES, `${FONT}-noticies`, avui)
        return noticies.filter((n) => esActe(n) && !TRAMITS.test(n.titol))
      },
    ],
    [
      'generalitat',
      (avui) =>
        baixaGeneralitat({
          font: `${FONT}-generalitat`,
          avui,
          municipiDe: municipiDelText,
          comarca: CODI,
        }),
    ],
    [
      'surtdecasa',
      async (avui) => {
        // El poble hi va en un camp propi i n'hi ha de tot el Pirineu: ha de ser exacte.
        const actes = await baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiRipolles,
          edicio: 'pirineus',
        })
        return actes.map(perLlegir)
      },
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleRipolles,
  municipiDe: municipiRipolles,
  llocDe: llocRipolles,
  // «Cap d'Any Ripoll 2027», «Els Pastorets de Ripoll». Sant Joan i el museu no diuen quin acte és:
  // les visites guiades al poble no són la Sant Silvestre.
  enCatala: (titol) =>
    normalitza(titol)
      .replace(
        /\b(?:(?:al?|del?) )?(?:campdevanol|camprodon|llanars|mollo|ripoll|sant joan de les abadesses|museu)\b/g,
        ''
      )
      .trim(),
  // Empresa de guies de muntanya.
  privats: /^nits màgiques\P{L}+a ull de ter/iu,
}
