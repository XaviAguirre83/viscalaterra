// Les fonts de l'agenda del Bages, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - L'Apuntador (lapuntador.cat), l'agenda de l'Ajuntament de Manresa: iCal de Plone. D'un acte que es
//    repeteix només en dona la propera data.
//  - Kursaal: el filtre de la programació torna un mes per petició, amb un JSON-LD per espectacle.
//  - Webs de la Diputació de Barcelona: agenda (`baixaWebDiba`) i notícies (canal RSS).
//  - Sant Fruitós i Sant Joan de Vilatorrada: iCal de Plone. El de Sant Joan és en una subcarpeta.
//  - Sant Vicenç de Castellet: llistat propi, paginat.
//  - Navàs: l'API del seu WordPress, amb l'inici i la fi en camps propis.
//  - Fonollosa: llistat propi, amb el dia; l'hora i el lloc són a la fitxa.
//  - Montserrat: l'agenda de l'Abadia (només el mes en curs) i la de Montserrat Visita, sense la
//    litúrgia. Una fitxa per títol, amb totes les dates.
//  - Cicle Gaudí, dades obertes de la Diputació (turisme i biblioteques), Generalitat, femturisme, Surt de
//    Casa i Bages Turisme.
//
// Cardona i Sallent tenen l'agenda buida, i les «fires i festes» de Cardona Turisme no porten data.
//
// El servidor de staging no arriba a res del que allotja la Diputació, ni a Fonollosa, i Sant Fruitós,
// Sant Joan i femturisme el bloquegen: aquestes fonts, i Surt de Casa, les baixa l'ordinador de
// l'usuari (recull.sh).

import { fetchAmbReintents } from './xarxa'
import type { Acte } from './acte'
import { baixaCicleGaudi, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  esActe,
  espera,
  netejaTitol,
  normalitza,
  slug,
  UA_NAVEGADOR,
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
import { baixaDadesDiba, baixaWebDiba } from './agenda-connectors-barcelona'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  noticiesPlone,
  noticiesRss,
  perLlegir,
  TRAMITS,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { horaDe, netejaHores } from './hores'
import { llocBages, municipiBages, MUNICIPIS_BAGES, nomBages, pobleBages } from './pobles-bages'

const CODI = 'bages'
const FONT = `agenda-${CODI}`

const BALSARENY = '080180'
const CARDONA = '080478'
const FONOLLOSA = '080847'
const MANRESA = '081136'
const MONISTROL = '081271'
const NAVARCLES = '081402'
const NAVAS = '081419'
const SALLENT = '081918'
const SANT_FRUITOS = '082135'
const SANT_JOAN = '082188'
const SANT_VICENC = '082628'

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomBages(codi),
  base,
})

// El nom de cada una és també el de la seva font.
const AMB_DIBA: Record<string, MunicipiPlone> = {
  aguilar: municipi('080023', 'https://www.aguilardesegarra.cat'),
  artes: municipi('080109', 'https://www.artes.cat'),
  avinyo: municipi('080121', 'https://www.avinyo.cat'),
  callus: municipi('080386', 'https://www.callus.cat'),
  castellbell: municipi('080538', 'https://www.castellbellielvilar.cat'),
  castellfollit: municipi('080594', 'https://www.castellfollitdelboix.cat'),
  castellgali: municipi('080615', 'https://www.castellgali.cat'),
  castellnou: municipi('080620', 'https://www.castellnoudebages.cat'),
  gaia: municipi('080902', 'https://www.gaia.cat'),
  guardiola: municipi('080983', 'https://www.santsalvadordeguardiola.cat'),
  marganell: municipi('082423', 'https://www.marganell.cat'),
  monistrol: municipi(MONISTROL, 'https://www.monistroldemontserrat.cat'),
  mura: municipi('081398', 'https://www.mura.cat'),
  navarcles: municipi(NAVARCLES, 'https://www.navarcles.cat'),
  pont: municipi('081825', 'https://www.elpont.cat'),
  rajadell: municipi('081786', 'https://www.rajadell.cat'),
  'sant-feliu': municipi('082129', 'https://www.santfeliusasserra.cat'),
  'sant-mateu': municipi('082299', 'https://www.santmateudebages.cat'),
  santpedor: municipi('081923', 'https://www.santpedor.cat'),
  suria: municipi('082747', 'https://www.suria.cat'),
  talamanca: municipi('082779', 'https://www.talamanca.cat'),
}
// Sense canal de notícies.
const SENSE_RSS = new Set(['suria'])
// Sense agenda, però amb notícies.
const NOMES_NOTICIES: Record<string, MunicipiPlone> = {
  balsareny: municipi(BALSARENY, 'https://www.balsareny.cat'),
  cardona: municipi(CARDONA, 'https://www.cardona.cat'),
  fonollosa: municipi(FONOLLOSA, 'https://www.fonollosa.cat'),
}

