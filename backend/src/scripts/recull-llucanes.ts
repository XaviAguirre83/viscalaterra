// Les fonts de l'agenda del Lluçanès, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Agenda del Consorci (llucanes.cat): Modern Events Calendar, amb l'hora, el recinte i l'adreça de cada
//    acte. Cobreix tota la comarca i quatre pobles veïns que no en són: aquests no s'agafen.
//  - Prats de Lluçanès: un Google Calendar públic, i les notícies del WordPress.
//  - Cafè Teatre Orient (municipal, a Prats): la portada porta la temporada, sense l'any.
//  - Olost: gestor propi, sense API. L'agenda és una categoria més de les notícies, i cada una és un cartell.
//  - Sis webs de la Diputació de Barcelona: agenda (`baixaWebDiba`) i notícies (canal RSS).
//  - Notícies del Consorci, dades obertes de la Diputació (turisme), Generalitat, femturisme i Surt de Casa.
//
// El servidor de staging no arriba a res del que allotja la Diputació, i Google i femturisme el
// bloquegen: aquestes fonts, i Surt de Casa, les baixa l'ordinador de l'usuari (recull.sh).

import type { Acte } from './acte'
import { baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import { baixaPlone, esActe, normalitza, slug, type MunicipiPlone } from './agenda-comu'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaSessionsMec,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
  type SessioMec,
} from './agenda-connectors'
import { baixaDadesDiba, baixaWebDiba } from './agenda-connectors-barcelona'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesRss,
  perLlegir,
  suma,
  TRAMITS,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { textosWordPress } from './agenda-textos'
import {
  llocLlucanes,
  municipiDelTextLlucanes,
  municipiLlucanes,
  MUNICIPIS_LLUCANES,
  nomLlucanes,
  pobleLlucanes,
} from './pobles-llucanes'

const CODI = 'llucanes'
const FONT = `agenda-${CODI}`
const OLOST = '081496'
const PRATS = '081712'

const CONSORCI = 'https://www.llucanes.cat'
const WEB_PRATS = 'https://pratsdellucanes.cat'

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomLlucanes(codi),
  base,
})

// El nom de cada una és també el de la seva font.
const AMB_DIBA: Record<string, MunicipiPlone> = {
  alpens: municipi('080044', 'https://www.alpens.cat'),
  lluca: municipi('081094', 'https://www.lluca.cat'),
  orista: municipi('081516', 'https://www.orista.cat'),
  perafita: municipi('081607', 'https://www.perafita.cat'),
  'sant-marti': municipi('082251', 'https://www.santmartidalbars.cat'),
  sobremunt: municipi('082711', 'https://www.sobremunt.cat'),
}

// El que no és cap acte: serveis, i classes i grups de cada setmana.
const SERVEIS =
  /\bbibliobus\b|oficina mobil|unitat mobil|caixer mobil|\bbanca\b|caixabank|deixalleria|^classes? de\b|^curs de\b|^ple (municipal|ordinari|extraordinari|de l)|\btancat\b|^canvi d.?horari|^(obertes les )?(pre)?inscripcio|^recollida /

const { directesOFitxes } = filtreDeFitxes({ serveis: SERVEIS, municipiDe: municipiLlucanes })

// --------------------------------------------------------------------------
// Agenda del Consorci

// Els pobles veïns que també hi surten: són d'Osona, del Bages i del Berguedà.
const VEINS =
  /sant agusti de llucanes|sant boi de llucanes|sant bartomeu del grau|sant feliu sasserra|santa maria de merles|santuari dels munts/

const TOT_EL_DIA = (s: SessioMec) => !s.horaInici

async function baixaConsorci(avui: string): Promise<Acte[]> {
  const sessions = (await baixaSessionsMec(`${CONSORCI}/agenda/`, avui)).filter(
    (s) => s.data >= avui
  )
  const actes: (SessioMec & { dataFi: string; municipiCodi: string | null })[] = []
  for (const s of sessions.sort((a, b) => a.id.localeCompare(b.id) || (a.data < b.data ? -1 : 1))) {
    // Un acte de tot el dia que en dura uns quants hi surt un cop per dia.
    const anterior = actes.at(-1)
    if (
      anterior?.id === s.id &&
      TOT_EL_DIA(anterior) &&
      TOT_EL_DIA(s) &&
      suma(anterior.dataFi, 1) === s.data
    ) {
      anterior.dataFi = s.data
      continue
    }
    const municipiCodi =
      municipiDelTextLlucanes(s.adreca) ??
      municipiDelTextLlucanes(s.lloc ?? '') ??
      municipiDelTextLlucanes(s.titol)
    if (!municipiCodi && VEINS.test(normalitza(`${s.adreca} ${s.lloc ?? ''} ${s.titol}`))) continue
    actes.push({ ...s, dataFi: s.data, municipiCodi })
  }
  const textos = await textosWordPress(CONSORCI, 'mec-events', [...new Set(actes.map((a) => a.id))])
  return directesOFitxes(
    actes.map((a) => ({
      titol: a.titol,
      dataInici: a.data,
      dataFi: a.dataFi,
      horaInici: a.horaInici,
      horaFi: a.horaFi,
      // Si només és el nom del poble, no diu on es fa: ho diu el cartell.
      lloc: a.lloc && !municipiLlucanes(a.lloc) ? a.lloc : null,
      municipiCodi: a.municipiCodi,
      font: `${FONT}-consorci`,
      fontId: `mec-${a.id}-${a.data}`,
      fontNom: 'Consorci del Lluçanès',
      // Les repeticions comparteixen l'adreça.
      fontUrl: `${a.url}#${a.data}`,
      cartell: a.cartell ?? undefined,
      text: textos.get(a.id) ?? null,
    }))
  )
}

