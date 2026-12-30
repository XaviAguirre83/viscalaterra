// Les fonts de l'agenda del Pallars Jussà, per a la recollida en la taula intermèdia
// (agenda-recull.ts):
//
//  - Agenda comarcal (pallarsjussa.info, EventON) i la de la Vall Fosca, que és de l'Ajuntament de la
//    Torre de Cabdella: totes les fitxes són per llegir. La primera s'equivoca d'hora i de lloc, i la
//    segona només diu el primer dia dels tallers. Les dades bones són al cartell o, si la imatge
//    només és una foto, al text.
//  - la Pobla de Segur: The Events Calendar (el seu iCal només porta els 6 propers actes).
//  - Els altres 12 ajuntaments, amb Plone: iCal. El de Gavet i el de Sant Esteve demanen iniciar
//    sessió.
//  - Les notícies de tots els ajuntaments: hi ha actes que no s'anuncien enlloc més.
//  - Generalitat, Pirineja i Surt de Casa. Femturisme no porta res de la comarca.

import type { Acte } from './agenda-aparella'
import { baixaPlone, intenta, netejaTitol, normalitza, type MunicipiPlone } from './agenda-comu'
import { baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaEventOn,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  NAVEGADOR,
  nomAjuntament,
  textPla,
} from './agenda-connectors'
import type { Comarca } from './agenda-recull'
import { llocJussa, municipiDelText, municipiJussa, pobleJussa } from './pobles-jussa'

const CODI = 'pallars-jussa'
const FONT = `agenda-${CODI}`

// El nom de cada un és també el de la seva font: si un dia una web falla, les altres no compten.
const AMB_PLONE: Record<string, MunicipiPlone> = {
  abella: { codi: '250019', nom: 'Abella de la Conca', base: 'https://abellaconca.ddl.net' },
  'castell-de-mur': { codi: '259046', nom: 'Castell de Mur', base: 'https://www.castellmur.cat' },
  'conca-de-dalt': { codi: '251615', nom: 'Conca de Dalt', base: 'https://www.concadalt.cat' },
  gavet: { codi: '250984', nom: 'Gavet de la Conca', base: 'https://gavet.cat' },
  isona: { codi: '251155', nom: 'Isona i Conca Dellà', base: 'https://www.isonaiconcadella.cat' },
  llimiana: { codi: '251288', nom: 'Llimiana', base: 'https://www.llimiana.cat' },
  salas: { codi: '251902', nom: 'Salàs de Pallars', base: 'https://www.salas.cat' },
  'sant-esteve': {
    codi: '251961',
    nom: 'Sant Esteve de la Sarga',
    base: 'https://www.santesteve.cat',
  },
  sarroca: { codi: '252017', nom: 'Sarroca de Bellera', base: 'https://sarrocabellera.ddl.net' },
  senterada: { codi: '252022', nom: 'Senterada', base: 'https://www.senterada.cat' },
  talarn: { codi: '252154', nom: 'Talarn', base: 'https://www.talarn.cat' },
  tremp: { codi: '252347', nom: 'Tremp', base: 'https://www.ajuntamentdetremp.cat' },
}
const POBLA = {
  codi: '251713',
  nom: 'la Pobla de Segur',
  base: 'https://www.lapobladesegur.cat',
}
const TORRE = {
  codi: '252271',
  nom: 'la Torre de Cabdella',
  base: 'https://www.torredecapdella.org',
}

// Una fitxa per llegir: els actes són els que hi diu.
type Fitxa = Pick<
  Acte,
  'titol' | 'dataInici' | 'dataFi' | 'font' | 'fontId' | 'fontNom' | 'fontUrl' | 'cartell'
>
const perLlegir = (f: Fitxa): Acte => ({
  ...f,
  // Sense imatge, es llegeix el text.
  cartell: f.cartell ?? f.fontUrl,
  horaInici: null,
  horaFi: null,
  lloc: null,
  municipiCodi: null,
})

// --------------------------------------------------------------------------

async function baixaComarcal(avui: string): Promise<Acte[]> {
  const web = 'https://pallarsjussa.info'
  const fitxes = await baixaEventOn(`${web}/esdeveniments/`, avui)
  return fitxes.map(({ id, titol, dataInici, dataFi, imatge }) =>
    perLlegir({
      titol,
      dataInici,
      dataFi,
      font: `${FONT}-comarcal`,
      fontId: `evo-${id}`,
      fontNom: 'Agenda Pallars Jussà (pallarsjussa.info)',
      fontUrl: `${web}/?p=${id}`,
      cartell: imatge,
    })
  )
}

// --------------------------------------------------------------------------
// WordPress: el que s'hi ha publicat des d'un dia.

const suma = (dia: string, dies: number) =>
  new Date(Date.parse(dia) + dies * 86_400_000).toISOString().slice(0, 10)

interface Entrada {
  id: string
  titol: string
  url: string
  data: string // de publicació
}

async function entradesWordPress(web: string, tipus: string, des: string): Promise<Entrada[]> {
  const entrades = JSON.parse(
    await baixaText(
      `${web}/wp-json/wp/v2/${tipus}?per_page=50&after=${des}T00:00:00&_fields=id,date,link,title`
    )
  ) as { id: number; date: string; link: string; title: { rendered: string } }[]
  return entrades.map((e) => ({
    id: String(e.id),
    titol: textPla(e.title.rendered),
    url: e.link,
    data: e.date.slice(0, 10),
  }))
}

