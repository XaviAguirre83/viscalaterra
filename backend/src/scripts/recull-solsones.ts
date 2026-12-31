// Les fonts de l'agenda del Solsonès, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Turisme Solsonès: The Events Calendar, amb actes de tota la comarca. El poble és al començament del
//    títol («TORÀ: concert d'any nou», «ARDÈVOL (Pinós) – PESSEBRE VIVENT») i el lloc, gairebé sempre, al
//    text: són fitxes per llegir.
//  - Vall de Lord (Sant Llorenç de Morunys, Guixers, la Coma i la Pedra i part de Navès): EventPrime.
//  - Solsona: Plone antic, sense l'iCal comú. Els esdeveniments i les notícies es llegeixen de la pàgina.
//    L'agenda de Nadal i la de la Festa Major són un PDF a heyzine.com.
//  - Cine París de Solsona, d'una associació sense ànim de lucre: la cartellera de la setmana.
//  - Biblioteca Carles Morató (Drupal): el calendari de cada mes. `/activitats` només n'ensenya quinze.
//  - Els altres ajuntaments, amb Plone: iCal, gairebé sempre buit, i notícies. Lladurs i Odèn no tenen
//    cap de les dues coses.
//  - Notícies de Nació Solsona (etiqueta «agenda cultural»), del Museu, del Carnaval i del Consell
//    Comarcal, i els programes del Carnaval de Solsona i del Brut i la Bruta de Torà.
//  - Generalitat, Cicle Gaudí, femturisme i Surt de Casa (Solsona és a Centre i Torà, a Ponent).
//
// El servidor de staging no arriba a ajsolsona.cat ni a femturisme (403): aquestes fonts, i Surt de Casa,
// les baixa l'ordinador de l'usuari (recull.sh).

import type { Acte } from './acte'
import {
  baixaCicleGaudi,
  baixaEventPrime,
  baixaFemturisme,
  baixaSurtdecasa,
} from './agenda-agregadors'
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
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesPlone,
  perLlegir,
  TRAMITS,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesProperes } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import { llocSolsones, municipiSolsones, nomSolsones, pobleSolsones } from './pobles-solsones'

const CODI = 'solsones'
const FONT = `agenda-${CODI}`
const SOLSONA = '252075'

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomSolsones(codi),
  base,
})

// El nom de cada un és també el de la seva font.
const AMB_PLONE: Record<string, MunicipiPlone> = {
  biosca: municipi('250557', 'https://biosca.ddl.net'),
  castellar: municipi('250642', 'https://castellarribera.ddl.net'),
  clariana: municipi('250753', 'https://clarianacardener.ddl.net'),
  coma: municipi('251636', 'https://www.comapedra.cat'),
  guixers: municipi('251116', 'https://www.guixers.cat'),
  llobera: municipi('251291', 'https://www.llobera.cat'),
  molsosa: municipi('251364', 'https://molsosa.ddl.net'),
  naves: municipi('251462', 'https://www.naves.cat'),
  olius: municipi('251517', 'https://www.olius.cat'),
  pinell: municipi('251667', 'https://www.pinelldesolsones.cat'),
  pinos: municipi('251673', 'https://pinos.ddl.net'),
  riner: municipi('251863', 'https://riner.ddl.net'),
  tora: municipi('252234', 'https://www.tora.cat'),
}
// Només les notícies: l'agenda és la de la Vall de Lord.
const SANT_LLORENC = municipi('251930', 'https://santllorens.ddl.net')

// El que no és cap acte: serveis i classes de cada setmana.
const SERVEIS =
  /\bbibliobus\b|oficina mobil|unitat mobil|^classes?\b|^programacio estable\b|^ple (municipal|ordinari|extraordinari|de l)|\btancat\b|^canvi d.?horari|^(obertes les )?(pre)?inscripcio|^recollida d/

const { directesOFitxes } = filtreDeFitxes({ serveis: SERVEIS, municipiDe: municipiSolsones })

// --------------------------------------------------------------------------
// Turisme Solsonès

