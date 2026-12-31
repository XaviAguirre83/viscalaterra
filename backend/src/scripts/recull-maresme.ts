// Les fonts de l'agenda del Maresme, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - `agenda.php` (nou ajuntaments) i dotze webs de la Diputació de Barcelona:
//    `agenda-connectors-barcelona.ts`. Montgat hi té els cartells; el Masnou i Montgat, també el
//    programa sencer de Nadal en una sola fitxa.
//  - Mataró, Pineda, Premià de Dalt i Santa Susanna: iCal de Plone. Palafolls: Plone amb API.
//  - Teià: llista de JEvents (Joomla). Vilassar de Mar: Drupal, i només per http.
//  - Tiana: pàgines de text i un PDF. Calella: a més de la web, el PDF del mes.
//  - Notícies dels pobles que tenen poca agenda. Cabrera de Mar no té res més.
//  - Turisme Maresme (sense hora ni lloc), dades obertes de la Diputació (turisme i biblioteques),
//    Generalitat i Surt de Casa.
//
// El servidor de staging no arriba a res del que allotja la Diputació, i Pineda i Premià de Dalt el
// bloquegen: aquestes fonts les baixa l'ordinador de l'usuari (recull.sh).

import type { Acte } from './acte'
import { baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  esActe,
  netejaTitol,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import { baixaAgendaPhp, baixaDadesDiba, baixaWebDiba } from './agenda-connectors-barcelona'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesPlone,
  noticiesRss,
  perLlegir,
  suma,
  TRAMITS,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { MESOS } from './dates-catala'
import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores } from './hores'
import {
  llocMaresme,
  municipiMaresme,
  MUNICIPIS_MARESME,
  nomMaresme,
  pobleMaresme,
} from './pobles-maresme'
import { fetchAmbReintents } from './xarxa'

const CODI = 'maresme'
const FONT = `agenda-${CODI}`

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomMaresme(codi),
  base,
})

// El nom de cada un és també el de la seva font.
const AMB_AGENDA_PHP: Record<string, MunicipiPlone> = {
  alella: municipi('080039', 'https://alella.cat'),
  'arenys-mar': municipi('080060', 'https://arenysdemar.cat'),
  argentona: municipi('080095', 'https://argentona.cat'),
  caldes: municipi('080327', 'https://caldetes.cat'),
  canet: municipi('080403', 'https://www.canetdemar.cat'),
  'premia-mar': municipi('081727', 'https://premiademar.cat'),
  llavaneres: municipi('081976', 'https://ajllavaneres.cat'),
  'sant-pol': municipi('082359', 'https://www.santpol.cat'),
  'sant-vicenc': municipi('082649', 'https://www.svmontalt.cat'),
}

// Webs de la Diputació de Barcelona. `cami`: el de l'agenda, si no és /actualitat/agenda.
const AMB_DIBA: Record<string, MunicipiPlone & { cami?: string }> = {
  'arenys-munt': municipi('080076', 'https://www.arenysdemunt.cat'),
  cabrils: municipi('080305', 'https://www.cabrils.cat'),
  calella: municipi('080351', 'https://www.calella.cat'),
  dosrius: municipi('080752', 'https://www.dosrius.cat'),
  malgrat: { ...municipi('081108', 'https://www.ajmalgrat.cat'), cami: '/comunicacio/agenda' },
  masnou: municipi('081189', 'https://www.elmasnou.cat'),
  montgat: { ...municipi('081265', 'https://www.montgat.cat'), cami: '/actualitat/agenda-del-mes' },
  orrius: municipi('081537', 'https://www.orrius.cat'),
  'sant-iscle': municipi('081939', 'https://www.santiscle.cat'),
  'sant-cebria': municipi('082037', 'https://www.stcebria.cat'),
  'vilassar-dalt': municipi('082140', 'https://www.vilassardedalt.cat'),
  tordera: municipi('082845', 'https://www.tordera.cat'),
}

