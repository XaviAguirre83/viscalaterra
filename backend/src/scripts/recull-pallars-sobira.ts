// Les fonts de l'agenda del Pallars Sobirà, per a la recollida en la taula intermèdia
// (agenda-recull.ts). Gairebé totes van per llegir: el lloc i sovint l'hora bona són al text o al
// cartell.
//
//  - turisme.pallarssobira.cat (Consell Comarcal) i bibliosort.cat (Biblioteca de Sort): Modern
//    Events Calendar. La primera cobreix els 15 municipis, però l'any i l'hora hi poden estar
//    equivocats. Talla la connexió a qui diu que és un navegador, i sort.cat també.
//  - ecomuseu.com (Ecomuseu de les Valls d'Àneu) i Vall de Cardós: The Events Calendar.
//  - Sort: el connector LSVR de WordPress (`lsvr_event`), amb les dates en UTC.
//  - Nou ajuntaments amb Plone: iCal. El de Lladorre demana iniciar sessió, i a Llavorsí reaprofiten
//    fitxes velles i les dates no són de fiar.
//  - Notícies dels ajuntaments, del Consell Comarcal i del Consell Cultural de les Valls d'Àneu (el
//    Dansàneu): Esterri d'Àneu, Alt Àneu i Farrera no tenen cap altra agenda.
//  - Cicle Gaudí (Sort i la Guingueta), Generalitat, Pirineja i Surt de Casa. Femturisme bloqueja el
//    servidor.

import type { Acte } from './agenda-aparella'
import { baixaPlone, netejaTitol, normalitza, type MunicipiPlone } from './agenda-comu'
import { baixaCicleGaudi, baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaGeneralitat,
  baixaMec,
  baixaText,
  baixaTribe,
  nomAjuntament,
  textNet,
} from './agenda-connectors'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesPlone,
  perLlegir,
  suma,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { textosWordPress } from './agenda-textos'
import { diaDesDeUtc } from './hores'
import { llocSobira, municipiDelText, municipiSobira, pobleSobira } from './pobles-sobira'

const CODI = 'pallars-sobira'
const FONT = `agenda-${CODI}`

// El nom de cada un és també el de la seva font.
const AMB_PLONE: Record<string, MunicipiPlone> = {
  alins: { codi: '250175', nom: 'Alins', base: 'https://alins.ddl.net' },
  'baix-pallars': { codi: '250390', nom: 'Baix Pallars', base: 'https://baixpallars.ddl.net' },
  espot: { codi: '250827', nom: 'Espot', base: 'https://espot.ddl.net' },
  'esterri-de-cardos': {
    codi: '250870',
    nom: 'Esterri de Cardós',
    base: 'https://esterricardos.ddl.net',
  },
  guingueta: { codi: '259031', nom: "la Guingueta d'Àneu", base: 'https://guingueta.ddl.net' },
  llavorsi: { codi: '251266', nom: 'Llavorsí', base: 'https://www.llavorsi.cat' },
  rialp: { codi: '251832', nom: 'Rialp', base: 'https://www.rialp.cat' },
  soriguera: { codi: '252081', nom: 'Soriguera', base: 'https://soriguera.ddl.net' },
  tirvia: { codi: '252213', nom: 'Tírvia', base: 'https://tirvia.ddl.net' },
}
const LLADORRE = { codi: '251235', nom: 'Lladorre', base: 'https://lladorre.ddl.net' }
const AMB_WORDPRESS = [
  { codi: '250241', nom: 'Alt Àneu', base: 'https://www.altaneu.cat' },
  { codi: '250864', nom: "Esterri d'Àneu", base: 'https://www.esterrianeu.cat' },
  { codi: '250899', nom: 'Farrera', base: 'https://ajuntamentfarrera.cat' },
  { codi: '252094', nom: 'Sort', base: 'https://sort.cat' },
]

// --------------------------------------------------------------------------

const calendariMec =
  (web: string, prefix: string, font: string, fontNom: string) =>
  async (avui: string): Promise<Acte[]> => {
    const fitxes = await baixaMec(`${web}/agenda/`, avui)
    const ids = fitxes.map(({ id }) => id)
    const textos = await textosWordPress(web, 'mec-events', ids)
    return fitxes.map(({ id, ...f }) =>
      perLlegir({
        ...f,
        font,
        fontId: `${prefix}-${id}`,
        fontNom,
        fontUrl: `${web}/?p=${id}`,
        text: textos.get(id) ?? null,
      })
    )
  }

const calendariTribe =
  (nom: string, base: string, fontNom: string) =>
  async (avui: string): Promise<Acte[]> => {
    const actes = await baixaTribe(
      { base, font: `${FONT}-${nom}`, fontNom, prefix: nom, municipi: () => null },
      avui
    )
    return actes.map(perLlegir)
  }

// --------------------------------------------------------------------------
// Sort. La web no filtra per la data de l'acte: es demana el que s'hi ha publicat l'últim any.

const DIES_ANUNCI = 365