// El que no és cap acte: serveis, i classes i grups de cada setmana.
const SERVEIS =
  /\bbibliobus\b|oficina mobil|unitat mobil|caixer mobil|\bbanca\b|caixabank|deixalleria|voluminosos|^(horari )?consultori\b|^classes? de\b|^curs (de|d.)\b|^ple (municipal|ordinari|extraordinari|de l)|\btancat\b|^canvi d.?horari|^(obertes les )?(pre)?inscripcio|inscripcions obertes|^recollida |^servei |^pilates|^itv\b|emprendre|emprenedor|pla d.?empresa|assessorament|espai ocupacio|acompanyament psicologic|recollida d.?escombraries/

const { directesOFitxes } = filtreDeFitxes({ serveis: SERVEIS, municipiDe: municipiBages })

const vigent = (avui: string) => (a: { dataFi: string }) => a.dataFi >= avui

// --------------------------------------------------------------------------
// L'Apuntador i els Plone

const plone = async (m: MunicipiPlone, ical: string, font: string): Promise<Acte[]> =>
  directesOFitxes(await baixaPlone({ ...m, ical }, font))

async function baixaApuntador(): Promise<Acte[]> {
  const actes = await baixaPlone(
    {
      codi: MANRESA,
      nom: 'Manresa',
      base: 'https://lapuntador.cat',
      ical: 'https://lapuntador.cat/esdeveniments/@@event_listing_ical?mode=future',
    },
    `${FONT}-apuntador`
  )
  return directesOFitxes(actes.map((a) => ({ ...a, fontNom: 'L’Apuntador (Manresa)' })))
}

// --------------------------------------------------------------------------
// Kursaal

const WEB_KURSAAL = 'https://www.kursaal.cat'

async function baixaKursaal(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (let mes = 1; mes <= 12; mes++) {
    const res = await fetchAmbReintents(`${WEB_KURSAAL}/programacio/actes_filter`, 3, {
      method: 'POST',
      headers: {
        'User-Agent': UA_NAVEGADOR,
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `months=${String(mes).padStart(2, '0')}&genders=-1&cycleActs=-1`,
    })
    if (!res.ok) throw new Error(`Error ${res.status} baixant la programació del Kursaal`)
    const html = ((await res.json()) as unknown[]).filter((t) => typeof t === 'string').join('')
    for (const ev of eventsLd(html)) {
      const url = (ev as { url?: string }).url
      if (!ev.name || !ev.startDate || !url) continue
      const dataInici = ev.startDate.slice(0, 10)
      const dataFi = (ev.endDate ?? ev.startDate).slice(0, 10)
      if (dataFi < avui) continue
      const sala = ev.location?.name
      const fontId = `kur-${url.split('/').at(-1)}`
      actes.set(fontId, {
        titol: netejaTitol(ev.name.replace(/\s+/g, ' ')),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(ev.startDate), null, dataInici === dataFi),
        lloc: sala ? (sala.startsWith('Sala') ? `Kursaal - ${sala}` : sala) : 'Kursaal',
        municipiCodi: MANRESA,
        font: `${FONT}-kursaal`,
        fontId,
        fontNom: 'Teatre Kursaal',
        fontUrl: new URL(url, WEB_KURSAAL).href,
        text: textNet((ev as { description?: string }).description ?? ''),
      })
    }
    await espera(300)
  }
  if (!actes.size) throw new Error('cap espectacle al Kursaal (ha canviat la pàgina?)')
  return directesOFitxes([...actes.values()])
}