const AMB_PLONE: Record<string, MunicipiPlone> = {
  mataro: municipi('081213', 'https://www.mataro.cat/ca/actualitat/agenda'),
  pineda: municipi('081635', 'https://www.pinedademar.cat/el-municipi/agenda'),
  'premia-dalt': municipi('082303', 'https://www.premiadedalt.cat/events'),
  'santa-susanna': municipi('082613', 'https://www.stasusanna.cat/ca/actualitat/agenda'),
}

// El que no és cap acte: serveis, tràmits, inscripcions i cursos de tot l'any.
const SERVEIS =
  /\b(banca|bancaria) mobil\b|deixalleria|unitat mobil|recollida (de tiquets|porta a porta)|\btancat\b|^canvi d.?horari|^ple (municipal|ordinari|extraordinari|de l)|sorteig public|^reunio interna|^cursos? temporada|^(obertes les )?(pre)?inscripcio|^nits d.?estudi|activitat permanent|^renovacio dni|^cita previa|^consell (d.?)?infants|^grup impulsor|^bus consum|^recollida d|^inici de la programacio|^cap nen sense joguina|^campanya nadal|^biblioteca can salvador de la placa/
const ANULLAT = /\b(anul·?lad|cancel·?lad|suspes|ajornad)/

// Una oferta de tot l'any (un museu obert, un club nàutic, un curs) no és un acte; una
// exposició llarga, sí. A les biblioteques, un rang llarg és un club o un curs.
const DIES_PERMANENT = 120
const DIES_BIBLIOTECA = 60
const EXPOSICIO = /\bexposicio|\bpessebre/

function esPermanent(a: Acte): boolean {
  const dies = (Date.parse(a.dataFi) - Date.parse(a.dataInici)) / 86_400_000
  const limit = a.font === `${FONT}-biblioteques` ? DIES_BIBLIOTECA : DIES_PERMANENT
  return dies > limit && !(EXPOSICIO.test(normalitza(a.titol)) && dies < 400)
}

// Els que ja han passat tampoc: no cal baixar-ne la fitxa.
const noEsActe = (a: Acte): boolean => {
  const titol = normalitza(a.titol)
  return (
    a.dataFi < new Date().toISOString().slice(0, 10) ||
    !esActe(a) ||
    SERVEIS.test(titol) ||
    /servei d.?ocupacio/.test(normalitza(a.lloc ?? '')) ||
    ANULLAT.test(titol) ||
    esPermanent(a)
  )
}

// «Festa de Sant Antoni Abat a Vilassar de Dalt» → «Festa de Sant Antoni Abat».
function netejaTitular(titol: string, municipiCodi: string | null): string {
  const net = netejaTitol(titol.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+/gu, ' '))
    // «MONÒLEG | Charlie Pee».
    .replace(
      /^(\p{Lu})(\p{Lu}+) \| /u,
      (_, inicial: string, resta: string) => `${inicial}${resta.toLowerCase()}: `
    )
  const [, abans, poble] = /^(.+?),? (?:a|al) ((?:(?! a ).)+)$/i.exec(net) ?? []
  const curt = abans && municipiCodi && municipiMaresme(poble ?? '') === municipiCodi ? abans : net
  return curt === curt.toUpperCase() ? curt.charAt(0) + curt.slice(1).toLowerCase() : curt
}

// Un acte d'un sol dia amb hora i lloc va directe, i una exposició amb lloc també; la resta, per llegir.
const esDirecte = (a: Acte) =>
  !!a.lloc &&
  (a.dataInici === a.dataFi ? !!a.horaInici : EXPOSICIO.test(normalitza(a.titol))) &&
  !/ \+ |^(fira|mercat) de nadal|\bnadal a\b|\bactivitats de\b/i.test(a.titol)
const directesOFitxes = (actes: Acte[]): Acte[] =>
  actes
    .filter((a) => !noEsActe(a))
    .map((a) =>
      esDirecte(a)
        ? { ...a, titol: netejaTitular(a.titol, a.municipiCodi), cartell: null, text: null }
        : perLlegir(a)
    )

// --------------------------------------------------------------------------
// Turisme Maresme: les dades surten a la llista, en un JSON-LD que no és JSON vàlid.

const TURISME = 'https://www.turismemaresme.cat'