interface ActeSort {
  id: number
  link: string
  title: { rendered: string }
  content: { rendered: string }
  // Cada camp hi és com a text o com a llista d'un sol valor.
  meta?: Record<string, string | string[] | undefined>
  _embedded?: { 'wp:featuredmedia'?: { source_url?: string }[] }
}

async function baixaSort(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (let pagina = 1, plena = true; plena; pagina++) {
    const actes = JSON.parse(
      await baixaText(
        `https://sort.cat/wp-json/wp/v2/lsvr_event?per_page=50&page=${pagina}` +
          `&after=${suma(avui, -DIES_ANUNCI)}T00:00:00&_embed=wp:featuredmedia` +
          '&_fields=id,link,title,content,meta,_links,_embedded'
      )
    ) as ActeSort[]
    plena = actes.length === 50
    for (const a of actes) {
      const dia = (camp: string) => diaDesDeUtc([a.meta?.[camp]].flat()[0])
      const dataInici = dia('lsvr_event_start_date_utc')
      if (!dataInici) continue
      const fi = dia('lsvr_event_end_date_utc') ?? dataInici
      resultats.push(
        perLlegir({
          titol: netejaTitol(a.title.rendered),
          dataInici,
          dataFi: fi < dataInici ? dataInici : fi,
          font: `${FONT}-sort`,
          fontId: `sort-${a.id}`,
          fontNom: nomAjuntament('Sort'),
          fontUrl: a.link,
          cartell: a._embedded?.['wp:featuredmedia']?.[0]?.source_url,
          text: textNet(a.content.rendered),
        })
      )
    }
  }
  if (!resultats.length) throw new Error('cap acte (ha canviat la web?)')
  return resultats
}

// --------------------------------------------------------------------------

const NOTICIES: WebNoticies[] = [
  ...[...Object.values(AMB_PLONE), LLADORRE].map(({ codi, nom, base }) => ({
    codi,
    fontNom: nomAjuntament(nom),
    baixa: () => noticiesPlone(base),
  })),
  ...AMB_WORDPRESS.map(({ codi, nom, base }) => ({
    codi,
    fontNom: nomAjuntament(nom),
    baixa: (des: string) => entradesWordPress(base, 'posts', des),
  })),
  {
    codi: 'aneu',
    fontNom: "Consell Cultural de les Valls d'Àneu",
    baixa: (des) => entradesWordPress('https://www.aneu.cat', 'posts', des),
  },
  {
    codi: 'consell',
    fontNom: 'Consell Comarcal del Pallars Sobirà',
    baixa: () => noticiesPlone('https://www.pallarssobira.cat'),
  },
]

// --------------------------------------------------------------------------

export const PALLARS_SOBIRA: Comarca = {
  codi: CODI,
  fonts: [
    [
      'comarcal',
      calendariMec(
        'https://turisme.pallarssobira.cat',
        'mec',
        `${FONT}-comarcal`,
        'Turisme Pallars Sobirà'
      ),
    ],
    [
      'biblioteca',
      calendariMec(
        'https://bibliosort.cat',
        'biblio',
        `${FONT}-biblioteca`,
        'Biblioteca Pública de Sort'
      ),
    ],
    [
      'ecomuseu',
      calendariTribe('ecomuseu', 'https://www.ecomuseu.com', "Ecomuseu de les Valls d'Àneu"),
    ],
    ['sort', baixaSort],
    [
      'vall-cardos',
      calendariTribe('vall-cardos', 'https://valldecardos.cat', nomAjuntament('Vall de Cardós')),
    ],
    ...Object.entries(AMB_PLONE).map(([nom, municipi]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const actes = await baixaPlone(municipi, `${FONT}-${nom}`)
        return actes.map((a) =>
          perLlegir({
            ...a,
            dataFi: a.repetitFins ?? a.dataFi,
            fontNom: nomAjuntament(municipi.nom),
          })
        )
      },
    ]),
    ['noticies', (avui) => baixaNoticies(NOTICIES, `${FONT}-noticies`, avui)],
    [
      'gaudi-sort',
      () =>
        baixaCicleGaudi({
          sala: 'sort',
          font: `${FONT}-gaudi-sort`,
          municipiCodi: '252094',
          lloc: 'Cinema Teatre Els Til·lers',
        }),
    ],
    [
      'gaudi-guingueta',
      () =>
        baixaCicleGaudi({
          sala: 'la-guingueta-daneu',
          font: `${FONT}-gaudi-guingueta`,
          municipiCodi: '259031',
          lloc: 'Sala Lo Ventador',
        }),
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
      'pirineja',
      async (avui) => {
        const actes = await baixaPirineja({
          font: `${FONT}-pirineja`,
          avui,
          municipiDe: municipiDelText,
          comarca: CODI,
        })
        return actes.map(perLlegir)
      },
    ],
    [
      'surtdecasa',
      async (avui) => {
        // El poble hi va en un camp propi i n'hi ha de tot el Pirineu: ha de ser exacte.
        const actes = await baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiSobira,
          edicio: 'pirineus',
        })
        return actes.map(perLlegir)
      },
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleSobira,
  municipiDe: municipiSobira,
  llocDe: llocSobira,
  enCatala: normalitza,
  privats: /(?!)/, // de moment, cap de fix
}