// «ARDÈVOL (Pinós) – PESSEBRE VIVENT» → el títol i el municipi. Si el que hi ha davant no és un poble
// («PUB SPUTNIK (Solsona): …»), el títol es queda sencer.
function pobleDavant(titol: string): { titol: string; municipiCodi: string | null } {
  const [, davant = '', entreParentesis = '', resta = ''] =
    /^([^:–(]+?)\s*(?:\(([^)]+)\))?\s*(?::| [–-] )\s*(.+)$/.exec(titol) ?? []
  const delPoble = municipiSolsones(davant)
  return delPoble
    ? { titol: resta, municipiCodi: delPoble }
    : { titol, municipiCodi: municipiSolsones(entreParentesis) }
}

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://turismesolsones.com',
      font: `${FONT}-turisme`,
      fontNom: 'Turisme Solsonès',
      municipi: () => null,
    },
    avui
  )
  // El que dura uns quants dies hi té un acte per data, amb el mateix text: se'n fa una sola fitxa.
  const fitxes = new Map<string, Acte>()
  const directes: Acte[] = []
  for (const a of directesOFitxes(actes.map((a) => ({ ...a, ...pobleDavant(a.titol) })))) {
    if (!a.cartell) {
      directes.push(a)
      continue
    }
    const clau = `${normalitza(a.titol)} ${a.text}`
    const primera = fitxes.get(clau)
    if (!primera) fitxes.set(clau, { ...a })
    else {
      if (a.dataInici < primera.dataInici) primera.dataInici = a.dataInici
      if (a.dataFi > primera.dataFi) {
        // Quan passa la primera data, la fitxa ha de continuar sent la mateixa: val el número de l'última.
        primera.dataFi = a.dataFi
        primera.fontId = a.fontId
        primera.fontUrl = a.fontUrl
      }
    }
  }
  return [...directes, ...fitxes.values()]
}

// --------------------------------------------------------------------------
// Ajuntament de Solsona

const WEB_SOLSONA = 'https://www.ajsolsona.cat'

