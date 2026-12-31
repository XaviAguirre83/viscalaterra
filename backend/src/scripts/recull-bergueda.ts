// Les fonts de l'agenda del Berguedà, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Aquí Berguedà, el diari de la comarca: una pàgina amb tots els actes que han de venir. La data i l'hora
//    són text («5 de gener de 2027, de 18h a 20h»); el text i el cartell surten de l'API de WordPress.
//  - Vint-i-set webs de la Diputació de Barcelona: agenda (`baixaWebDiba`) i notícies (canal RSS).
//  - Puig-reig: The Events Calendar, amb el dia, l'hora i el lloc dins del títol. Són els bons: els camps
//    de vegades diuen una altra hora.
//  - Gironella: la seva agenda és una pàgina feta a mà que no es renova. Se'n llegeixen les notícies i la
//    web d'entrades.
//  - Gósol: iCal de Plone i notícies. Viver i Serrateix: WordPress, amb tipus d'entrada propis.
//  - Dades obertes de la Diputació (turisme i biblioteques), Generalitat, Cicle Gaudí, femturisme i Surt
//    de Casa.
//
// «31 de desembre, 00.30 h» és la matinada del dia 1.
//
// El servidor de staging no arriba a res del que allotja la Diputació, i femturisme el bloqueja: aquestes
// fonts, i Surt de Casa, les baixa l'ordinador de l'usuari (recull.sh). Castell de l'Areny i Castellar del
// Riu tenen el certificat caducat: fallen fins que el renovin.

import type { Acte } from './acte'
import { baixaCicleGaudi, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  esActe,
  limitaRepetits,
  netejaTitol,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import {
  adrecesDImatges,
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
  entradesWordPress,
  noticiesPlone,
  noticiesRss,
  perLlegir,
  suma,
  TRAMITS,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesEnCatala, endema, horariEnCatala } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import {
  llocBergueda,
  municipiBergueda,
  MUNICIPIS_BERGUEDA,
  nomBergueda,
  pobleBergueda,
} from './pobles-bergueda'

const CODI = 'bergueda'
const FONT = `agenda-${CODI}`

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomBergueda(codi),
  base,
})

// Webs de la Diputació de Barcelona; el nom de cada una és també el de la seva font. `cami`: el de
// l'agenda, si no és /actualitat/agenda.
const AMB_DIBA: Record<string, MunicipiPlone & { cami?: string }> = {
  avia: municipi('080116', 'https://www.avia.cat'),
  baga: municipi('080168', 'https://www.baga.cat'),
  berga: municipi('080229', 'https://www.ajberga.cat'),
  borreda: municipi('080240', 'https://www.borreda.cat'),
  capolat: {
    ...municipi('080459', 'https://www.capolat.cat'),
    cami: '/actualitat/agenda-dactivitats-i-politica',
  },
  casserres: municipi('080497', 'https://www.casserres.cat'),
  'castell-areny': municipi('080575', 'https://www.castelldelareny.cat'),
  'castellar-nhug': municipi('080522', 'https://www.ajcastellardenhug.cat'),
  'castellar-riu': municipi('080500', 'https://www.castellardelriu.cat'),
  cercs: municipi('082687', 'https://www.cercs.cat'),
  espunyola: municipi('080787', 'https://www.espunyola.cat'),
  figols: { ...municipi('080804', 'https://www.figols.cat'), cami: '/la-vila-de-figols/agenda' },
  gisclareny: {
    ...municipi('080930', 'https://www.gisclareny.cat'),
    cami: '/gisclareny/agenda',
  },
  guardiola: municipi('080996', 'http://www.guardioladebergueda.cat'),
  montclar: municipi('081304', 'https://www.montclar.cat'),
  montmajor: municipi('081326', 'https://www.montmajor.cat'),
  nou: municipi('081424', 'https://www.lanoudebergueda.cat'),
  olvan: municipi('081445', 'https://www.olvan.cat'),
  'pobla-lillet': municipi('081666', 'https://www.poblalillet.cat'),
  quar: municipi('081770', 'https://www.laquar.cat'),
  sagas: municipi('081884', 'https://www.sagas.cat'),
  saldes: municipi('081901', 'https://www.saldes.cat'),
  'sant-jaume': municipi('082166', 'https://www.santjaumedefrontanya.cat'),
  'sant-julia': municipi('089030', 'https://www.santjuliadecerdanyola.cat'),
  merles: municipi('082554', 'https://www.santamariademerles.cat'),
  vallcebre: municipi('082938', 'https://www.vallcebre.cat'),
  vilada: municipi('082994', 'https://www.vilada.cat'),
}