// --------------------------------------------------------------------------
// Sant Vicenç de Castellet: els propers a dalt i els passats a sota, paginats.

const WEB_SVC = 'https://www.svc.cat'

async function baixaSantVicenc(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  let targetes = 0
  for (let pagina = 1; pagina <= 10; pagina++) {
    const html = await baixaText(`${WEB_SVC}/agenda/esdeveniments/?page=${pagina}`, NAVEGADOR)
    const abans = actes.size
    for (const tros of html.split('card-title default-text').slice(1)) {
      const [, cami = '', titol = ''] = /href="([^"]+)">([\s\S]*?)<\/a>/.exec(tros) ?? []
      const quan = /(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)/.exec(tros)
      if (!cami || !quan) continue
      targetes++
      const [, dia, mes, any, hora] = quan
      const data = `${any}-${mes}-${dia}`
      if (data < avui) continue
      const lloc = textPla(
        /fa-map-marker-alt[^>]*><\/i><span[^>]*>([\s\S]*?)<\/span>/.exec(tros)?.[1] ?? ''
      )
      const organitza = textPla(
        /Organitza:<\/strong> <span>([\s\S]*?)<\/span>/.exec(tros)?.[1] ?? ''
      )
      actes.set(cami, {
        titol: textPla(titol),
        dataInici: data,
        dataFi: data,
        horaInici: hora === '00:00' ? null : horaDe(hora!),
        horaFi: null,
        lloc: lloc || null,
        municipiCodi: SANT_VICENC,
        font: `${FONT}-sant-vicenc`,
        fontId: `svc-${cami.split('/').filter(Boolean).at(-1)}`,
        fontNom: nomAjuntament(nomBages(SANT_VICENC)),
        fontUrl: `${WEB_SVC}${cami}`,
        text: organitza ? `Organitza: ${organitza}` : null,
      })
    }
    if (actes.size === abans) break
    await espera(300)
  }
  if (!targetes) throw new Error('cap acte a l’agenda de Sant Vicenç (ha canviat la pàgina?)')
  return directesOFitxes([...actes.values()])
}

// --------------------------------------------------------------------------
// Navàs

interface ActeNavas {
  id: number
  link: string
  title: { rendered: string }
  acf: { start?: string; end?: string; lloc_escrit?: string; content?: string; image?: unknown }
}

async function baixaNavas(avui: string): Promise<Acte[]> {
  const actes: Acte[] = []
  // Van per data de publicació: els que vénen són entre els últims publicats.
  for (let pagina = 1; pagina <= 2; pagina++) {
    const llista = JSON.parse(
      await baixaText(
        `https://www.navas.cat/wp-json/wp/v2/esdeveniments?per_page=100&page=${pagina}`,
        NAVEGADOR
      )
    ) as ActeNavas[]
    for (const e of llista) {
      const { start = '', end = '', lloc_escrit = '', content = '', image } = e.acf
      const dataInici = start.slice(0, 10)
      const dataFi = end.slice(0, 10) || dataInici
      if (!dataInici || dataFi < avui) continue
      const cartell = (image as { url?: string } | false | undefined) || undefined
      actes.push({
        titol: textPla(e.title.rendered),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(start), horaDe(end), dataInici === dataFi),
        lloc: lloc_escrit.trim() || null,
        municipiCodi: NAVAS,
        font: `${FONT}-navas`,
        fontId: `nav-${e.id}`,
        fontNom: nomAjuntament(nomBages(NAVAS)),
        fontUrl: e.link,
        cartell: cartell?.url ?? null,
        text: textNet(content),
      })
    }
    if (llista.length < 100) break
  }
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Fonollosa