// «Agenda de Nadal»: el PDF que hi ha darrere d'un enllaç de heyzine.com.
async function programaHeyzine(html: string): Promise<string | null> {
  const enllac = /href="(https:\/\/heyzine\.com\/flip-book\/[^"]+)"/.exec(html)?.[1]
  const llibre = enllac && (await baixaFitxa(enllac))
  return (llibre && /https:\/\/[^"'\s\\]+\.pdf/.exec(llibre)?.[0]) || null
}

async function baixaSolsona(): Promise<Acte[]> {
  const llista = `${WEB_SOLSONA}/la-ciutat/esdeveniments`
  const html = await baixaText(llista, NAVEGADOR)
  const urls = new Set(
    [...html.matchAll(/href="([^"#?]+)"/g)]
      .map((m) => m[1]!)
      .filter((url) => url.startsWith(`${llista}/`) && !url.includes('/aggregator/'))
  )
  if (!urls.size) throw new Error('cap esdeveniment a la llista (ha canviat la pàgina?)')
  const actes: Acte[] = []
  for (const url of urls) {
    const fitxa = await baixaFitxa(url)
    if (!fitxa) continue
    const quan = (camp: string) =>
      new RegExp(`id="parent-fieldname-${camp}Date"[^>]*datetime="([^"]+)"`).exec(fitxa)?.[1]
    const [inici, fi] = [quan('start'), quan('end')]
    if (!inici) {
      console.warn(`  · Solsona, fitxa sense data: ${url}`)
      continue
    }
    const dataInici = inici.slice(0, 10)
    const dataFi = (fi ?? inici).slice(0, 10)
    const titol = textPla(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(fitxa)?.[1] ?? '')
    const contingut =
      /<div id="content">[\s\S]*?(?=<div id="viewlet-below-content">)/.exec(fitxa)?.[0] ?? ''
    actes.push({
      titol: titol.replace(/^EXPOSICIÓ: /, 'Exposició: '),
      dataInici,
      dataFi,
      // La d'una exposició és la de la inauguració.
      ...(dataInici === dataFi
        ? netejaHores(horaDe(inici), horaDe(fi), true)
        : { horaInici: null, horaFi: null }),
      lloc:
        textPla(
          /id="parent-fieldname-location-[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(fitxa)?.[1] ?? ''
        ) || null,
      municipiCodi: SOLSONA,
      font: `${FONT}-solsona`,
      fontId: `solsona-${slug(url.split('/').at(-1)!)}`,
      fontNom: nomAjuntament('Solsona'),
      fontUrl: url,
      cartell: await programaHeyzine(contingut),
      text: textNet(contingut),
    })
  }
  return directesOFitxes(actes)
}

async function noticiesSolsona(): Promise<Entrada[]> {
  const html = await baixaText(`${WEB_SOLSONA}/la-ciutat/noticies`, NAVEGADOR)
  const noticies = html.split('<article class="tileItem').flatMap((tros) => {
    const data = /datetime="(\d{4})\/(\d\d)\/(\d\d)/.exec(tros)
    const [, url, titol = ''] =
      /<h2[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(tros) ?? []
    if (!data || !url) return []
    return [
      { id: url.split('/').at(-1)!, titol: textPla(titol), url, data: data.slice(1).join('-') },
    ]
  })
  if (!noticies.length) throw new Error('la llista de notícies ha canviat')
  return noticies
}

// --------------------------------------------------------------------------
// Cine París: un títol per dia («Dissabte 02 gener») i, a sota, les sessions.

const CARTELLERA = 'https://www.cineparis.cat/cartellera/'

async function baixaCineParis(avui: string): Promise<Acte[]> {
  const html = await baixaText(CARTELLERA, NAVEGADOR)
  if (!html.includes('wpt_listing')) throw new Error('la cartellera ha canviat')
  return html
    .split(/<h3 class="wpt_listing_group day">/)
    .slice(1)
    .flatMap((tros) => {
      const dia = textPla(tros.split('</h3>')[0]!)
      const [data] = datesProperes(dia.replace(/ 0?(\d{1,2}) (?=\p{L})/u, ' $1 de '), avui)
      if (!data) {
        console.warn(`  · Cine París, dia no reconegut: «${dia}»`)
        return []
      }
      return tros
        .split('<div class="wp_theatre_event">')
        .slice(1)
        .flatMap((sessio) => {
          const camp = (nom: string) =>
            textPla(
              new RegExp(`<div class="wp_theatre_event_${nom}">([\\s\\S]*?)</div>`).exec(
                sessio
              )?.[1] ?? ''
            )
          const [titol, hora] = [camp('title'), horaDe(camp('datetime').padStart(5, '0'))]
          if (!titol || !hora) return []
          const id = `${data.dataInici}-${hora.replace(':', '')}`
          return [
            {
              titol: `Cinema: ${titol}`,
              dataInici: data.dataInici,
              dataFi: data.dataInici,
              horaInici: hora,
              horaFi: null,
              lloc: 'Cine París',
              municipiCodi: SOLSONA,
              font: `${FONT}-cine-paris`,
              fontId: `paris-${id}-${slug(titol)}`,
              fontNom: 'Cine París',
              fontUrl: `${CARTELLERA}#${id}`,
            },
          ]
        })
    })
}

// --------------------------------------------------------------------------
// Biblioteca

const BIBLIOTECA = 'http://bibliotecasolsona.cat'
const MESOS_BIBLIOTECA = 6

async function baixaBiblioteca(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (let i = 0; i < MESOS_BIBLIOTECA; i++) {
    const mes = new Date(Date.UTC(Number(avui.slice(0, 4)), Number(avui.slice(5, 7)) - 1 + i, 1))
      .toISOString()
      .slice(0, 7)
    const html = await baixaText(`${BIBLIOTECA}/calendari/mes/${mes}`, NAVEGADOR)
    if (!html.includes('id="calendari-')) throw new Error('el calendari ha canviat')
    for (const [, node = '', nom = '', inici = ''] of html.matchAll(
      /<a href="\/node\/(\d+)">([^<]+)<\/a>[\s\S]*?property="dc:date"[^>]*content="([^"]+)"/g
    )) {
      const data = inici.slice(0, 10)
      const titol = netejaTitol(nom)
      if (data < avui) continue
      actes.set(`${node}-${data}`, {
        titol,
        dataInici: data,
        dataFi: data,
        horaInici: horaDe(inici),
        horaFi: null,
        // El club radiofònic no es fa a la biblioteca.
        lloc: /radiof[oò]nic/i.test(titol) ? null : 'Biblioteca Carles Morató',
        municipiCodi: SOLSONA,
        font: `${FONT}-biblioteca`,
        fontId: `bib-${node}-${data}`,
        fontNom: 'Biblioteca Carles Morató',
        fontUrl: `${BIBLIOTECA}/node/${node}#${data}`,
        text: '',
      })
    }
  }
  return directesOFitxes(limitaRepetits([...actes.values()], avui))
}

// --------------------------------------------------------------------------
// Notícies

const NACIO = 'https://naciodigital.cat/solsona/tag/agenda-cultural'

// La llista no porta el text: és a les dades estructurades de cada notícia.
async function noticiesNacio(des: string): Promise<Entrada[]> {
  const html = await baixaText(NACIO, NAVEGADOR)
  const articles = html.split('<article class="NOTICIA').slice(1)
  if (!articles.length) throw new Error('la llista de notícies ha canviat')
  const entrades: Entrada[] = []
  for (const article of articles) {
    const [, url, titol = ''] =
      /<a itemprop="url"\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(article) ?? []
    const data = /(\d\d)\/(\d\d)\/(\d{4})\s*<\/p>/.exec(article)?.slice(1).reverse().join('-')
    if (!url || !data) throw new Error('la llista de notícies ha canviat')
    if (data < des) continue
    const cos = /"articleBody":"((?:[^"\\]|\\.)*)"/.exec((await baixaFitxa(url)) ?? '')?.[1]
    entrades.push({
      id: slug(
        url
          .split('/')
          .at(-1)!
          .replace(/\.html$/, '')
      ),
      titol: textPla(titol),
      url,
      data,
      text: cos && textNet(cos.replace(/\\[nrt]/g, ' ').replace(/\\(.)/g, '$1')),
    })
  }
  return entrades
}

