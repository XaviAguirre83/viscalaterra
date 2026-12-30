// Les fonts de l'agenda de l'Alt Urgell, per a la recollida en la taula intermèdia
// (agenda-recull.ts):
//
//  - la Seu d'Urgell (laseu.cat, WordPress): la REST (`wp/v2/event`) llista els actes; el dia, l'hora
//    i la sala són a la fitxa. Un post per data.
//  - RàdioSeu: llistat paginat, i cada fitxa porta un JSON-LD amb les dates i el lloc. L'hora bona és
//    la del text.
//  - Consell Comarcal (Drupal): llistat amb els dies, sense el lloc (surt al títol). Va per llegir.
//  - 16 ajuntaments amb Plone: iCal. El de Cabó demana iniciar sessió i Oliana no en té.
//  - Notícies dels ajuntaments i del Consell: els pobles petits hi pengen el cartell, i no surt enlloc
//    més. Oliana té un Plone antic.
//  - Generalitat, Pirineja i Surt de Casa: per llegir, menys la primera. El programa de Nadal de la Seu
//    és un PDF que enllacen totes dues.

import type { Acte } from './agenda-aparella'
import { baixaPlone, esActe, netejaTitol, normalitza, type MunicipiPlone } from './agenda-comu'
import { baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  eventsLd,
  NAVEGADOR,
  nomAjuntament,
  textPla,
} from './agenda-connectors'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesPlone,
  perLlegir,
  suma,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesProperes, endema, horariDinsText } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import { llocUrgell, municipiDelText, municipiUrgell, pobleUrgell } from './pobles-urgell'
import { fetchAmbReintents } from './xarxa'

const CODI = 'alt-urgell'
const FONT = `agenda-${CODI}`

const LASEU = 'https://laseu.cat'
const RADIOSEU = 'https://www.radioseu.cat'
const CONSELL = 'https://www.alturgell.cat'

// El nom de cada un és també el de la seva font.
const AMB_PLONE: Record<string, MunicipiPlone> = {
  'alas-i-cerc': { codi: '250058', nom: 'Alàs i Cerc', base: 'https://alascerc.ddl.net' },
  arseguel: { codi: '250328', nom: 'Arsèguel', base: 'https://arseguel.ddl.net' },
  bassella: { codi: '250447', nom: 'Bassella', base: 'https://www.bassella.cat' },
  cava: { codi: '250714', nom: 'Cava', base: 'https://cava.ddl.net' },
  'coll-de-nargo': { codi: '250772', nom: 'Coll de Nargó', base: 'https://collnargo.ddl.net' },
  estamariu: { codi: '250886', nom: 'Estamariu', base: 'https://estamariu.ddl.net' },
  figols: { codi: '259084', nom: 'Fígols i Alinyà', base: 'https://figolsalinya.ddl.net' },
  josa: { codi: '259101', nom: 'Josa i Tuixén', base: 'https://www.josaituixent.cat' },
  montferrer: {
    codi: '251403',
    nom: 'Montferrer i Castellbò',
    base: 'https://www.montferrercastellbo.cat',
  },
  organya: { codi: '251556', nom: 'Organyà', base: 'https://www.organya.cat' },
  peramola: { codi: '251654', nom: 'Peramola', base: 'https://www.peramola.cat' },
  'pont-de-bar': { codi: '250306', nom: 'el Pont de Bar', base: 'https://www.pontbar.cat' },
  ribera: { codi: '251850', nom: "Ribera d'Urgellet", base: 'https://www.riberaurgellet.cat' },
  'valls-aguilar': {
    codi: '259062',
    nom: "les Valls d'Aguilar",
    base: 'https://vallsaguilar.ddl.net',
  },
  'valls-valira': {
    codi: '252398',
    nom: 'les Valls de Valira',
    base: 'https://vallsvalira.ddl.net',
  },
  vansa: { codi: '259097', nom: 'la Vansa i Fórnols', base: 'https://www.lavansaifornols.cat' },
}
const SEU = { codi: '252038', nom: "la Seu d'Urgell" }
const NOMES_NOTICIES: MunicipiPlone[] = [
  { codi: '250616', nom: 'Cabó', base: 'https://cabo.ddl.net' },
  { codi: '251497', nom: 'Oliana', base: 'https://www.ajuntamentoliana.cat' },
]

// --------------------------------------------------------------------------
// La Seu. La web no filtra per la data de l'acte: es demana el que s'hi ha publicat l'últim any.

const DIES_ANUNCI = 365