// --------------------------------------------------------------------------
// Prats de Lluçanès: Google Calendar

const CALENDARI_PRATS: MunicipiPlone = {
  ...municipi(PRATS, `${WEB_PRATS}/agenda/`),
  ical: 'https://calendar.google.com/calendar/ical/agendaprats%40gmail.com/public/basic.ics',
  horesUtc: true,
}

async function baixaPrats(): Promise<Acte[]> {
  const actes = await baixaPlone(CALENDARI_PRATS, `${FONT}-prats`)
  return directesOFitxes(
    actes.map((a) => ({
      ...a,
      // «Jardins de Cal Bach, Passeig del Lluçanès, 08513 Prats de Lluçanès, …».
      lloc: a.lloc?.split(',')[0]?.trim() || null,
      // Totes les fitxes tenen la mateixa adreça.
      fontUrl: `${a.fontUrl}#${a.dataInici}-${slug(a.titol)}`,
      text: null,
    }))
  )
}

// --------------------------------------------------------------------------
// Cafè Teatre Orient

const ORIENT = 'https://cafeteatreorient.cat/'
// «Diumenge», «Diu».
const DIES_SETMANA = ['diu', 'dil', 'dim', 'dim', 'dij', 'div', 'dis']

// Una fitxa per llegir per espectacle: els títols hi són en majúscules i la companyia, a part. La pàgina
// guarda, amagades, les temporades passades.
async function baixaOrient(avui: string): Promise<Acte[]> {
  const html = await baixaText(ORIENT, NAVEGADOR)
  // «Dijous 21/01 · 22h» sol dins d'una etiqueta, i a sota el títol i la companyia.
  const trossos = html.split(/>(?=\s*di[a-z]+\s+\d{1,2}\/\d{1,2}\b[^<]*<)/i).slice(1)
  if (!trossos.length) throw new Error('cap espectacle (ha canviat la pàgina?)')
  // No diu l'any: és aquell en què el dia de la setmana quadra.
  const any = Number(avui.slice(0, 4))
  return trossos.flatMap((tros): Acte[] => {
    const quan = tros.slice(0, tros.indexOf('<'))
    const dates = [...quan.matchAll(/(di\p{L}+)\s+(\d{1,2})\/(\d{1,2})/giu)].map(
      ([, setmana = '', dia = '', mes = '']) =>
        [any, any + 1]
          .map((a) => `${a}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`)
          .find((d) => DIES_SETMANA[new Date(d).getUTCDay()] === setmana.toLowerCase().slice(0, 3))
    )
    const [dataInici, dataFi = dataInici] = [dates[0], dates.at(-1)]
    const titol = textPla(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(tros)?.[1] ?? '')
    if (!titol || !dataInici || !dataFi || dataFi < avui) return []
    const info = /href="(https:\/\/cafeteatreorient\.cat\/[^"]+)"[^>]*>\+ INFO/.exec(tros)
    return [
      perLlegir({
        titol,
        dataInici,
        dataFi,
        font: `${FONT}-orient`,
        fontId: `orient-${dataInici}-${slug(titol)}`,
        fontNom: 'Cafè Teatre Orient',
        fontUrl: info?.[1] ?? ORIENT,
        // Fins a l'enllaç: després ja ve l'espectacle següent.
        text: textNet(tros.slice(0, info ? info.index : 3000)).replace(/<[^>]*$/, ''),
      }),
    ]
  })
}

// --------------------------------------------------------------------------
// Olost: cada notícia és un títol, una frase i un cartell. La data de publicació només és a la fitxa.

const WEB_OLOST = 'https://www.olost.cat'
const CATEGORIES_OLOST = [2, 1, 12] // agenda, notícies i biblioteca
const PAGINES_OLOST = 3 // de cinc en cinc