// El que no és cap acte: serveis, i classes i activitats de cada setmana.
const SERVEIS =
  /\bbibliobus\b|oficina mobil|unitat mobil|caixer mobil|deixalleria|^activa la pobla|^classes? de\b|^ple (municipal|ordinari|extraordinari|de l)|\btancat\b|^canvi d.?horari|^(obertes les )?(pre)?inscripcio|^recollida d|^renovacio dni|^cita previa/

const { netejaTitular, directesOFitxes } = filtreDeFitxes({
  serveis: SERVEIS,
  municipiDe: municipiBergueda,
})

// La nit de Cap d'Any s'anuncia amb el dia 31, encara que comenci passada la mitjanit.
const deMatinada = (dia: string, hora: string | null) =>
  dia.endsWith('-12-31') && !!hora && hora < '06:00' ? endema(dia) : dia

// --------------------------------------------------------------------------
// Aquí Berguedà

const AQUI = 'https://www.aquibergueda.cat'

// «5 de gener de 2027, de 18h a 20h (cada dia)»: la data i, darrere la coma, l'horari.
function quanAqui(text: string) {
  const [, data = text, resta = ''] = /^(.*\b\d{4})\b[\s,(]*(.*)$/.exec(text) ?? []
  const dates = datesEnCatala(data, Number(/\d{4}$/.exec(data)?.[0]))
  const horari = horariEnCatala(resta)
  return dates.map(({ dataInici, dataFi }) => {
    if (dataInici !== dataFi) return { dataInici, dataFi, horaInici: null, horaFi: null }
    const dia = deMatinada(dataInici, horari?.horaInici ?? null)
    return {
      dataInici: dia,
      dataFi: dia,
      horaInici: horari?.horaInici ?? null,
      horaFi: horari?.horaFi ?? null,
    }
  })
}

// Fitxa → text i cartell. L'identificador de l'API és el final de l'enllaç.
async function detallsAqui(enllacos: string[]) {
  const detalls = new Map<string, { text: string; imatge: string }>()
  for (let i = 0; i < enllacos.length; i += 50) {
    const noms = enllacos.slice(i, i + 50).map((url) => new URL(url).pathname.split('/')[2])
    const entrades = JSON.parse(
      await baixaText(
        `${AQUI}/wp-json/wp/v2/acte?slug=${noms.join(',')}&per_page=100&_fields=link,content,featured_media`
      )
    ) as { link: string; content: { rendered: string }; featured_media: number }[]
    for (const e of entrades)
      detalls.set(e.link, {
        text: textNet(e.content.rendered),
        imatge: String(e.featured_media || ''),
      })
  }
  return detalls
}

async function baixaAqui(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${AQUI}/agenda/`, NAVEGADOR)
  const targetes = html.split('<div class="themeColorB ').slice(1)
  const actes: Acte[] = []
  for (const targeta of targetes) {
    const url = /href="(https:\/\/www\.aquibergueda\.cat\/agenda\/[^"/]+\/)"/.exec(targeta)?.[1]
    const titol = textPla(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(targeta)?.[1] ?? '')
    const camp = (icona: string) =>
      textPla(
        new RegExp(`bi-${icona}[^>]*><\\/i>\\s*<span[^>]*>([\\s\\S]*?)<\\/span>`).exec(
          targeta
        )?.[1] ?? ''
      )
    const [, recinte = '', poble = ''] = /^(.*?)\s*\(([^()]+)\)$/.exec(camp('geo-alt-fill')) ?? []
    const quan = quanAqui(camp('calendar3'))
    if (!url || !titol) continue
    if (!quan.length) console.warn(`  · Aquí Berguedà, data no reconeguda: «${camp('calendar3')}»`)
    const municipiCodi = municipiBergueda(poble)
    const net = titol
      // El curs o l'any al final: «Fira de Reis 2027», «Els Pastorets 2026-2027».
      .replace(/ 20\d\d(-20\d\d)?$/, '')
      .replace(/^Cicle Gaudí: (.+)$/, 'Cinema: $1 (Cicle Gaudí)')
    // «Diferents espais» no diu on es fa.
    const lloc = /^(diferents|diversos) /i.test(recinte) ? null : recinte || null
    const id = decodeURIComponent(new URL(url).pathname.split('/')[2]!)
    for (const dates of quan)
      actes.push({
        titol: netejaTitular(net, municipiCodi),
        ...dates,
        lloc,
        municipiCodi,
        font: `${FONT}-aqui`,
        fontId: `aqui-${slug(id)}-${dates.dataInici}`,
        fontNom: 'Aquí Berguedà',
        fontUrl: quan.length > 1 ? `${url}#${dates.dataInici}` : url,
      })
  }
  if (!actes.length) throw new Error('cap acte a la llista (ha canviat la pàgina?)')
  const senseHash = (url: string) => url.split('#')[0]!
  const detalls = await detallsAqui([...new Set(actes.map((a) => senseHash(a.fontUrl)))])
  const imatges = await adrecesDImatges(
    AQUI,
    [...new Set([...detalls.values()].map((d) => d.imatge))].filter(Boolean)
  )
  return directesOFitxes(
    (limitaRepetits(actes, avui) as Acte[]).map((a) => {
      const d = detalls.get(senseHash(a.fontUrl))
      return { ...a, text: d?.text ?? null, cartell: imatges.get(d?.imatge ?? '') ?? null }
    })
  )
}