async function baixaLaSeu(avui: string): Promise<Acte[]> {
  const posts: { id: number; link: string; title: { rendered: string } }[] = []
  for (let pagina = 1; ; pagina++) {
    const res = await fetchAmbReintents(
      `${LASEU}/wp-json/wp/v2/event?per_page=100&page=${pagina}` +
        `&after=${suma(avui, -DIES_ANUNCI)}T00:00:00&_fields=id,link,title`,
      3,
      NAVEGADOR
    )
    if (!res.ok) throw new Error(`Error ${res.status} baixant el llistat`)
    posts.push(...((await res.json()) as typeof posts))
    if (pagina >= Number(res.headers.get('x-wp-totalpages') ?? 1)) break
  }
  const resultats: Acte[] = []
  let ambData = 0
  for (const post of posts) {
    const html = await baixaFitxa(post.link)
    if (!html) continue
    const camp = (nom: string) =>
      new RegExp(
        `townblock-acf-field--field-${nom}[\\s\\S]*?townblock-acf-field__value">([\\s\\S]*?)</span>`
      ).exec(html)?.[1]
    const m = /(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}:\d{2}))?/.exec(camp('start_date') ?? '')
    if (!m) continue
    ambData++
    const data = `${m[3]}-${m[2]}-${m[1]}`
    if (data < avui) continue
    const titol = netejaTitol(post.title.rendered)
    const lloc = textPla(camp('location') ?? '') || null
    resultats.push({
      titol,
      dataInici: data,
      dataFi: data,
      ...netejaHores(horaDe(m[4]), null, true),
      municipiCodi: municipiDelText(lloc ?? '') ?? municipiDelText(titol) ?? SEU.codi,
      lloc,
      font: `${FONT}-seu`,
      fontId: `laseu-${post.id}`,
      fontNom: nomAjuntament(SEU.nom),
      fontUrl: post.link,
    })
  }
  if (!ambData) throw new Error('cap fitxa no diu el dia (ha canviat la web?)')
  return resultats
}

// --------------------------------------------------------------------------
// RàdioSeu

// «Dates: 12 i 19 de desembre i 2 de gener»: el JSON-LD en fa un rang, que hi posaria també els dies
// del mig.
function diesSolts(text: string, dataInici: string): string[] {
  for (const frase of text.split(/\.\s+/)) {
    const dies = datesProperes(frase.replace(/^Dates?: /i, ''), dataInici).map((d) => d.dataInici)
    if (dies.some((dia, i) => dia > endema(dies[i - 1] ?? dia))) return dies
  }
  return []
}

async function caminsRadioSeu(): Promise<Set<string>> {
  const camins = new Set<string>()
  for (let pagina = 1; pagina <= 20; pagina++) {
    const res = await fetchAmbReintents(
      `${RADIOSEU}/agenda/${pagina > 1 ? `page/${pagina}/` : ''}`,
      3,
      NAVEGADOR
    )
    if (res.status === 404 && pagina > 1) break
    if (!res.ok) throw new Error(`Error ${res.status} baixant el llistat`)
    const abans = camins.size
    for (const [, cami = ''] of (await res.text()).matchAll(
      /href="(\/agenda\/radioseu_agenda_\d+\/)"/g
    ))
      camins.add(cami)
    if (camins.size === abans) break
  }
  if (!camins.size) throw new Error('cap acte al llistat (ha canviat la web?)')
  return camins
}

async function baixaRadioSeu(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (const cami of await caminsRadioSeu()) {
    const html = await baixaFitxa(`${RADIOSEU}${cami}`)
    const ld = html ? eventsLd(html)[0] : null
    if (!ld?.name || !ld.startDate) continue
    const dataInici = ld.startDate.slice(0, 10)
    const fi = (ld.endDate ?? ld.startDate).slice(0, 10)
    const dataFi = fi < dataInici ? dataInici : fi
    if (dataFi < avui) continue
    const titol = netejaTitol(ld.name)
    const lloc = netejaTitol(ld.location?.name ?? '').replace(/^Lloc:\s*|\.$/g, '') || null
    const text = textPla(ld.description ?? '')
    // Al JSON-LD, la fi gairebé sempre és un farciment (una o dues hores justes després de l'inici) i
    // l'inici no sempre és el bo: mana el text.
    const { horaInici } = netejaHores(
      horaDe(ld.startDate),
      horaDe(ld.endDate),
      dataInici === dataFi
    )
    const acte: Acte = {
      titol,
      dataInici,
      dataFi,
      ...(horariDinsText(text) ?? { horaInici, horaFi: null }),
      municipiCodi: municipiDelText(lloc ?? '') ?? municipiDelText(titol),
      lloc,
      font: `${FONT}-radioseu`,
      fontId: `rs-${/_(\d+)\/$/.exec(cami)?.[1]}`,
      fontNom: 'RàdioSeu',
      fontUrl: `${RADIOSEU}${cami}`,
    }
    const dies = diesSolts(text, dataInici)
    if (!dies.length) resultats.push(acte)
    for (const dia of dies)
      resultats.push({
        ...acte,
        dataInici: dia,
        dataFi: dia,
        fontId: `${acte.fontId}-${dia}`,
        fontUrl: `${acte.fontUrl}#${dia}`,
      })
  }
  return resultats
}