// Una mateixa fitxa hi surt un cop per data: se'n llegeix una de sola, que les porta totes al text.
async function baixaTurisme(): Promise<Acte[]> {
  const fitxes = new Map<string, Acte>()
  for (let pagina = 1; pagina <= 30; pagina++) {
    const html = await baixaText(`${TURISME}/ca/descobreix/agenda?page=${pagina}`, NAVEGADOR)
    for (const tros of html.split('"@type": "ListItem"').slice(1)) {
      const camp = (nom: string) => new RegExp(`"${nom}":\\s*"([^"]*)"`).exec(tros)?.[1] ?? ''
      const cami = camp('url')
      const id = /\/agenda\/(\d+)\//.exec(cami)?.[1]
      const dataInici = camp('startDate').slice(0, 10)
      if (!id || !dataInici) continue
      const dataFi = camp('endDate').slice(0, 10) || dataInici
      const acte = perLlegir({
        titol: netejaTitol(camp('name')),
        dataInici,
        dataFi,
        font: `${FONT}-turisme`,
        fontId: `tm-${id}`,
        fontNom: 'Turisme Maresme',
        fontUrl: `${TURISME}${cami}`,
      })
      // Abans d'ajuntar les dates: una visita cada mes, tot l'any, no és una oferta permanent.
      if (noEsActe(acte)) continue
      const f = fitxes.get(id)
      if (!f) fitxes.set(id, acte)
      else if (dataInici < f.dataInici) f.dataInici = dataInici
      if (f && dataFi > f.dataFi) f.dataFi = dataFi
    }
    if (!html.includes(`agenda?page=${pagina + 1}"`)) break
  }
  if (!fitxes.size) throw new Error('cap acte a la llista (ha canviat la pàgina?)')
  return [...fitxes.values()]
}

// --------------------------------------------------------------------------
// Palafolls (Plone amb API)

const PALAFOLLS = 'https://www.palafolls.cat'
const utc = (data: string) => data.replace('+00:00', '')

async function baixaPalafolls(): Promise<Acte[]> {
  const text = await baixaText(
    `${PALAFOLLS}/++api++/@search?portal_type=Event&metadata_fields=start&metadata_fields=end&metadata_fields=location&sort_on=start&sort_order=descending&b_size=60`,
    { headers: { ...NAVEGADOR.headers, Accept: 'application/json' } }
  )
  const { items } = JSON.parse(text) as {
    items: {
      '@id': string
      title: string
      description: string
      start: string
      end: string
      location: string | null
    }[]
  }
  return items.flatMap((e) => {
    const dataInici = diaDesDeUtc(utc(e.start))
    const dataFi = diaDesDeUtc(utc(e.end)) ?? dataInici
    if (!dataInici || !dataFi) return []
    const cami = e['@id'].replace(/^https?:\/\/[^/]+/, '').replace('/++api++', '')
    return {
      titol: netejaTitular(e.title, '081555'),
      dataInici,
      dataFi,
      ...netejaHores(horaDesDeUtc(utc(e.start)), horaDesDeUtc(utc(e.end)), dataInici === dataFi),
      lloc: netejaTitol(e.location ?? '') || null,
      municipiCodi: '081555',
      font: `${FONT}-palafolls`,
      fontId: `pal-${slug(cami.split('/').pop() ?? '')}`,
      fontNom: nomAjuntament('Palafolls'),
      fontUrl: `${PALAFOLLS}${cami}`,
      text: textPla(e.description),
    }
  })
}

// --------------------------------------------------------------------------
// Teià (JEvents): la llista de tots els actes, i l'hora a cada fitxa.

const TEIA = 'https://teia.cat'