// --------------------------------------------------------------------------
// Puig-reig: «Dimecres 30 de desembre 18.00 h Taller de Batucada La Sala».

const PUIG_REIG = municipi('081751', 'https://puig-reig.cat')
const RECINTE_PUIG_REIG =
  '(La Sala|Pavelló Municipal|Biblioteca\\b.*|Plaça .+|Església .+|Teatre .+)'

async function baixaPuigReig(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: PUIG_REIG.base,
      font: `${FONT}-puig-reig`,
      fontNom: nomAjuntament(PUIG_REIG.nom),
      municipi: () => PUIG_REIG.codi,
    },
    avui
  )
  return directesOFitxes(
    actes.map((a) => {
      const [, hora, resta = a.titol] =
        /^(?:(?:di\p{L}+|dies) [\d, i]+ (?:de |d['’])\p{L}+)(?: (\d{1,2}[.:]\d\d) h)? (.+)$/iu.exec(
          a.titol
        ) ?? []
      const [, titol = resta, lloc = a.lloc] =
        new RegExp(`^(.+?) ${RECINTE_PUIG_REIG}$`).exec(resta) ?? []
      const escrita = horaDe(hora?.replace('.', ':').padStart(5, '0'))
      const hores = escrita ? { horaInici: escrita, horaFi: null } : {}
      const dia = deMatinada(a.dataInici, escrita ?? a.horaInici)
      const dates = a.dataInici === a.dataFi ? { dataInici: dia, dataFi: dia } : {}
      return { ...a, ...hores, ...dates, titol, lloc }
    })
  )
}

// --------------------------------------------------------------------------
// Gironella: la web d'entrades de l'Ajuntament.

const GIRONELLA = municipi('080924', 'https://gironella.cat')
const ENTRADES = 'https://entradesgironella.cat'
const DIES_ENTRADA = 60

async function baixaEntrades(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${ENTRADES}/`, NAVEGADOR)
  if (!html.includes('event-grid')) throw new Error('la pàgina ha canviat')
  const camins = new Set(
    [...html.matchAll(/class="event-card" href="(\/ca\/events\/[^"?#]+)"/g)].map((m) => m[1]!)
  )
  const actes: Acte[] = []
  for (const cami of camins) {
    const fitxa = await baixaFitxa(`${ENTRADES}${cami}`)
    const dates = eventsLd(fitxa ?? '')
    // «Diverses dates»: només les diu el text.
    if (fitxa && !dates.length)
      actes.push(
        perLlegir({
          titol: textPla(/<title>([^<]*)/.exec(fitxa)?.[1] ?? cami),
          dataInici: avui,
          dataFi: suma(avui, DIES_ENTRADA),
          font: `${FONT}-entrades`,
          fontId: `entrades-${slug(cami.split('/').pop()!)}`,
          fontNom: nomAjuntament(GIRONELLA.nom),
          fontUrl: `${ENTRADES}${cami}`,
          text: textNet(/descripció de[\s\S]*?Política d'accés/.exec(fitxa)?.[0] ?? ''),
        })
      )
    for (const e of dates) {
      if (!e.name || !e.startDate) continue
      const dataInici = e.startDate.slice(0, 10)
      const dataFi = (e.endDate ?? e.startDate).slice(0, 10)
      actes.push({
        titol: netejaTitular(e.name, GIRONELLA.codi),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(e.startDate), horaDe(e.endDate), dataInici === dataFi),
        lloc: netejaTitol(e.location?.name ?? '') || null,
        municipiCodi: GIRONELLA.codi,
        font: `${FONT}-entrades`,
        fontId: `entrades-${slug(cami.split('/').pop()!)}-${dataInici}`,
        fontNom: nomAjuntament(GIRONELLA.nom),
        fontUrl: dates.length > 1 ? `${ENTRADES}${cami}#${dataInici}` : `${ENTRADES}${cami}`,
        text: null,
      })
    }
  }
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Notícies