const WEB_FONOLLOSA = 'https://www.fonollosa.cat/actualitat-i-noticies/agenda-dactivitats/'

async function baixaFonollosa(avui: string): Promise<Acte[]> {
  const html = await baixaText(WEB_FONOLLOSA, NAVEGADOR)
  const trossos = html.split('<li class="article-item').slice(1)
  if (!trossos.length) throw new Error('cap acte a l’agenda de Fonollosa (ha canviat la pàgina?)')
  const actes: Acte[] = []
  for (const tros of trossos) {
    const [, url = '', titol = ''] =
      /<a href="([^"]+\.html)"[^>]*>\s*<p class="subtitle">([\s\S]*?)<\/p>/.exec(tros) ?? []
    const quan = /class="date">\s*(\d\d)\/(\d\d)\/(\d{4})/.exec(tros)
    if (!url || !quan) continue
    const data = `${quan[3]}-${quan[2]}-${quan[1]}`
    if (data < avui) continue
    const fitxa = (await baixaFitxa(url)) ?? ''
    await espera(300)
    const cos = /<main\b[\s\S]*?<\/main>/.exec(fitxa)?.[0] ?? tros
    actes.push(
      perLlegir({
        titol: textPla(titol),
        dataInici: data,
        dataFi: data,
        font: `${FONT}-fonollosa`,
        fontId: `fon-${url.split('/').at(-1)!.replace('.html', '')}-${data}`,
        fontNom: nomAjuntament(nomBages(FONOLLOSA)),
        fontUrl: `${url}#${data}`,
        cartell: /<img[^>]* src="(\/media\/repository\/agenda\/[^"]+)"/.exec(tros)?.[1]
          ? new URL(/<img[^>]* src="(\/media\/repository\/agenda\/[^"]+)"/.exec(tros)![1]!, url)
              .href
          : null,
        text: textNet(cos).slice(0, 3000),
      })
    )
  }
  return actes
}

// --------------------------------------------------------------------------
// Montserrat: sense la litúrgia de cada dia ni els avisos de l'Escolania.

const LITURGIA =
  /\b(laudes|vespres|rosari|missa|completes|matines|eucaristia|pregaria|confessions)\b|^l.?escolania|^la schola|^solemnitat|^l.?epifania|^diumenge|^festa de (sant|santa)\b.*memoria/

interface Vist {
  titol: string
  dates: Map<string, string>
}

function fitxesMontserrat(
  vistos: Map<string, Vist>,
  font: string,
  fontNom: string,
  web: string
): Acte[] {
  return [...vistos].map(([clau, { titol, dates }]) => {
    const dies = [...dates.keys()].sort()
    return perLlegir({
      titol,
      dataInici: dies[0]!,
      dataFi: dies.at(-1)!,
      font,
      fontId: `${font.split('-').at(-1)}-${clau}`,
      fontNom,
      fontUrl: `${web}#${clau}`,
      text: dies.map((d) => `${d} ${dates.get(d)}`.trim()).join('\n'),
    })
  })
}

function apunta(vistos: Map<string, Vist>, titol: string, data: string, detall: string) {
  if (!titol || LITURGIA.test(normalitza(titol))) return
  const clau = slug(titol)
  const vist = vistos.get(clau) ?? { titol, dates: new Map<string, string>() }
  vist.dates.set(data, detall)
  vistos.set(clau, vist)
}

const WEB_ABADIA = 'https://abadiamontserrat.cat/agenda'