async function baixaTeia(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (let inici = 0; inici < 300; inici += 10) {
    const html = await baixaText(
      `${TEIA}/el-poble/agenda${inici ? `/list.events/-?start=${inici}` : ''}`,
      NAVEGADOR
    )
    const files = html.split(/<tr\s*>/).filter((f) => f.includes('eventlist_col'))
    for (const fila of files) {
      const camp = (nom: string) =>
        textPla(new RegExp(`data-label="${nom}"\\s*>([\\s\\S]*?)</td>`).exec(fila)?.[1] ?? '')
      const [, dia = '', mes = '', any] = /(\d{1,2})\. (\p{L}+) (\d{4})/u.exec(camp('Data')) ?? []
      const numMes = MESOS.split(' ').indexOf(normalitza(mes)) + 1
      const [cami = '', id] =
        /\/el-poble\/agenda\/detallevent\/detalldelevent\/(\d+)\/[^"]*/.exec(fila) ?? []
      if (!any || !numMes || !id) continue
      const dataInici = `${any}-${String(numMes).padStart(2, '0')}-${dia.padStart(2, '0')}`
      // Les exposicions hi surten amb el dia de la inauguració: quan s'acaben ho diu,
      // si de cas, el text de la fitxa.
      if (dataInici < avui) continue
      const fitxa = await baixaFitxa(`${TEIA}${cami}`)
      const cap = textPla(/jev_evdt_header[\s\S]*?<hr/.exec(fitxa ?? '')?.[0] ?? '')
      const [, h1, h2] =
        /(?:A les|De(?: les)?) (\d\d:\d\d)h?(?: (?:a|fins)(?: les)? (\d\d:\d\d))?/i.exec(cap) ?? []
      resultats.push({
        titol: netejaTitular(camp('Acte'), '082819'),
        dataInici,
        dataFi: dataInici,
        ...netejaHores(horaDe(h1), horaDe(h2), true),
        lloc: camp('Lloc') || null,
        municipiCodi: '082819',
        font: `${FONT}-teia`,
        fontId: `jev-${id}`,
        fontNom: nomAjuntament('Teià'),
        fontUrl: `${TEIA}${cami}`,
      })
    }
    if (!html.includes(`start=${inici + 10}`) || !files.length) break
  }
  if (!resultats.length) console.warn('  · Teià: la llista no porta cap acte')
  return resultats
}

// --------------------------------------------------------------------------
// Vilassar de Mar (Drupal). Per https no respon.

const VILASSAR = 'http://www.vilassardemar.cat'

async function baixaVilassarDeMar(): Promise<Acte[]> {
  const camins = new Set<string>()
  for (let pagina = 0; pagina < 10; pagina++) {
    const html = await baixaText(
      `${VILASSAR}/actualitat/agenda-activitats?page=${pagina}`,
      NAVEGADOR
    )
    const abans = camins.size
    for (const [, cami = ''] of html.matchAll(/href="(\/actualitat\/agenda-activitats\/[^"?#]+)"/g))
      camins.add(cami)
    if (camins.size === abans) break
  }
  const resultats: Acte[] = []
  for (const cami of camins) {
    const html = await baixaFitxa(`${VILASSAR}${cami}`)
    if (!html) continue
    const camp = (nom: string) =>
      new RegExp(`field--name-${nom} [\\s\\S]*?class="field__item">([\\s\\S]*?)</div>`).exec(
        html
      )?.[1] ?? ''
    const [inici, fi = inici] = [...camp('field-date-smart').matchAll(/datetime="([^"]+)"/g)].map(
      (m) => m[1] ?? ''
    )
    const titol = textPla(/<h1[^>]*page-title"><span[^>]*>([\s\S]*?)<\/span>/.exec(html)?.[1] ?? '')
    if (!inici || !fi || !titol) continue
    const [dataInici, dataFi] = [inici.slice(0, 10), fi.slice(0, 10)]
    const hora = (iso: string) => horaDe(iso.slice(11, 16) || undefined)
    const lloc = /fa-map-marker[\s\S]*?class="field__item">([\s\S]*?)<\/div>/.exec(html)?.[1]
    resultats.push({
      titol: netejaTitular(titol, '082191'),
      dataInici,
      dataFi,
      ...(dataInici === dataFi
        ? netejaHores(hora(inici), hora(fi), true)
        : { horaInici: null, horaFi: null }),
      lloc: textPla(lloc ?? '') || null,
      municipiCodi: '082191',
      font: `${FONT}-vilassar-mar`,
      fontId: `vil-${slug(cami.split('/').pop() ?? '')}`,
      fontNom: nomAjuntament('Vilassar de Mar'),
      fontUrl: `${VILASSAR}${cami}`,
    })
  }
  if (!resultats.length) throw new Error('cap acte a les fitxes (ha canviat la pàgina?)')
  return resultats
}

// --------------------------------------------------------------------------
// Pàgines que porten l'agenda en text o en un PDF. La fitxa dura des que es va publicar.

const DIES_PAGINA = 60

const TIANA = 'https://tiana.cat'
const PAGINES_TIANA = ['agenda-cultural', 'agenda-esportiva', 'agenda-llar-persones-grans']

async function baixaTiana(): Promise<Acte[]> {
  const pagines = JSON.parse(
    await baixaText(
      `${TIANA}/wp-json/wp/v2/pages?slug=${PAGINES_TIANA.join(',')}&_fields=slug,link,modified,title,content`,
      NAVEGADOR
    )
  ) as {
    slug: string
    link: string
    modified: string
    title: { rendered: string }
    content: { rendered: string }
  }[]
  if (!pagines.length) throw new Error('les pàgines d’agenda ja no hi són')
  return pagines.map((p) =>
    perLlegir({
      titol: textPla(p.title.rendered),
      dataInici: p.modified.slice(0, 10),
      dataFi: suma(p.modified.slice(0, 10), DIES_PAGINA),
      font: `${FONT}-tiana`,
      fontId: `tiana-${p.slug}`,
      fontNom: nomAjuntament('Tiana'),
      fontUrl: p.link,
      cartell: /href="([^"]+\/uploads\/20[^"]+\.pdf)"/.exec(p.content.rendered)?.[1],
      text: textNet(p.content.rendered),
    })
  )
}

const CALELLA = AMB_DIBA.calella!

// El primer PDF de la pàgina és el de l'últim mes.
async function baixaPdfCalella(): Promise<Acte[]> {
  const pagina = `${CALELLA.base}/actualitat/agenda`
  const html = await baixaText(pagina, NAVEGADOR)
  const cami = /href="([^"]*\/agenda[^"/]*\.pdf)"/i.exec(html)?.[1]
  if (!cami) throw new Error('la pàgina ja no porta el PDF del mes')
  const pdf = new URL(cami, CALELLA.base).href
  const res = await fetchAmbReintents(pdf, 3, { ...NAVEGADOR, method: 'HEAD' })
  const penjat = res.headers.get('last-modified')
  if (!res.ok || !penjat) throw new Error(`Error ${res.status} baixant ${pdf}`)
  const dia = new Date(penjat).toISOString().slice(0, 10)
  return [
    perLlegir({
      titol: 'Agenda del mes a Calella',
      dataInici: dia,
      dataFi: suma(dia, DIES_PAGINA),
      font: `${FONT}-calella-pdf`,
      fontId: `calella-${slug(cami.split('/').pop()!)}`,
      fontNom: nomAjuntament('Calella'),
      fontUrl: pagina,
      cartell: pdf,
      text: null,
    }),
  ]
}

// --------------------------------------------------------------------------
// Notícies: només dels pobles que tenen poca agenda. Els altres ja hi posen tots els actes.

const web = ({ codi, nom }: MunicipiPlone, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom: nomAjuntament(nom),
  baixa,
})

const NOTICIES_DIBA = [
  municipi('080291', 'https://www.cabrerademar.cat'),
  ...['cabrils', 'calella', 'dosrius', 'malgrat', 'montgat', 'orrius'].map((n) => AMB_DIBA[n]!),
  ...['sant-iscle', 'sant-cebria', 'tordera'].map((n) => AMB_DIBA[n]!),
]

async function noticiesPalafolls(): Promise<Entrada[]> {
  const text = await baixaText(
    `${PALAFOLLS}/++api++/@search?portal_type=News%20Item&metadata_fields=effective&sort_on=effective&sort_order=descending&b_size=50`,
    { headers: { ...NAVEGADOR.headers, Accept: 'application/json' } }
  )
  const { items } = JSON.parse(text) as {
    items: { '@id': string; title: string; description: string; effective: string }[]
  }
  return items.map((n) => {
    const url = n['@id'].replace('/++api++', '')
    return {
      id: url.split('/').at(-1)!,
      titol: netejaTitol(n.title),
      url,
      data: n.effective.slice(0, 10),
      text: textPla(n.description),
    }
  })
}

const SUSANNA = 'https://www.stasusanna.cat/ca/actualitat/noticies'

async function noticiesSantaSusanna(): Promise<Entrada[]> {
  const html = await baixaText(SUSANNA, NAVEGADOR)
  const noticies = html
    .split('<article class="newsItem')
    .slice(1)
    .flatMap((article) => {
      const data = /datetime="(\d{4}-\d\d-\d\d)"/.exec(article)?.[1]
      const [, url = '', titol = ''] =
        /newsItem__link[^>]*href="([^"]+)">([\s\S]*?)<\/a>/.exec(article) ?? []
      return data && url ? { id: url.split('/').at(-1)!, titol: textPla(titol), url, data } : []
    })
  if (!noticies.length) throw new Error('la llista de notícies ha canviat')
  return noticies
}