const web = (codi: string, fontNom: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom,
  baixa,
})

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter((n) => esActe(n) && !TRAMITS.test(n.titol))

// --------------------------------------------------------------------------
// Les dues festes grosses de l'hivern: la pàgina del programa, que les associacions omplen quan
// s'acosta la data. És una sola fitxa, amb tots els actes a dins.

// La festa que ve: totes dues cauen com a molt tard a mitjan març.
const anyFesta = (avui: string) => Number(avui.slice(0, 4)) + (avui.slice(5) > '03-15' ? 1 : 0)

const programa = (
  avui: string,
  o: { titol: string; font: string; fontNom: string; fontUrl: string; text: string }
) =>
  perLlegir({
    ...o,
    titol: `${o.titol} ${anyFesta(avui)}`,
    dataInici: avui,
    dataFi: `${anyFesta(avui)}-03-15`,
    font: `${FONT}-${o.font}`,
    fontId: `${o.font}-${anyFesta(avui)}`,
  })

async function baixaBrut(avui: string): Promise<Acte[]> {
  const [pagina] = JSON.parse(
    await baixaText(
      'https://brutibruta.com/wp-json/wp/v2/pages?slug=programacio&_fields=link,content'
    )
  ) as { link: string; content: { rendered: string } }[]
  if (!pagina) throw new Error('no hi ha la pàgina del programa')
  return [
    programa(avui, {
      titol: 'Festa del Brut i la Bruta',
      font: 'brut',
      fontNom: 'El Brut i la Bruta',
      fontUrl: pagina.link,
      // Els codis del maquetador («[et_pb_text …]») no són text.
      text: textNet(pagina.content.rendered.replace(/\[\/?et_pb[^\]]*\]/g, ' ')),
    }),
  ]
}