async function baixaAbadia(avui: string): Promise<Acte[]> {
  const html = await baixaText(WEB_ABADIA, NAVEGADOR)
  const files = [
    ...html.matchAll(
      /item-llistaevento cat-\d'>\s*<strong>([^<]*)<\/strong> <a href="[^"]*\?veure=\d+-(\d{4})-(\d+)-(\d+)">([^<]*)<\/a>/g
    ),
  ]
  if (!files.length) throw new Error('cap acte a l’agenda de l’Abadia (ha canviat la pàgina?)')
  const vistos = new Map<string, Vist>()
  for (const [, hora = '', any, mes = '', dia = '', titol = ''] of files) {
    const data = `${any}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
    if (data >= avui) apunta(vistos, textPla(titol), data, textPla(hora))
  }
  return fitxesMontserrat(vistos, `${FONT}-abadia`, 'Abadia de Montserrat', WEB_ABADIA)
}

const WEB_VISITA = 'https://www.montserratvisita.com/ca/actualitat/agenda'
const MESOS_CURTS =
  'gener febrer març abril maig juny juliol agost setembre octubre novembre desembre'.split(' ')

async function baixaVisita(avui: string): Promise<Acte[]> {
  const html = await baixaText(WEB_VISITA, NAVEGADOR)
  const dies = html.split('c-calendar__item__header">').slice(1)
  if (!dies.length) throw new Error('cap acte a Montserrat Visita (ha canviat la pàgina?)')
  const any = Number(avui.slice(0, 4))
  const vistos = new Map<string, Vist>()
  for (const tros of dies) {
    const [, dia, nomMes = ''] = /^\s*(\d{1,2})\s+([a-zç]+)/i.exec(tros) ?? []
    const mes = MESOS_CURTS.indexOf(nomMes.toLowerCase()) + 1
    if (!dia || !mes) continue
    const mm = String(mes).padStart(2, '0')
    let data = `${any}-${mm}-${dia.padStart(2, '0')}`
    // Al desembre, el gener és de l'any que ve.
    if (data < avui && avui.slice(5, 7) === '12' && mes === 1) data = `${any + 1}${data.slice(4)}`
    if (data < avui) continue
    for (const acte of tros.split('c-activity__header').slice(1)) {
      const camp = (classe: string) =>
        textPla(new RegExp(`${classe}">([\\s\\S]*?)</div>`).exec(acte)?.[1] ?? '')
      apunta(
        vistos,
        camp('c-activity__title'),
        data,
        [camp('c-actvitiy__time'), camp('c-activity__subtitle'), camp('c-activity__footer')]
          .filter(Boolean)
          .join(' · ')
      )
    }
  }
  return fitxesMontserrat(vistos, `${FONT}-visita`, 'Montserrat Visita', WEB_VISITA)
}

// --------------------------------------------------------------------------
// Notícies

const web = (codi: string, fontNom: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom,
  baixa,
})

// Notes del ple i de govern, i cròniques del que ja s'ha fet.
const NO_NOTICIA =
  /^(ple |comissi[oó] de govern|convocat[oò]ria|aprovaci[oó]|resultats? |selecci[oó] de personal|proc[eé]s selectiu|recull fotogr[aà]fic)|\b(ajuts?|beques)\b|ordenances|\bobres\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    (n) =>
      (esActe(n) || /^agenda (de |d')/i.test(n.titol)) &&
      !TRAMITS.test(n.titol) &&
      !NO_NOTICIA.test(n.titol)
  )

const deRss = ({ codi, nom, base }: MunicipiPlone) =>
  web(codi, nomAjuntament(nom), () => noticiesRss(`${base}/rss/11/0/`))

const dePlone = (codi: string, base: string) =>
  web(codi, nomAjuntament(nomBages(codi)), () => noticiesPlone(base))

// --------------------------------------------------------------------------

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_BAGES }))

const SALES_GAUDI: [sala: string, municipiCodi: string][] = [
  ['balsareny', BALSARENY],
  ['cardona', CARDONA],
  ['manresa', MANRESA],
  ['navarcles', NAVARCLES],
  ['navas', NAVAS],
  ['sallent', SALLENT],
  ['sant-fruitos-de-bages', SANT_FRUITOS],
  ['sant-vicenc-de-castellet', SANT_VICENC],
]