// Notes del ple i dels partits, i cròniques d'actes que ja s'han fet.
const NO_NOTICIA =
  /^(grup municipal|els acords de la setmana|entrevista|ordre del dia|mocion?s?)\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    (n) => esActe(n) && !TRAMITS.test(n.titol) && !NO_NOTICIA.test(n.titol)
  )

// --------------------------------------------------------------------------

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_MARESME }))

export const MARESME: Comarca = {
  codi: CODI,
  fonts: [
    ...Object.entries(AMB_AGENDA_PHP).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async (avui) => directesOFitxes(await baixaAgendaPhp(m, `${FONT}-${nom}`, avui)),
    ]),
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => directesOFitxes(await baixaWebDiba(m, `${FONT}-${nom}`, m.cami)),
    ]),
    ...Object.entries(AMB_PLONE).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const ical = `${m.base}/@@event_listing_ical?mode=future`
        const actes = await baixaPlone({ ...m, ical }, `${FONT}-${nom}`)
        // «Carrer del Progrés, 22. Biblioteca M. Serra i Moret».
        return directesOFitxes(
          actes.map((a) => ({
            ...a,
            lloc:
              a.lloc?.replace(/^(?:carrer|c\.|pg\.|passeig) [^.]*\d+\. (?=\p{Lu})/iu, '') ?? null,
          }))
        )
      },
    ]),
    ['palafolls', async () => directesOFitxes(await baixaPalafolls())],
    ['teia', async (avui) => directesOFitxes(await baixaTeia(avui))],
    ['vilassar-mar', async () => directesOFitxes(await baixaVilassarDeMar())],
    ['tiana', baixaTiana],
    ['calella-pdf', baixaPdfCalella],
    [
      'noticies',
      (avui) =>
        noticies(
          [
            web(municipi('081555', PALAFOLLS), noticiesPalafolls),
            web(municipi('082613', SUSANNA), noticiesSantaSusanna),
            web(municipi('082824', TIANA), (des) => entradesWordPress(TIANA, 'posts', des)),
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
    [
      'noticies-premia-dalt',
      (avui) =>
        noticies(
          [web(municipi('082303', ''), () => noticiesPlone('https://www.premiadedalt.cat'))],
          `${FONT}-noticies-premia-dalt`,
          avui
        ),
    ],
    ['turisme', baixaTurisme],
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
            municipiDe: municipiMaresme,
          })
        ),
    ],
    [
      'surtdecasa',
      (avui) =>
        baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiMaresme,
          edicio: 'barcelona',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-diba`, `${FONT}-noticies-premia-dalt`],
  pobleDe: pobleMaresme,
  municipiDe: municipiMaresme,
  llocDe: llocMaresme,
  enCatala: normalitza,
  // Cada dia n'hi ha uns quants.
  generics:
    'anys biblioteca cicle cinema club concert conte dansa dany espectacle espai familia festa festival grup guiada historia hora jove lectura llibre mataro museu musica pessebre presentacio reial sessio sortida taller teatre trobada visita xerrada'.split(
      ' '
    ),
  privats:
    /bouquet d.?alella|art laieta|wim hof|la tribu de gel|\bearly bird\b|negoci empresa mataro|bossa de comerc|passaport de compres|tast de vins a castells/i,
}