// --------------------------------------------------------------------------
// Consell Comarcal

async function baixaConsell(): Promise<Acte[]> {
  const perCami = new Map<string, Acte>()
  for (let pagina = 0; pagina < 20; pagina++) {
    const html = await baixaText(`${CONSELL}/agenda?page=${pagina}`, NAVEGADOR)
    for (const fila of html.split('<div class="views-row ').slice(1)) {
      const [, cami, titol = ''] =
        /views-field-title">\s*<span class="field-content"><a href="([^"]+)">([\s\S]*?)<\/a>/.exec(
          fila
        ) ?? []
      // «2026-12-23 09:00 - Dc, 2026-12-30 09:00» o, el mateix dia, «… 11:00 - 19:00».
      const dies = [
        ...textPla(fila.split('views-field-title')[0] ?? '').matchAll(/\d{4}-\d{2}-\d{2}/g),
      ].map(([dia]) => dia)
      if (!cami || !dies.length) continue
      // Un mateix acte pot sortir en més d'una fila.
      const abans = perCami.get(cami)
      if (abans) dies.push(abans.dataInici, abans.dataFi)
      dies.sort()
      perCami.set(
        cami,
        perLlegir({
          titol: textPla(titol),
          dataInici: dies[0]!,
          dataFi: dies.at(-1)!,
          font: `${FONT}-consell`,
          fontId: `cc-${cami.replace(/^\/agenda\//, '')}`,
          fontNom: "Consell Comarcal de l'Alt Urgell",
          fontUrl: `${CONSELL}${cami}`,
        })
      )
    }
    if (!html.includes('pager-next')) break
  }
  if (!perCami.size) throw new Error('cap acte al llistat (ha canviat la web?)')
  return [...perCami.values()]
}

// Les notícies van de cinc en cinc, de la més nova a la més vella.
async function noticiesConsell(des: string): Promise<Entrada[]> {
  const entrades: Entrada[] = []
  for (let pagina = 0; pagina < 10; pagina++) {
    const html = await baixaText(`${CONSELL}/noticies?page=${pagina}`, NAVEGADOR)
    const files = [
      ...html.matchAll(
        /field-post-date">(\d\d)\/(\d\d)\/(\d{4})<[\s\S]*?<h2><a href="([^"]+)">([\s\S]*?)<\/a>/g
      ),
    ].map(([, dia, mes, any, cami = '', titol = '']) => ({
      id: decodeURIComponent(cami).split('/').at(-1)!,
      titol: textPla(titol),
      url: `${CONSELL}${cami}`,
      data: `${any}-${mes}-${dia}`,
    }))
    if (!files.length) {
      if (pagina) break
      throw new Error('la llista de notícies ha canviat')
    }
    entrades.push(...files)
    if (files.at(-1)!.data < des) break
  }
  return entrades
}

// --------------------------------------------------------------------------

const NOTICIES: WebNoticies[] = [
  ...[...Object.values(AMB_PLONE), ...NOMES_NOTICIES].map(({ codi, nom, base }) => ({
    codi,
    fontNom: nomAjuntament(nom),
    baixa: () => noticiesPlone(base),
  })),
  {
    codi: SEU.codi,
    fontNom: nomAjuntament(SEU.nom),
    baixa: (des) => entradesWordPress(LASEU, 'posts', des),
  },
  { codi: 'consell', fontNom: "Consell Comarcal de l'Alt Urgell", baixa: noticiesConsell },
]

// --------------------------------------------------------------------------

export const ALT_URGELL: Comarca = {
  codi: CODI,
  fonts: [
    ['seu', baixaLaSeu],
    ['radioseu', baixaRadioSeu],
    ['consell', baixaConsell],
    ...Object.entries(AMB_PLONE).map(([nom, municipi]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const actes = await baixaPlone(municipi, `${FONT}-${nom}`)
        // Organyà hi té tots els dies internacionals de l'any.
        return actes.filter(esActe).map((a) =>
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
          municipiDe: municipiUrgell,
          edicio: 'pirineus',
        })
        return actes.map(perLlegir)
      },
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleUrgell,
  municipiDe: municipiUrgell,
  llocDe: llocUrgell,
  enCatala: (titol) =>
    normalitza(titol)
      .replace(/ (?:- )?(?:(?:a|de) )?la seu(?: d.?urgell)?\b/g, '')
      .trim(),
  // Les classes d'un centre de benestar.
  privats: /\bespai ikigai\b/i,
}