export const BAGES: Comarca = {
  codi: CODI,
  fonts: [
    ['apuntador', baixaApuntador],
    ['kursaal', baixaKursaal],
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => directesOFitxes(await baixaWebDiba(m, `${FONT}-${nom}`)),
    ]),
    [
      'sant-fruitos',
      () =>
        plone(
          municipi(SANT_FRUITOS, 'https://www.santfruitos.cat'),
          'https://www.santfruitos.cat/actualitat/agenda/@@event_listing_ical?mode=future',
          `${FONT}-sant-fruitos`
        ),
    ],
    [
      'sant-joan',
      () =>
        plone(
          municipi(SANT_JOAN, 'https://www.santjoanvilatorrada.cat'),
          'https://www.santjoanvilatorrada.cat/ca/actualitat/agenda/agenda/@@event_listing_ical?mode=future',
          `${FONT}-sant-joan`
        ),
    ],
    ['sant-vicenc', baixaSantVicenc],
    ['navas', baixaNavas],
    ['fonollosa', baixaFonollosa],
    ['abadia', baixaAbadia],
    ['visita', baixaVisita],
    [
      'noticies',
      (avui) =>
        noticies(
          [
            ...Object.entries(AMB_DIBA)
              .filter(([nom]) => !SENSE_RSS.has(nom))
              .map(([, m]) => deRss(m)),
            ...Object.values(NOMES_NOTICIES).map(deRss),
          ],
          `${FONT}-noticies`,
          avui
        ),
    ],
    // Les dels Plone, a part: les baixa el portàtil.
    [
      'noticies-plone',
      (avui) =>
        noticies(
          [
            dePlone(SANT_FRUITOS, 'https://www.santfruitos.cat'),
            dePlone(SANT_JOAN, 'https://www.santjoanvilatorrada.cat'),
          ],
          `${FONT}-noticies-plone`,
          avui
        ),
    ],
    ['biblioteques', (avui) => deLaDiputacio('biblioteques', `${FONT}-biblioteques`, avui)],
    ['diputacio', (avui) => deLaDiputacio('turisme', `${FONT}-diputacio`, avui)],
    [
      'generalitat',
      async (avui) =>
        directesOFitxes(
          await baixaGeneralitat({
            comarca: CODI,
            font: `${FONT}-generalitat`,
            avui,
            municipiDe: municipiBages,
          })
        ),
    ],
    [
      'turisme',
      async (avui) =>
        directesOFitxes(
          await baixaTribe(
            {
              base: 'https://www.bagesturisme.cat',
              font: `${FONT}-turisme`,
              fontNom: 'Bages Turisme',
              municipi: (lloc) => municipiBages(lloc?.city ?? ''),
            },
            avui
          )
        ),
    ],
    [
      'gaudi',
      async (avui) => {
        const sales = SALES_GAUDI.map(([sala, municipiCodi]) =>
          baixaCicleGaudi({ sala, municipiCodi, lloc: '', font: `${FONT}-gaudi` })
        )
        // La pàgina de la sala no diu on és.
        return (await Promise.all(sales))
          .flat()
          .filter(vigent(avui))
          .map((a) => ({ ...a, lloc: null }))
      },
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiBages,
            ubicacions: [CODI],
          })
        ),
    ],
    [
      'surtdecasa',
      (avui) =>
        baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiBages,
          edicio: 'centre',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc, o el mes en curs.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-plone`, `${FONT}-abadia`, `${FONT}-visita`],
  pobleDe: pobleBages,
  municipiDe: municipiBages,
  llocDe: llocBages,
  enCatala: normalitza,
  // A molts pobles hi ha pessebres, quines i pastorets alhora.
  generics:
    'anys biblioteca carrec casino kursaal cinema club concert conte espectacle espai exposicio familia festa hora lectura llibre museu nadal pessebre presentacio reial sessio taller teatre visita xerrada mostra reis'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