// --------------------------------------------------------------------------
// La Vall Fosca. L'agenda de la web de l'ajuntament només n'ensenya els cinc propers actes.

const VALL_FOSCA = 'https://www.vallfosca.net'
// Els actes s'hi anuncien, com a molt, uns mesos abans.
const DIES_ANUNCI = 180

async function baixaVallFosca(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (const e of await entradesWordPress(VALL_FOSCA, 'esdeveniment', suma(avui, -DIES_ANUNCI))) {
    const fitxa = await baixaText(e.url)
    const [, dia = '', mes, any] =
      /calendar[^>]*><\/i><span[^>]*>(\d+)\/(\d+)\/(\d+)</.exec(fitxa) ?? []
    if (!any) throw new Error(`una fitxa no diu el dia (ha canviat?): ${e.url}`)
    const data = `${any}-${mes}-${dia.padStart(2, '0')}`
    // El cartell és dins del text, reduït («…-724x1024.jpg»), o a la llista de documents.
    const cartell =
      /<img[^>]* src="([^"]+)"[^>]* class="wp-image-/.exec(fitxa) ??
      /<a[^>]* href="([^"]+\/uploads\/[^"]+\.(?:pdf|jpe?g|png))"/.exec(fitxa)
    resultats.push(
      perLlegir({
        titol: e.titol,
        dataInici: data,
        dataFi: data,
        font: `${FONT}-vall-fosca`,
        fontId: `vallfosca-${e.id}`,
        fontNom: 'Vall Fosca (vallfosca.net)',
        fontUrl: e.url,
        cartell: cartell?.[1]?.replace(/-\d+x\d+(?=\.\w+$)/, ''),
      })
    )
  }
  return resultats
}

// --------------------------------------------------------------------------
// Notícies: totes les que han sortit fa poc, perquè pel títol no se sap si anuncien cap acte. Cada
// fitxa es queda a la taula fins que la web ja no la torna a portar: així només es llegeix una vegada.

const DIES_NOTICIA = 45
const DIES_FITXA = 60

async function noticiesPlone(web: string): Promise<Entrada[]> {
  const rss = await baixaText(
    `${web}/search_rss?sort_on=effective&sort_order=reverse&portal_type:list=News%20Item`,
    NAVEGADOR
  )
  if (!rss.includes('<rdf:RDF')) throw new Error('la llista de notícies ha canviat')
  return [...rss.matchAll(/<item [\s\S]*?<\/item>/g)].map(([item]) => {
    const camp = (nom: string) =>
      netejaTitol(new RegExp(`<${nom}>([\\s\\S]*?)</${nom}>`).exec(item)?.[1] ?? '')
    const url = camp('link')
    return {
      id: url.split('/').at(-1)!,
      titol: camp('title'),
      url,
      data: camp('dc:date').slice(0, 10).replace(/\//g, '-'),
    }
  })
}

async function baixaNoticies(avui: string): Promise<Acte[]> {
  const des = suma(avui, -DIES_NOTICIA)
  const webs = [
    ...Object.values(AMB_PLONE).map((m) => ({ ...m, baixa: () => noticiesPlone(m.base) })),
    ...[POBLA, TORRE].map((m) => ({
      ...m,
      baixa: () => entradesWordPress(m.base, 'posts', des),
    })),
  ]
  const llistes = await Promise.all(
    webs.map(async ({ codi, nom, baixa }) => {
      const noticies = (await intenta(`notícies de ${nom}`, baixa)) ?? []
      return noticies
        .filter(({ data }) => data >= des)
        .map(({ id, titol, url, data }) =>
          perLlegir({
            titol,
            dataInici: data,
            dataFi: suma(data, DIES_FITXA),
            font: `${FONT}-noticies`,
            fontId: `noticia-${codi}-${id}`,
            fontNom: nomAjuntament(nom),
            fontUrl: url,
          })
        )
    })
  )
  return llistes.flat()
}

// --------------------------------------------------------------------------

export const PALLARS_JUSSA: Comarca = {
  codi: CODI,
  fonts: [
    ['comarcal', baixaComarcal],
    ...Object.entries(AMB_PLONE).map(([nom, municipi]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const actes = await baixaPlone(municipi, `${FONT}-${nom}`)
        return actes.map((a) => ({ ...a, fontNom: nomAjuntament(municipi.nom) }))
      },
    ]),
    [
      'pobla',
      (avui) =>
        baixaTribe(
          {
            base: POBLA.base,
            font: `${FONT}-pobla`,
            fontNom: nomAjuntament(POBLA.nom),
            municipi: () => POBLA.codi,
          },
          avui
        ),
    ],
    ['vall-fosca', baixaVallFosca],
    ['noticies', baixaNoticies],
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
      (avui) =>
        baixaPirineja({
          font: `${FONT}-pirineja`,
          avui,
          municipiDe: municipiDelText,
          comarca: CODI,
        }),
    ],
    [
      'surtdecasa',
      // El poble hi va en un camp propi i n'hi ha de tot el Pirineu: ha de ser exacte.
      (avui) =>
        baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiJussa,
          edicio: 'pirineus',
        }),
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleJussa,
  municipiDe: municipiJussa,
  llocDe: llocJussa,
  enCatala: normalitza,
  // Un celler que hi anuncia els seus tastos.
  privats: /\bsolana i roivert\b|\bceller solana\b/i,
}