async function noticiesOlost(): Promise<Entrada[]> {
  const entrades = new Map<string, { titol: string; url: string; frase: string }>()
  for (const categoria of CATEGORIES_OLOST) {
    for (let pagina = 1; pagina <= PAGINES_OLOST; pagina++) {
      const html = await baixaText(
        `${WEB_OLOST}/index.php?seccio=noticies&cat=${categoria}&pag=${pagina}`,
        NAVEGADOR
      )
      for (const tros of html.split('blocportada').slice(1)) {
        const [, url = '', id = ''] = /href="(\/noticia\/(\d+)\/[^"]*)"/.exec(tros) ?? []
        const titol = textPla(/<h2>([\s\S]*?)<\/h2>/.exec(tros)?.[1] ?? '')
        const frase = textPla(/<\/h2>\s*<p>([\s\S]*?)<\/p>/.exec(tros)?.[1] ?? '')
        if (id && titol) entrades.set(id, { titol, url: `${WEB_OLOST}${url}`, frase })
      }
    }
  }
  if (!entrades.size) throw new Error('cap notícia (ha canviat la pàgina?)')
  const resultats: Entrada[] = []
  for (const [id, { titol, url, frase }] of entrades) {
    const cos = /<h1 class='page-header'>[\s\S]*?(?=<div class='comparteixnoticia')/.exec(
      (await baixaFitxa(url)) ?? ''
    )?.[0]
    const data = cos && /fa-calendar'><\/i>(?:&nbsp;)*(\d\d)\/(\d\d)\/(\d{4})/.exec(cos)
    if (!cos || !data) continue
    // Amb el nom dels cartells: si el canvien, s'ha de tornar a llegir.
    const cartells = [...cos.matchAll(/(?:src|href)="([^"]*\/gestio\/arxius\/[^"]+)"/g)].map(
      ([, adreca]) => adreca
    )
    resultats.push({
      id,
      titol,
      url,
      data: `${data[3]}-${data[2]}-${data[1]}`,
      text: [frase, textNet(cos), ...cartells].join(' '),
    })
  }
  return resultats
}

// --------------------------------------------------------------------------
// Notícies

const web = (codi: string, fontNom: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom,
  baixa,
})

// Notes de govern i cròniques del que ja s'ha fet.
const NO_NOTICIA =
  /^(ple |aprovaci[oó]|resultats? de les eleccions|recull fotogr[aà]fic|implantaci[oó]|(movem|erc|junts per) prats)|\b(ajuts?|beques)\b|ordenances|\bobres\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    // «Agenda Nadal 2026-2027» no és un acte, però porta el cartell.
    (n) =>
      (esActe(n) || /^agenda (de )?nadal/i.test(n.titol)) &&
      !TRAMITS.test(n.titol) &&
      !NO_NOTICIA.test(n.titol)
  )

// --------------------------------------------------------------------------

export const LLUCANES: Comarca = {
  codi: CODI,
  fonts: [
    ['consorci', baixaConsorci],
    ['prats', baixaPrats],
    ['orient', baixaOrient],
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => directesOFitxes(await baixaWebDiba(m, `${FONT}-${nom}`)),
    ]),
    [
      'noticies',
      (avui) =>
        noticies(
          [
            web('consorci', 'Consorci del Lluçanès', (des) =>
              entradesWordPress(CONSORCI, 'posts', des)
            ),
            web(PRATS, nomAjuntament('Prats de Lluçanès'), (des) =>
              entradesWordPress(WEB_PRATS, 'posts', des)
            ),
            web(OLOST, nomAjuntament('Olost'), noticiesOlost),
          ],
          `${FONT}-noticies`,
          avui
        ),
    ],
    [
      'noticies-portatil',
      (avui) =>
        noticies(
          Object.values(AMB_DIBA).map(({ codi, nom, base }) =>
            web(codi, nomAjuntament(nom), () => noticiesRss(`${base}/rss/11/0/`))
          ),
          `${FONT}-noticies-portatil`,
          avui
        ),
    ],
    [
      'diputacio',
      async (avui) =>
        directesOFitxes(
          await baixaDadesDiba({
            conjunt: 'turisme',
            font: `${FONT}-diputacio`,
            avui,
            municipis: MUNICIPIS_LLUCANES,
          })
        ),
    ],
    [
      'generalitat',
      async (avui) => {
        const actes = await baixaGeneralitat({
          // Encara té els pobles del Lluçanès a la comarca d'abans.
          comarca: 'osona',
          font: `${FONT}-generalitat`,
          avui,
          municipiDe: municipiLlucanes,
        })
        return directesOFitxes(actes.filter(({ municipiCodi }) => municipiCodi))
      },
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiLlucanes,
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
          municipiDe: municipiLlucanes,
          edicio: 'centre',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-portatil`],
  pobleDe: pobleLlucanes,
  municipiDe: municipiLlucanes,
  llocDe: llocLlucanes,
  enCatala: normalitza,
  // Els «Valors up!» són tallers diferents que comparteixen el nom.
  generics:
    'activitat biblioteca cafe concert conte espectacle espai exposicio familia festa llibre nadal orient partir pastoret presentacio reial sessio taller teatre up valor visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