async function baixaCarnaval(avui: string): Promise<Acte[]> {
  const url = `https://carnavalsolsona.com/programa/programa-${anyFesta(avui)}/`
  const html = await baixaText(url, NAVEGADOR)
  const contingut = /<section class="programa-content"[\s\S]*?<\/main>/.exec(html)?.[0]
  if (!contingut) throw new Error('la pàgina del programa ha canviat')
  return [
    programa(avui, {
      titol: 'Carnaval de Solsona',
      font: 'carnaval',
      fontNom: 'Carnaval de Solsona',
      fontUrl: url,
      // «Pròxim» marca l'acte que ve: es mou cada dia.
      text: textNet(contingut).replace(/ Pròxim(?= )/g, ''),
    }),
  ]
}

// --------------------------------------------------------------------------

export const SOLSONES: Comarca = {
  codi: CODI,
  fonts: [
    ['turisme', baixaTurisme],
    [
      'vall-lord',
      (avui) =>
        baixaEventPrime({
          pagina: 'https://lavalldelord.com/ca/all-events/',
          font: `${FONT}-vall-lord`,
          fontNom: 'Vall de Lord',
          prefix: 'lord',
          avui,
        }),
    ],
    ['solsona', baixaSolsona],
    ['cine-paris', baixaCineParis],
    ['biblioteca', baixaBiblioteca],
    ...Object.entries(AMB_PLONE).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => directesOFitxes(await baixaPlone(m, `${FONT}-${nom}`)),
    ]),
    [
      'noticies',
      (avui) =>
        noticies(
          [
            ...[...Object.values(AMB_PLONE), SANT_LLORENC].map((m) =>
              web(m.codi, nomAjuntament(m.nom), () => noticiesPlone(m.base))
            ),
            web('consell', 'Consell Comarcal del Solsonès', () =>
              noticiesPlone('https://www.elsolsones.cat')
            ),
            web('nacio', 'Nació Solsona', noticiesNacio),
            web('museu', 'Museu de Solsona', (des) =>
              entradesWordPress('https://museusolsona.cat', 'posts', des)
            ),
            web('carnaval', 'Carnaval de Solsona', (des) =>
              entradesWordPress('https://carnavalsolsona.com', 'posts', des)
            ),
          ],
          `${FONT}-noticies`,
          avui
        ),
    ],
    [
      'noticies-solsona',
      (avui) =>
        noticies(
          [web(SOLSONA, nomAjuntament('Solsona'), noticiesSolsona)],
          `${FONT}-noticies-solsona`,
          avui
        ),
    ],
    ['brut', baixaBrut],
    ['carnaval', baixaCarnaval],
    [
      'generalitat',
      async (avui) =>
        directesOFitxes(
          await baixaGeneralitat({
            comarca: CODI,
            font: `${FONT}-generalitat`,
            avui,
            municipiDe: municipiSolsones,
          })
        ),
    ],
    [
      'gaudi',
      () =>
        baixaCicleGaudi({
          sala: 'sant-llorenc-de-morunys',
          font: `${FONT}-gaudi`,
          municipiCodi: SANT_LLORENC.codi,
          lloc: 'Teatre Municipal',
        }),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiSolsones,
            ubicacions: [CODI],
          })
        ),
    ],
    [
      'surtdecasa',
      // Una edició darrere l'altra: la web demana deu segons entre peticions.
      async (avui) => {
        const actes: Acte[] = []
        for (const edicio of ['centre', 'ponent'] as const)
          actes.push(
            ...(await baixaSurtdecasa({
              font: `${FONT}-surtdecasa`,
              avui,
              municipiDe: municipiSolsones,
              edicio,
              perLlegir: true,
            }))
          )
        return actes
      },
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-solsona`],
  pobleDe: pobleSolsones,
  municipiDe: municipiSolsones,
  llocDe: llocSolsones,
  enCatala: normalitza,
  generics:
    'anys biblioteca cicle cinema club concert conte dansa espectacle familia festa hora lectura llibre nadal presentacio sessio taller teatre visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