const web = ({ codi, nom }: MunicipiPlone, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom: nomAjuntament(nom),
  baixa,
})

const GOSOL = municipi('251001', 'https://gosol.ddl.net')
const VIVER = municipi('083089', 'https://viveriserrateix.cat')

// Berga no té canal de notícies, i a l'agenda ja hi posa tots els actes.
const NOTICIES_DIBA = Object.entries(AMB_DIBA).flatMap(([nom, m]) => (nom === 'berga' ? [] : m))

// Notes del ple, avisos i feina, i cròniques d'actes que ja s'han fet.
const NO_NOTICIA =
  /^(crònica del ple|resum del ple|avís|convocatòria ple|ban municipal)\b|\bajuts?\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    (n) => esActe(n) && !TRAMITS.test(n.titol) && !NO_NOTICIA.test(n.titol)
  )

// --------------------------------------------------------------------------

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_BERGUEDA }))

export const BERGUEDA: Comarca = {
  codi: CODI,
  fonts: [
    ['aqui', baixaAqui],
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => directesOFitxes(await baixaWebDiba(m, `${FONT}-${nom}`, m.cami)),
    ]),
    ['puig-reig', baixaPuigReig],
    ['gosol', async () => directesOFitxes(await baixaPlone(GOSOL, `${FONT}-gosol`))],
    ['entrades', baixaEntrades],
    [
      'noticies',
      (avui) =>
        noticies(
          [
            web(GIRONELLA, (des) => entradesWordPress(GIRONELLA.base, 'posts', des)),
            web(PUIG_REIG, (des) => entradesWordPress(PUIG_REIG.base, 'posts', des)),
            web(GOSOL, () => noticiesPlone(GOSOL.base)),
            ...['posts', 'viver_esdeveniment', 'viver_cartell'].map((tipus) =>
              web(VIVER, (des) => entradesWordPress(VIVER.base, tipus, des))
            ),
          ],
          `${FONT}-noticies`,
          avui
        ),
    ],
    [
      'noticies-diba',
      (avui) =>
        noticies(
          NOTICIES_DIBA.map((m) => web(m, () => noticiesRss(`${m.base}/rss/11/0/`))),
          `${FONT}-noticies-diba`,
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
            municipiDe: municipiBergueda,
          })
        ),
    ],
    [
      'gaudi',
      () =>
        baixaCicleGaudi({
          sala: 'berga',
          font: `${FONT}-gaudi`,
          municipiCodi: '080229',
          lloc: 'Cinema Patronat',
        }),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiBergueda,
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
          municipiDe: municipiBergueda,
          edicio: 'centre',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-diba`],
  pobleDe: pobleBergueda,
  municipiDe: municipiBergueda,
  llocDe: llocBergueda,
  enCatala: normalitza,
  generics:
    'anys biblioteca cicle cinema concert conte dansa espectacle espai familia festa hora llibre nadal presentacio sessio taller teatre visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
