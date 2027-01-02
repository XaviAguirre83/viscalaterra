// Les fonts de l'agenda del Vallès Occidental, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Onze webs de la Diputació de Barcelona (`baixaWebDiba`). Les de Gallifa, Sant Llorenç Savall i Sentmenat
//    tenen l'agenda buida, i la de Palau-solità no respon gairebé mai.
//  - Ripollet, Rubí, Sant Quirze i Viladecavalls: iCal de Plone. A Rubí, l'edifici només és a la fitxa.
//  - Matadepera: Plone amb API. Cap acte no hi porta el lloc, i molts títols no diuen què és: tot per llegir.
//  - Sabadell (Joomla): un mes per petició, de deu en deu, amb quatre destacats repetits a cada pàgina.
//  - Sant Cugat: un RSS amb camps propis. Valldoreix té el seu Modern Events Calendar.
//  - Castellar: gestor propi; els actes d'un dia i els de més d'un són dues llistes.
//  - Barberà i Cerdanyola (Drupal): l'hora i el lloc són al text de la fitxa. La web de Cerdanyola no envia el
//    certificat intermedi: el posem nosaltres, i la connexió es verifica com totes.
//  - Terrassa: la web municipal bloqueja els programes. Es refà amb els teatres, Visita Terrassa, el Museu
//    Tèxtil, el mNACTEC i la Nova Jazz Cava. El Cinema Catalunya no hi va: és una cartellera sense hores.
//  - Badia: l'agenda és buida; les notícies surten a la portada.
//  - Cineclub Sabadell, Visit Vallès (turisme de la comarca), Parcs Naturals, dades obertes de la Diputació
//    (turisme i biblioteques), Generalitat, Cicle Gaudí, femturisme i Surt de Casa.
//
// El servidor de staging no arriba a res del que allotja la Diputació ni a Sabadell, i Sant Quirze, Viladecavalls
// i femturisme el bloquegen: aquestes fonts, i Surt de Casa, les baixa l'ordinador de l'usuari (recull.sh).

import type { ClientRequest } from 'node:http'
import { get } from 'node:https'
import { getCACertificates, rootCertificates, setDefaultCACertificates } from 'node:tls'

import type { Acte } from './acte'
import { baixaCicleGaudi, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  espera,
  esActe,
  limitaRepetits,
  netejaTitol,
  normalitza,
  senseMajuscules,
  slug,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import {
  baixaCalendariMec,
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  llocsDeLaFitxa,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
  unAnyDespres,
} from './agenda-connectors'
import { baixaDadesDiba, baixaParcs, baixaWebDiba } from './agenda-connectors-barcelona'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  noticiesPlone,
  noticiesRss,
  perLlegir,
  TRAMITS,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { LETS_ENCRYPT, SECTIGO_OV } from './certificats'
import { datesProperes, horariDinsText, horariEnCatala, MESOS } from './dates-catala'
import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores, type Hores } from './hores'
import {
  llocVallesOccidental,
  municipiDelTextVallesOccidental,
  municipiVallesOccidental,
  MUNICIPIS_VALLES_OCCIDENTAL,
  nomVallesOccidental,
  pobleVallesOccidental,
} from './pobles-valles-occidental'
import { fetchAmbReintents } from './xarxa'

const CODI = 'valles-occidental'
const FONT = `agenda-${CODI}`
const BADIA = '089045'
const BARBERA = '082520'
const CASTELLAR = '080517'
const CERDANYOLA = '082665'
const MATADEPERA = '081206'
const SABADELL = '081878'
const SANT_CUGAT = '082055'
const TERRASSA = '082798'

// La web de Palau-solità es baixa amb `fetch`, que només mira els certificats del procés.
setDefaultCACertificates([...getCACertificates('default'), SECTIGO_OV])

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomVallesOccidental(codi),
  base,
})

// El nom de cada una és també el de la seva font.
const AMB_DIBA: Record<string, MunicipiPlone> = {
  castellbisbal: municipi('080543', 'https://www.castellbisbal.cat'),
  gallifa: municipi('080879', 'https://www.gallifa.cat'),
  montcada: municipi('081252', 'https://www.montcada.cat'),
  'palau-solita': municipi('081568', 'https://www.palauplegamans.cat'),
  polinya: municipi('081672', 'https://www.polinya.cat'),
  rellinars: municipi('081799', 'https://www.rellinars.cat'),
  'santa-perpetua': municipi('082606', 'https://www.staperpetua.cat'),
  savall: municipi('082233', 'https://www.savall.cat'),
  sentmenat: municipi('082671', 'https://www.sentmenat.cat'),
  ullastrell: municipi('082900', 'https://www.ullastrell.cat'),
  vacarisses: municipi('082917', 'https://www.vacarisses.cat'),
}

const AMB_PLONE: Record<string, MunicipiPlone> = {
  ripollet: municipi('081803', 'https://www.ripollet.cat'),
  rubi: {
    ...municipi('081846', 'https://www.rubi.cat'),
    ical: 'https://www.rubi.cat/ca/actualitat/agenda/@@event_listing_ical?mode=future',
  },
  'sant-quirze': municipi('082384', 'https://www.santquirzevalles.cat'),
  viladecavalls: municipi('083008', 'https://www.viladecavalls.cat'),
}

// El que no és cap acte: serveis, i classes i grups de cada setmana.
const SERVEIS =
  /\bbiblio ?bus\b|oficina mobil|unitat mobil|caixer mobil|\bbanca\b|bancari|\bitv\b|\bdni\b|deixalleria|\bretirada de\b|^classes? de\b|^curs (de|d)\b|^ple\b|sessio plenaria|^(sessio|convocatoria) (de|del) ple|audiencia publica|\b(tancat|tancada|tancats)\b|^canvi (d.?)?hor|^(obertes les )?(pre)?inscripcio|periode d.?inscripcio|^data limit|^recollida |restriccio de transit|calendari oficial|^sala de lectura|^grup (de documentacio|de crianca|(se |de )?suport emocional)/

const { directesOFitxes } = filtreDeFitxes({
  serveis: SERVEIS,
  municipiDe: municipiVallesOccidental,
})

const HORA = /\b\d{1,2}(?:[.:]\d\d)? ?h\b/g

// «A les 10.30 h i a les 17.30 h» són dues sessions; «d'11 a 13.30 h i de 16.30 a 20 h», un horari partit.
function sessionsDe(text: string): Hores[] {
  const net = text.replace(/´/g, "'").replace(/^\s*\d+ \p{L}+: */u, '')
  const trossos = net.split(/(?<=h) i (?=a les |de |d')/)
  const sessions = trossos.flatMap((tros) => horariEnCatala(tros) ?? [])
  const partit = trossos.length > 1 && !/^\s*(\d+ \p{L}+:|a les )/u.test(text)
  const totes = !partit && sessions.length === trossos.length ? sessions : [horariDinsText(net)]
  return totes.map((h) => ({ horaInici: h?.horaInici ?? null, horaFi: h?.horaFi ?? null }))
}

// --------------------------------------------------------------------------
// Rubí: «ATENEU MUNICIPAL, C. Xile, 3».

const senseAdreca = (lloc: string) =>
  lloc
    .replace(
      /, (?:c\/|(?:c|pl|av|pg|ptge|ctra|rbla|carrer|plaça|avinguda|passeig|rambl(?:a|eta))\b).*/i,
      ''
    )
    .split(', ')
    .map((tros) => senseMajuscules(tros))
    .join(', ')

// El calendari només diu la sala («Auditori», «Segona planta»): l'edifici és a la fitxa.
async function baixaRubi(): Promise<Acte[]> {
  const actes = await baixaPlone(AMB_PLONE.rubi!, `${FONT}-rubi`)
  const amb = await llocsDeLaFitxa(actes.map((a) => ({ ...a, lloc: null })))
  return directesOFitxes(
    amb.map((a, i) => ({ ...a, lloc: (a.lloc && senseAdreca(a.lloc)) ?? actes[i]!.lloc }))
  )
}

// --------------------------------------------------------------------------
// Matadepera. Les hores amb «+00:00» van en UTC, i les que no en porten, en hora local.

const WEB_MATADEPERA = 'https://www.matadepera.cat'
const PER_PAGINA = 50

interface ActePloneApi {
  '@id': string
  title: string
  description: string
  start: string
  end: string | null
  blocks?: Record<string, { plaintext?: string }>
  blocks_layout?: { items: string[] }
}

const enUtc = (data: string) => /(?:\+00:00|Z)$/.test(data)
const diaPlone = (data: string) =>
  enUtc(data) ? diaDesDeUtc(data.replace('+00:00', '')) : data.slice(0, 10)
const horaPlone = (data: string) =>
  enUtc(data) ? horaDesDeUtc(data.replace('+00:00', '')) : horaDe(data)

// El lloc i l'hora només són al text: «a les 7 de la tarda, al Casal de Cultura». Si hi surt un sol recinte i l'hora
// és la del calendari, va directe; si no, es llegeix. Els cicles («Nova sessió del…») es llegeixen sempre, perquè el
// títol de la pel·lícula o del llibre és més avall.
const RECINTES_MATADEPERA: [RegExp, string][] = [
  [/(?<!pla[cç]a del )casal de cultura/, 'Casal de Cultura'],
  [/escola (?:municipal )?de musica/, "Sala Frederic Mompou de l'Escola de Música"],
  [/pavello/, "Pavelló Primer d'Octubre"],
  [/gent gran/, 'Casal de la Gent Gran'],
  [/esglesia/, 'Església de Sant Joan'],
]
const PLACES_MATADEPERA: [RegExp, string][] = [
  [/pla[cç]a del casal/, 'Plaça del Casal de Cultura'],
  [/pla[cç]a de cal baldiro/, 'Plaça de Cal Baldiró'],
  [/pla[cç]a de la germandat/, 'Plaça de la Germandat'],
  [/pla[cç]a de l.{0,2}ajuntament/, "Plaça de l'Ajuntament"],
]
const ES_LLEGEIX =
  /nova (?:sessio|pel)|nou espectacle|exposicio|inauguracio|club de|gaudi|portes obertes/

// El recinte hi surt, però l'acte no es fa a dins.
const NO_HI_ES =
  /davant|al costat|carrers|sortida|sortira|surt |comitiva|recorregut|traslladad|portaran|petards|passeig|pistes?\b/

function llocMatadepera(text: string): string | null {
  const net = normalitza(text)
  if (NO_HI_ES.test(net)) return null
  const llocs = [...RECINTES_MATADEPERA, ...PLACES_MATADEPERA].filter(([re]) => re.test(net))
  return llocs.length === 1 ? llocs[0]![1] : null
}

// «A 2/4 de 6 de la tarda», «a ¼ de 8 del vespre», «a les 7 de la tarda», «a les 12 del migdia».
function horesMatadepera(text: string): Set<string> {
  const hores = new Set<string>()
  const re =
    /(?:([123])\/4|([¼½¾])) d(?:e |')(\d{1,2})[^.,·]{0,12}?(mati|tarda|vespre|nit|migdia)|(?:les|la) (\d{1,2}) (?:del? |de la )(?:la )?(mati|tarda|vespre|nit|migdia)/g
  for (const [, quarts, signe, hora, moment, enPunt, moment2] of normalitzaHores(text).matchAll(
    re
  )) {
    const quart = Number(quarts ?? ('¼½¾'.indexOf(signe ?? ' ') + 1 || 0))
    const minuts = quart ? (Number(hora) - 1) * 60 + quart * 15 : Number(enPunt) * 60
    const quan = moment ?? moment2
    const tarda = quan !== 'mati' && !(quan === 'migdia' && minuts >= 11 * 60) && minuts < 12 * 60
    const total = minuts + (tarda ? 12 * 60 : 0)
    hores.add(
      `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
    )
  }
  return hores
}
// «¼» ha d'arribar sencer: normalitza() el podria desfer.
const normalitzaHores = (text: string) => text.toLowerCase().replace(/’/g, "'").replace(/í/g, 'i')

async function baixaMatadepera(avui: string): Promise<Acte[]> {
  const actes: Acte[] = []
  for (let inici = 0; inici < 500; inici += PER_PAGINA) {
    const { items } = JSON.parse(
      await baixaText(
        `${WEB_MATADEPERA}/++api++/@search?portal_type=Event&fullobjects=1&sort_on=start&sort_order=descending&b_size=${PER_PAGINA}&b_start=${inici}`,
        { headers: { ...NAVEGADOR.headers, Accept: 'application/json' } }
      )
    ) as { items: ActePloneApi[] }
    for (const e of items) {
      const cami = e['@id'].replace(/^https?:\/\/[^/]+/, '').replace('/++api++', '')
      const dataInici = diaPlone(e.start)
      if (!dataInici) continue
      const cos = (e.blocks_layout?.items ?? []).map((id) => e.blocks?.[id]?.plaintext ?? '')
      const horaInici = horaPlone(e.start)
      const text = netejaTitol([horaInici, e.title, e.description, ...cos].join(' · '))
      const segur =
        horaInici &&
        horesMatadepera(text).has(horaInici) &&
        !ES_LLEGEIX.test(normalitza(`${e.title} ${e.description}`))
      actes.push({
        titol: netejaTitol(e.title),
        dataInici,
        dataFi: (e.end && diaPlone(e.end)) || dataInici,
        horaInici,
        horaFi: null,
        lloc: segur ? llocMatadepera(text) : null,
        municipiCodi: MATADEPERA,
        font: `${FONT}-matadepera`,
        fontId: `mat-${slug(cami.split('/').pop() ?? '')}`,
        fontNom: nomAjuntament('Matadepera'),
        fontUrl: `${WEB_MATADEPERA}${cami}`,
        text,
      })
    }
    // Un acte llarg que va començar fa mesos no es perd gaire: la llista va per dia d'inici.
    if (items.length < PER_PAGINA || (actes.at(-1)?.dataInici ?? '') < avui) break
  }
  if (!actes.length) throw new Error('cap acte (ha canviat la web?)')
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Sabadell

const WEB_SABADELL = 'https://web.sabadell.cat'
const MESOS_SABADELL = 8
const MAX_PAGINES = 30

// «TOC TOC. TEATRE» → «Toc Toc (teatre)».
const GENERE =
  /^(.+?)\.? *\. *((?:SESSIÓ RELAXADA|TEATRE|CONCERT(?: VERMUT)?|DANSA|CIRC|[OÒ]PERA|SARSUELA|PERFORMANCE|MÚSICA DE CAMBRA|PRESENTACIÓ (?:DE )?LLIBRES?|ESPECTACLE FAMILIAR|TALLER DE NADAL|CICLE DE MÚSICA DE BELLES ARTS)(?: - .*)?)$/
function titolSabadell(cru: string): string {
  const [, titol = cru, genere] = GENERE.exec(cru) ?? []
  return senseMajuscules(titol) + (genere ? ` (${genere.toLowerCase()})` : '')
}

async function baixaSabadell(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  const any = Number(avui.slice(0, 4))
  const primer = Number(avui.slice(5, 7)) - 1
  for (let i = 0; i < MESOS_SABADELL; i++) {
    const mes = new Date(Date.UTC(any, primer + i, 1)).toISOString()
    for (let pagina = 0; pagina < MAX_PAGINES; pagina++) {
      const html = await baixaText(
        `${WEB_SABADELL}/agenda-activitats/resultats-cerca-agenda?year=${mes.slice(0, 4)}&month=${mes.slice(5, 7)}&moduleId=2119&view=blogcalendar&start=${pagina * 10}`,
        NAVEGADOR
      )
      const trossos = html.split('<h3 class="el-title').slice(1)
      for (const tros of trossos) {
        const [, cami = '', id = ''] = /href="(\/blog-agenda\/\d+-agenda-(\d+))"/.exec(tros) ?? []
        const titol = netejaTitol(/^[^>]*>([^<]*)/.exec(tros)?.[1] ?? '')
        const quan = textPla(
          /class="agn_data"([\s\S]*?)(?=<div class="agn_lloc|<div class="newstxt|<\/div>\s*<\/div>)/
            .exec(tros)?.[1]
            ?.replace(/^[^>]*>/, '') ?? ''
        )
        const dies = [...quan.matchAll(/(\d{1,2}) (?:de |d['’])(\p{L}+) de (\d{4})/gu)].map(
          ([, dia = '', nom = '', a]) => {
            const m = MESOS.split(' ').indexOf(normalitza(nom)) + 1
            return m ? `${a}-${String(m).padStart(2, '0')}-${dia.padStart(2, '0')}` : ''
          }
        )
        const [dataInici, dataFi = dataInici] = dies
        if (!id || !dataInici || !dataFi) continue
        const lloc = textPla(/class="agn_lloc"[^>]*>([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? '')
          .replace(/\.$/, '')
          .replace(/^\p{Ll}/u, (lletra) => lletra.toUpperCase())
        const hores = quan.replace(/^.* de \d{4}\s*/, '')
        const resum = textNet(/class="newstxt agn_resum">([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? '')
        sessionsDe(hores).forEach((sessio, n) =>
          actes.set(`${id}-${n}`, {
            titol: titolSabadell(titol),
            dataInici,
            dataFi,
            ...sessio,
            lloc: lloc || null,
            municipiCodi: SABADELL,
            font: `${FONT}-sabadell`,
            fontId: `sbd-${id}${n ? `-${n + 1}` : ''}`,
            fontNom: nomAjuntament('Sabadell'),
            fontUrl: `${WEB_SABADELL}${cami}${n ? `#${n + 1}` : ''}`,
            text: [quan, lloc, resum].join(' · '),
          })
        )
      }
      // A cada pàgina hi ha fins a quatre destacats, a més dels deu que toquen.
      if (!html.includes(`start=${(pagina + 1) * 10}`)) break
    }
  }
  if (!actes.size) throw new Error('cap acte (ha canviat la pàgina?)')
  // Un cicle i cada un dels seus concerts tenen fitxa pròpia, i la del cicle no diu el lloc.
  const llista = [...actes.values()]
  const hora = (a: Acte) => `${a.dataInici} ${a.horaInici}`
  const ambLloc = new Set(llista.filter((a) => a.lloc).map(hora))
  const bons = llista.filter((a) => a.lloc || !a.horaInici || !ambLloc.has(hora(a)))
  return directesOFitxes(limitaRepetits(bons, avui))
}

// --------------------------------------------------------------------------
// Cineclub Sabadell: la programació del trimestre, amb el dia i sense l'hora.

async function baixaCineclub(avui: string): Promise<Acte[]> {
  const html = await baixaText(
    'https://www.cineclubsabadell.org/programacio-trimestral/',
    NAVEGADOR
  )
  const actes = html
    .split('data-elementor-type="loop-item"')
    .slice(1)
    .flatMap((tros): Acte[] => {
      const [, url = '', titol = ''] = /<h4[^>]*><a href="([^"]+)">([\s\S]*?)<\/a>/.exec(tros) ?? []
      const dia = textPla(/<h6[^>]*>([\s\S]*?)<\/h6>/.exec(tros)?.[1] ?? '')
      const data = datesProperes(dia, avui)[0]?.dataInici
      if (!url || !data) return []
      return [
        perLlegir({
          titol: `Cinema: ${textPla(titol)} (Cineclub Sabadell)`,
          dataInici: data,
          dataFi: data,
          font: `${FONT}-cineclub`,
          fontId: `cineclub-${data}-${slug(textPla(titol))}`,
          fontNom: 'Cineclub Sabadell',
          fontUrl: url,
          text: textPla(/<p class="the7-heading-title[^>]*>([\s\S]*?)<\/p>/.exec(tros)?.[1] ?? ''),
        }),
      ]
    })
  if (!actes.length) throw new Error('cap pel·lícula (ha canviat la pàgina?)')
  return actes
}

// --------------------------------------------------------------------------
// Sant Cugat

async function baixaSantCugat(): Promise<Acte[]> {
  const rss = await baixaText('https://www.santcugat.cat/download/agenda.rss', NAVEGADOR)
  const items = rss.match(/<item>[\s\S]*?<\/item>/g) ?? []
  if (!items.length) throw new Error('cap acte (ha canviat el canal?)')
  return directesOFitxes(
    items.flatMap((item): Acte[] => {
      const camp = (nom: string) =>
        (new RegExp(`<${nom}\\b[^>]*>([\\s\\S]*?)</${nom}>`).exec(item)?.[1] ?? '')
          .trim()
          .replace(/^<!\[CDATA\[|\]\]>$/g, '')
      const dia = (nom: string) => /^\d\d\/\d\d\/\d{4}$/.test(camp(nom)) && camp(nom)
      const dataInici = dia('datainici') && camp('datainici').split('/').reverse().join('-')
      const dataFi = dia('datafi') && camp('datafi').split('/').reverse().join('-')
      if (!dataInici) return []
      const lloc = netejaTitol(camp('lloc'))
      return [
        {
          titol: netejaTitol(camp('title')),
          dataInici,
          dataFi: dataFi || dataInici,
          // En un acte de més d'un dia, l'hora és la d'obrir.
          horaInici: dataFi && dataFi !== dataInici ? null : horaDe(camp('hora')),
          horaFi: null,
          lloc: lloc || null,
          municipiCodi: SANT_CUGAT,
          font: `${FONT}-sant-cugat`,
          fontId: `sc-${camp('guid')}`,
          fontNom: nomAjuntament('Sant Cugat del Vallès'),
          fontUrl: camp('link'),
          text: [camp('hora'), lloc, textNet(camp('description'))].join(' · '),
        },
      ]
    })
  )
}

async function baixaValldoreix(avui: string): Promise<Acte[]> {
  const sessions = await baixaCalendariMec('https://www.valldoreix.cat', avui)
  return directesOFitxes(
    limitaRepetits(
      sessions.map((s) => ({
        titol: s.titol,
        dataInici: s.data,
        dataFi: s.data,
        horaInici: s.horaInici,
        horaFi: s.horaFi,
        lloc: s.lloc && llocVallesOccidental(s.lloc.replace(/^Pl\. /, 'Plaça '), 'Valldoreix'),
        municipiCodi: SANT_CUGAT,
        font: `${FONT}-valldoreix`,
        fontId: `vdx-${s.id}-${s.data}`,
        fontNom: 'EMD de Valldoreix',
        fontUrl: `${s.url}#${s.data}`,
      })),
      avui
    )
  )
}

// --------------------------------------------------------------------------
// Castellar del Vallès

const WEB_CASTELLAR = 'https://www.castellarvalles.cat'
// Els filtres de «Més agenda» (actes d'un dia) i «Més exposicions i actes» (de més d'un).
const LLISTES_CASTELLAR = [
  { unDia: 1, filtreDates: 'vigents' },
  { diversosDies: 1, filtreDates: 'enCurs' },
]

async function baixaCastellar(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (const filtre of LLISTES_CASTELLAR) {
    const fil = encodeURIComponent(Buffer.from(JSON.stringify(filtre)).toString('base64'))
    for (let pagina = 1; pagina <= MAX_PAGINES; pagina++) {
      const html = await baixaText(
        `${WEB_CASTELLAR}/14352/actes/?fil=${fil}&p=${pagina}`,
        NAVEGADOR
      )
      for (const dia of html.split('<li class="sense_fletxa"><strong').slice(1)) {
        const quan = textPla(/^[^>]*>([\s\S]*?)<\/strong>/.exec(dia)?.[1] ?? '')
        const [dates] = datesProperes(quan, avui)
        if (!dates) continue
        for (const [, cap = '', id = '', titol = '', lloc = ''] of dia.matchAll(
          /<li>([^<]*)<br \/><a href="\/14352\/acte\/(\d+)\/">([\s\S]*?)<\/a><br \/>([^<]*)/g
        )) {
          const hora = /^(\d{1,2})\.(\d\d) - /.exec(cap)
          const { dataInici, dataFi } = dates
          actes.set(`${id}-${dataInici}`, {
            titol: textPla(titol),
            dataInici,
            dataFi,
            horaInici: hora ? horaDe(`${hora[1]!.padStart(2, '0')}:${hora[2]}`) : null,
            horaFi: null,
            // «Local de la Penya (c. del Molí)».
            lloc:
              textPla(lloc)
                .replace(/ \((?:c|pl|av|pg|ctra)[./][^)]*\)$/i, '')
                .replace(/^\p{Ll}/u, (lletra) => lletra.toUpperCase()) || null,
            municipiCodi: CASTELLAR,
            font: `${FONT}-castellar`,
            fontId: `cast-${id}-${dataInici}`,
            fontNom: nomAjuntament('Castellar del Vallès'),
            fontUrl: `${WEB_CASTELLAR}/14352/acte/${id}/`,
          })
        }
      }
      if (!html.includes(`&p=${pagina + 1}"`)) break
    }
  }
  if (!actes.size) throw new Error('cap acte (ha canviat la pàgina?)')
  return directesOFitxes(limitaRepetits([...actes.values()], avui))
}

// --------------------------------------------------------------------------
// Barberà i Cerdanyola: la llista diu el dia, i la fitxa, la resta. Si el text només diu una hora, és la de
// l'acte; si en diu més, s'ha de llegir.

// El que demana el robots.txt de totes dues webs: entre les dues, un quart d'hora. Les baixa el portàtil.
const ESPERA_ROBOTS = 10_000

const WEB_BARBERA = 'https://www.bdv.cat'

async function baixaBarbera(avui: string): Promise<Acte[]> {
  const fitxes = new Map<string, { titol: string; dies: string[] }>()
  for (let pagina = 0; pagina < MAX_PAGINES; pagina++) {
    const html = await baixaText(`${WEB_BARBERA}/agenda-dactivitats?page=${pagina}`, NAVEGADOR)
    await espera(ESPERA_ROBOTS)
    for (const fila of html.split('<li class="views-row').slice(1)) {
      const [, cami = '', titol = ''] = /href="(\/agenda\/[^"]+)">([\s\S]*?)<\/a>/.exec(fila) ?? []
      const [dia, mes] = [...fila.matchAll(/class="date-display-(?:single|start)">([^<]+)</g)].map(
        ([, text = '']) => text
      )
      const data = datesProperes(`${Number(dia)} de ${mes}`, avui)[0]?.dataInici
      if (!cami || !data) continue
      const fitxa = fitxes.get(cami) ?? { titol: textPla(titol), dies: [] }
      if (!fitxa.dies.includes(data)) fitxa.dies.push(data)
      fitxes.set(cami, fitxa)
    }
    if (!html.includes(`page=${pagina + 1}`)) break
  }
  if (!fitxes.size) throw new Error('cap acte (ha canviat la pàgina?)')
  const actes: Acte[] = []
  for (const [cami, { titol, dies }] of fitxes) {
    // Alguns tallers dels espais joves surten a la llista, però tenen la fitxa tancada (403).
    const html = await baixaText(`${WEB_BARBERA}${cami}`, NAVEGADOR).catch((err: Error) => {
      if (!err.message.startsWith('Error 403')) throw err
      return null
    })
    await espera(ESPERA_ROBOTS)
    if (html === null) continue
    // A la capçalera de la pàgina hi ha un altre `body`.
    const fitxa = html.slice(html.indexOf('id="node-agenda-'))
    const camp = (nom: string) =>
      new RegExp(
        `field-name-${nom} [\\s\\S]*?<div class="field-item even">([\\s\\S]*?)</div>`
      ).exec(fitxa)?.[1] ?? ''
    const cos = textNet(camp('body'))
    const lloc = textPla(camp('field-altres-llocs') || camp('field-lloc-node-reference'))
    const hora = cos.match(HORA)?.length === 1 ? horariDinsText(cos) : null
    for (const data of dies.sort())
      actes.push({
        titol,
        dataInici: data,
        dataFi: data,
        horaInici: hora?.horaInici ?? null,
        horaFi: hora?.horaFi ?? null,
        lloc: lloc || null,
        municipiCodi: BARBERA,
        font: `${FONT}-barbera`,
        fontId: `bdv-${slug(cami.replace('/agenda/', ''))}-${data}`,
        fontNom: nomAjuntament('Barberà del Vallès'),
        fontUrl: `${WEB_BARBERA}${cami}`,
        text: [lloc, cos].join(' · '),
      })
  }
  return directesOFitxes(limitaRepetits(actes, avui))
}

const WEB_CERDANYOLA = 'https://www.cerdanyola.cat'
const baixaDeCerdanyola = async (cami: string): Promise<string> => {
  const text = await new Promise<string>((resol, rebutja) => {
    const url = `${WEB_CERDANYOLA}${cami}`
    const ca = [...rootCertificates, ...LETS_ENCRYPT]
    get(url, { ...NAVEGADOR, ca, timeout: 30_000 }, (res) => {
      const trossos: Buffer[] = []
      res.on('data', (tros: Buffer) => trossos.push(tros))
      res.on('error', rebutja)
      res.on('end', () =>
        res.statusCode === 200
          ? resol(Buffer.concat(trossos).toString('utf8'))
          : rebutja(new Error(`Error ${res.statusCode} baixant ${url}`))
      )
    })
      .on('error', rebutja)
      .on('timeout', function (this: ClientRequest) {
        this.destroy(new Error(`${url} no respon`))
      })
  })
  await espera(ESPERA_ROBOTS)
  return text
}

async function baixaCerdanyola(avui: string): Promise<Acte[]> {
  const fitxes = new Map<string, Acte>()
  for (let pagina = 0; pagina < 8; pagina++) {
    const html = await baixaDeCerdanyola(`/agenda?page=${pagina}`)
    // Hi ha dues llistes: la dels actes d'un dia, amb l'hora, i la dels que en duren més.
    for (const fila of html.split(/<(?:li|div) class="views-row /).slice(1)) {
      const [, cami = '', titol = ''] =
        /href="(\/agenda\/(?!dia\?)[^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(fila) ?? []
      const [inici, fi = inici] = [...fila.matchAll(/content="(\d{4}-\d\d-\d\dT\d\d:\d\d)/g)].map(
        ([, data = '']) => data
      )
      if (!cami || !inici || !fi) continue
      const [dataInici, dataFi] = [inici.slice(0, 10), fi.slice(0, 10)]
      const id = slug(decodeURIComponent(cami.replace('/agenda/', '')))
      fitxes.set(dataInici === dataFi ? `${id}-${dataInici}` : id, {
        // «Del 27/11/2026 al 10/01/2027 Parc de Nadal +».
        titol: textPla(titol)
          .replace(/^Del [\d/]+ al [\d/]+ /, '')
          .replace(/ \+$/, ''),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(`${inici}:00`), horaDe(`${fi}:00`), dataInici === dataFi),
        lloc: null,
        municipiCodi: CERDANYOLA,
        font: `${FONT}-cerdanyola`,
        fontId: `cer-${id}-${dataInici}`,
        fontNom: nomAjuntament('Cerdanyola del Vallès'),
        fontUrl: `${WEB_CERDANYOLA}${cami}`,
      })
    }
    if (!html.includes(`page=${pagina + 1}`)) break
  }
  if (!fitxes.size) throw new Error('cap acte (ha canviat la pàgina?)')
  const actes: Acte[] = []
  const pagines = new Map<string, string>()
  // El que no és cap acte no cal baixar-ho.
  const vius = new Set(directesOFitxes([...fitxes.values()]).map((a) => a.fontId))
  for (const a of fitxes.values()) {
    if (!vius.has(a.fontId)) continue
    let html = pagines.get(a.fontUrl)
    if (html === undefined) {
      html = await baixaDeCerdanyola(a.fontUrl.slice(WEB_CERDANYOLA.length)).catch(() => '')
      pagines.set(a.fontUrl, html)
    }
    const cos =
      /field-name-body[\s\S]*?property="content:encoded">([\s\S]*?)(?=<\/section>)/.exec(
        html
      )?.[1] ?? ''
    const camp = (nom: string) =>
      textPla(
        new RegExp(`<strong>\\s*${nom}:?\\s*</strong>:?([\\s\\S]*?)(?:</div>|</p>|<br)`).exec(
          cos
        )?.[1] ?? ''
      )
    const lloc = camp('Lloc').replace(/^\p{Ll}/u, (lletra) => lletra.toUpperCase())
    const horari = horariEnCatala(camp('Hora')) ?? horariEnCatala(camp('Horari'))
    // L'hora de la llista de vegades és la de quan la van escriure: val si la fitxa diu la mateixa.
    const segura = horari?.horaInici && (!a.horaInici || a.horaInici === horari.horaInici)
    actes.push({
      ...a,
      horaInici: segura ? horari.horaInici : null,
      horaFi: segura ? horari.horaFi : null,
      lloc: lloc || null,
      text: [a.horaInici, textNet(cos)].join(' · '),
    })
  }
  return directesOFitxes(limitaRepetits(actes, avui))
}

// --------------------------------------------------------------------------
// Terrassa

const WEB_TAE = 'https://terrassaartsesceniques.cat'

// «31 de Gener | 12h | Teatre Alegria | 40' | 9€», sense l'any, i amb els espectacles de fa temps al final:
// l'any surt del dia que el van publicar.
async function baixaTeatres(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${WEB_TAE}/programacio/`, NAVEGADOR)
  const publicats = new Map(
    (
      JSON.parse(
        await baixaText(
          `${WEB_TAE}/wp-json/wp/v2/espectacle?per_page=100&_fields=link,date`,
          NAVEGADOR
        )
      ) as { link: string; date: string }[]
    ).map(({ link, date }) => [link, date.slice(0, 10)])
  )
  const files = html.split('data-filter-values=').slice(1)
  if (!files.length || !publicats.size) throw new Error('cap espectacle (ha canviat la web?)')
  return directesOFitxes(
    files.flatMap((fila): Acte[] => {
      const url = /href="(https:\/\/terrassaartsesceniques\.cat\/programacio\/[^"]+)"/.exec(
        fila
      )?.[1]
      const publicat = url && publicats.get(url)
      const titol = textPla(/<h4[^>]*>([\s\S]*?)<\/h4>/.exec(fila)?.[1] ?? '')
      const [dia = '', quan = '', lloc = ''] = textPla(
        /<div class="meta[^>]*>([\s\S]*?)<\/div>/.exec(fila)?.[1] ?? ''
      ).split(/\s*\|\s*/)
      if (!url || !publicat || /pendent/i.test(lloc)) return []
      const any = Number(publicat.slice(0, 4))
      const data = [any, any + 1]
        .flatMap((a) => datesProperes(`${dia} de ${a}`, avui))
        .find((d) => d.dataInici >= publicat)?.dataInici
      if (!data || data < avui) return []
      const horari = horariEnCatala(quan.replace(':', '.'))
      return [
        {
          titol: `${titol} (espectacle)`,
          dataInici: data,
          dataFi: data,
          horaInici: horari?.horaInici ?? null,
          horaFi: null,
          lloc: lloc || null,
          municipiCodi: TERRASSA,
          font: `${FONT}-teatres-terrassa`,
          fontId: `tae-${slug(url.split('/programacio/')[1]!)}-${data}`,
          fontNom: 'Terrassa Arts Escèniques',
          fontUrl: url,
          text: [dia, quan, lloc].join(' · '),
        },
      ]
    })
  )
}

const WEB_MNACTEC = 'https://mnactec.cat'

async function baixaMnactec(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${WEB_MNACTEC}/ca/activitats`, NAVEGADOR)
  const fitxes = new Map(
    [
      ...html.matchAll(
        /class="box-link" href="(https:\/\/mnactec\.cat\/ca\/activitat-detall\/[^"]+)">([\s\S]*?)<\/a>/g
      ),
    ].map(([, url = '', titol = '']) => [url, textPla(titol)])
  )
  if (!fitxes.size) throw new Error('cap activitat (ha canviat la pàgina?)')
  const actes: Acte[] = []
  for (const [url, titol] of fitxes) {
    const fitxa = (await baixaFitxa(url)) ?? ''
    // «diumenge 3 de gener 2027 - 10:30».
    for (const [, text = ''] of fitxa.matchAll(
      /class="activity-detail-date-item[^>]*>([\s\S]*?)<\/div>/g
    )) {
      const [, dia = '', hora = ''] = /^(.+? \d{4})(?:\D+(\d{1,2}:\d\d))?/.exec(textPla(text)) ?? []
      const data = datesProperes(dia.replace(/ (\d{4})$/, ' de $1'), avui)[0]?.dataInici
      if (!data) continue
      actes.push({
        titol,
        dataInici: data,
        dataFi: data,
        horaInici: horaDe(hora.padStart(5, '0')),
        horaFi: null,
        lloc: 'mNACTEC',
        municipiCodi: TERRASSA,
        font: `${FONT}-mnactec`,
        fontId: `mnactec-${slug(url.split('/').at(-1)!)}-${data}-${slug(hora)}`,
        fontNom: 'mNACTEC',
        fontUrl: `${url}#${data}-${slug(hora)}`,
        text: textNet(/<div class="wysiwyg-content"[\s\S]*?<\/div>/.exec(fitxa)?.[0] ?? '') || null,
      })
    }
  }
  return directesOFitxes(limitaRepetits(actes, avui))
}

const WEB_JAZZ = 'https://www.jazzterrassa.org'

async function baixaJazzCava(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (let pagina = 0; pagina < 8; pagina++) {
    const html = await baixaText(`${WEB_JAZZ}/ca/programacio/upcoming?page=${pagina}`, NAVEGADOR)
    // Cada concert: la data, l'espai i, després, l'enllaç amb el nom.
    for (const tros of html.split('field--name-field-data ').slice(1)) {
      const [, d, m, a, hora = ''] =
        /<time[^>]*>\s*\p{L}+, (\d\d)\/(\d\d)\/(\d{4}) - (\d\d:\d\d)/u.exec(tros) ?? []
      const lloc = textPla(
        /field--name-field-espai [\s\S]*?class="field__item">([\s\S]*?)<\/div>/.exec(tros)?.[1] ??
          ''
      )
      const [, cami = '', titol = ''] =
        /href="(\/ca\/activitat\/[^"]+)"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/.exec(tros) ?? []
      const data = `${a}-${m}-${d}`
      if (!a || !cami || data < avui) continue
      actes.set(`${cami}-${data}`, {
        // «Nil Nieto Trio + Jam Session» és un sol concert, i no un programa.
        titol: `Concert: ${textPla(titol).replace(/ \+ /g, ' · ')}`,
        dataInici: data,
        dataFi: data,
        horaInici: horaDe(hora),
        horaFi: null,
        lloc: lloc || null,
        municipiCodi: TERRASSA,
        font: `${FONT}-jazz-cava`,
        fontId: `jazz-${slug(cami.split('/').at(-1)!)}-${data}`,
        fontNom: 'Jazz Terrassa',
        fontUrl: `${WEB_JAZZ}${cami}`,
        text: [data, hora, lloc, textPla(titol)].join(' · '),
      })
    }
    if (!html.includes(`page=${pagina + 1}`)) break
  }
  if (!actes.size) throw new Error('cap concert (ha canviat la pàgina?)')
  return directesOFitxes([...actes.values()])
}

async function baixaMuseuTextil(avui: string): Promise<Acte[]> {
  const sessions = await baixaCalendariMec('https://museutextil.cat', avui)
  return directesOFitxes(
    limitaRepetits(
      sessions.map((s) => ({
        titol: s.titol,
        dataInici: s.data,
        dataFi: s.data,
        horaInici: s.horaInici,
        horaFi: s.horaFi,
        lloc: s.lloc ?? 'Centre de Documentació i Museu Tèxtil',
        municipiCodi: TERRASSA,
        font: `${FONT}-museu-textil`,
        fontId: `textil-${s.id}-${s.data}`,
        fontNom: 'Centre de Documentació i Museu Tèxtil',
        fontUrl: `${s.url}#${s.data}`,
      })),
      avui
    )
  )
}

// --------------------------------------------------------------------------
// Visit Vallès i Visita Terrassa (The Events Calendar)

// Les visites guiades es fan en català i en castellà, a hores diferents.
const EN_CATALA: [RegExp, string][] = [
  [/un conjunto único en Europa/, 'un conjunt únic a Europa'],
  [/La joya oculta del Modernismo catalán/, 'La Joia oculta del Modernisme català'],
]

async function baixaVisitValles(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://visitvalles.com',
      font: `${FONT}-visitvalles`,
      fontNom: 'Visit Vallès (Consell Comarcal del Vallès Occidental)',
      prefix: 'vv',
      abansDe: unAnyDespres(avui),
      // «Museu de Terrassa» també diu el municipi.
      municipi: ({ city = '' }, organitzador) =>
        municipiVallesOccidental(city) ?? municipiDelTextVallesOccidental(organitzador),
    },
    avui
  )
  return directesOFitxes(
    limitaRepetits(
      actes.map((a): EsdevenimentCru => {
        const [castella, catala = ''] = EN_CATALA.find(([re]) => re.test(a.titol)) ?? []
        return {
          ...a,
          titol: castella ? `${a.titol.replace(castella, catala)} (en castellà)` : a.titol,
          municipiCodi: a.municipiCodi ?? municipiDelTextVallesOccidental(a.titol),
        }
      }),
      avui
    )
  )
}

// «Pop-rock simfònic. LaFact», i l'hora al principi del text: «20 h Orquestra Simfònica del Vallès…».
const SALA_TERRASSA =
  /^(.+)\. ((?:LaFact|(?:El )?Cafè de l['’]Aula|(?:Nova )?Jazz Cava|(?:Teatre|Auditori|Museu|Casa|Castell|Sala) [^.]+))$/i

async function baixaVisitaTerrassa(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://visitaterrassa.cat',
      font: `${FONT}-visita-terrassa`,
      fontNom: 'Visita Terrassa',
      prefix: 'vt',
      municipi: () => TERRASSA,
    },
    avui
  )
  return directesOFitxes(
    actes.map((a) => {
      const [, titol, sala] = SALA_TERRASSA.exec(a.titol) ?? []
      const hora = /^(\d{1,2})(?:\.(\d\d))? ?h\b/.exec(a.text ?? '')
      if (!titol || !sala || !hora || a.dataInici !== a.dataFi) return a
      const horaInici = horaDe(`${hora[1]!.padStart(2, '0')}:${hora[2] ?? '00'}`)
      return { ...a, titol, lloc: /^lafact$/i.test(sala) ? 'LaFACT' : sala, horaInici }
    })
  )
}

// --------------------------------------------------------------------------
// Notícies: només dels pobles que tenen poca agenda.

const web = (codi: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom: nomAjuntament(nomVallesOccidental(codi)),
  baixa,
})

const AMB_NOTICIES = ['gallifa', 'rellinars', 'savall', 'sentmenat', 'ullastrell']

// Badia encara serveix les pàgines en ISO-8859-1.
async function noticiesBadia(): Promise<Entrada[]> {
  const base = 'https://www.badiadelvalles.cat/'
  const res = await fetchAmbReintents(base, 3, NAVEGADOR)
  if (!res.ok) throw new Error(`Error ${res.status} baixant ${base}`)
  const html = new TextDecoder('windows-1252').decode(await res.arrayBuffer())
  const trossos = html.split(/<div id='resum-(?=\d)/).slice(1)
  if (!trossos.length) throw new Error('la portada ha canviat')
  return trossos.flatMap((tros) => {
    const id = /^\d+/.exec(tros)![0]
    const [, d, m, a] = /class='data [^>]*>\s*(\d\d)\.(\d\d)\.(\d{4})/.exec(tros) ?? []
    const titol = textPla(/<a class="titolr"[^>]*>([\s\S]*?)<\/a>/.exec(tros)?.[1] ?? '')
    if (!a || !titol) return []
    return [
      {
        id,
        titol,
        url: `${base}${id}`,
        data: `${a}-${m}-${d}`,
        text: textNet(/<div class='sinopsi'>([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? ''),
      },
    ]
  })
}

// Notes de govern i cròniques del que ja s'ha fet.
const NO_NOTICIA =
  /^(ple |comissi[oó] de govern|aprovaci[oó]|selecci[oó] de personal|proc[eé]s selectiu|resultats? )|\b(ajuts?|beques|licitaci[oó]|contractaci[oó]|ordenan[cç]a|ordenances|pressupost|plens?|borsa de treball|DNI)\b|\bobres\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    // «Agenda de gener» no és un acte, però porta el cartell del mes.
    (n) =>
      (esActe(n) || /^l?['’]?agenda /i.test(n.titol)) &&
      !TRAMITS.test(n.titol) &&
      !NO_NOTICIA.test(n.titol)
  )

// --------------------------------------------------------------------------

// El nom de la sala a ciclegaudi.cat, el municipi i el recinte.
const SALES_GAUDI: [sala: string, municipiCodi: string, lloc: string | null][] = [
  ['castellar-del-valles', CASTELLAR, 'Auditori Miquel Pont'],
  ['matadepera', MATADEPERA, "Sala Frederic Mompou de l'Escola de Música"],
  ['palau-solita-i-plegamans', '081568', 'Teatre de la Vila'],
  ['rubi', '081846', 'Teatre Municipal La Sala'],
  ['santa-perpetua-de-mogoda', '082606', 'Teatre del Centre'],
  // A Terrassa, la sala canvia: la diu cada sessió.
  ['terrassa', TERRASSA, null],
  ['vacarisses', '082917', 'Casal de Cultura'],
]

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(
    await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_VALLES_OCCIDENTAL })
  )

export const VALLES_OCCIDENTAL: Comarca = {
  codi: CODI,
  fonts: [
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () =>
        directesOFitxes(
          (await baixaWebDiba(m, `${FONT}-${nom}`)).map((a) => ({
            ...a,
            // A Polinyà: «NADAL: Trenet de Reis».
            titol: a.titol.replace(
              /^(\p{Lu})([\p{Lu}'’ ]+): (?=.*\p{Ll})/u,
              (_, inicial: string, resta: string) => `${inicial}${resta.toLowerCase()}: `
            ),
          }))
        ),
    ]),
    ...Object.entries(AMB_PLONE).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      nom === 'rubi'
        ? baixaRubi
        : async () => directesOFitxes(await llocsDeLaFitxa(await baixaPlone(m, `${FONT}-${nom}`))),
    ]),
    ['matadepera', baixaMatadepera],
    ['sabadell', baixaSabadell],
    ['cineclub', baixaCineclub],
    ['sant-cugat', baixaSantCugat],
    ['valldoreix', baixaValldoreix],
    ['castellar', baixaCastellar],
    ['barbera', baixaBarbera],
    ['cerdanyola', baixaCerdanyola],
    ['teatres-terrassa', baixaTeatres],
    ['mnactec', baixaMnactec],
    ['jazz-cava', baixaJazzCava],
    ['museu-textil', baixaMuseuTextil],
    ['visitvalles', baixaVisitValles],
    ['visita-terrassa', baixaVisitaTerrassa],
    ['noticies', (avui) => noticies([web(BADIA, noticiesBadia)], `${FONT}-noticies`, avui)],
    [
      'noticies-portatil',
      (avui) =>
        noticies(
          [
            ...AMB_NOTICIES.map((nom) => AMB_DIBA[nom]!).map(({ codi, base }) =>
              web(codi, () => noticiesRss(`${base}/rss/11/0/`))
            ),
            web('083008', () => noticiesPlone('https://www.viladecavalls.cat')),
          ],
          `${FONT}-noticies-portatil`,
          avui
        ),
    ],
    [
      'parcs',
      async () =>
        directesOFitxes(
          await baixaParcs({ font: `${FONT}-parcs`, municipiDe: municipiVallesOccidental })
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
            municipiDe: municipiVallesOccidental,
          })
        ),
    ],
    [
      'gaudi',
      async () =>
        (
          await Promise.all(
            SALES_GAUDI.map(async ([sala, municipiCodi, lloc]) =>
              // La mateixa pel·lícula es pot fer el mateix dia a dues sales.
              (await baixaCicleGaudi({ sala, font: `${FONT}-gaudi`, municipiCodi, lloc })).map(
                (a) => ({ ...a, fontId: `${a.fontId}-${municipiCodi}` })
              )
            )
          )
        ).flat(),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiVallesOccidental,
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
          municipiDe: municipiVallesOccidental,
          edicio: 'barcelona',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-portatil`],
  unActePerFitxa: [
    ...Object.keys(AMB_DIBA),
    ...Object.keys(AMB_PLONE),
    ...['matadepera', 'sabadell', 'sant-cugat', 'castellar', 'barbera', 'cerdanyola', 'mnactec'],
  ].map((nom) => `${FONT}-${nom}`),
  pobleDe: pobleVallesOccidental,
  municipiDe: municipiVallesOccidental,
  llocDe: llocVallesOccidental,
  enCatala: normalitza,
  // Cada dia n'hi ha uns quants. «Castell», «Monestir» i «Aymat» també són noms de lloc: a la biblioteca
  // El Castell no s'hi fan les visites del Castell de Vacarisses.
  generics:
    'adult angle anys aymat biblioteca carrec castell cavalcada cicle cinema club comentada companyia concert concur conferencia conte conversa dansa espai especial espectacle familia festa festival fira funcio gomet grup hora infantil itinerari jornada jove lectura llibre mati mercat monestir museu musica nadal oberte orient pai parc passi pastoret pessebre piano popular porte presentacio rei reial ruta sala segona sessio sortida taller tarda teatre torneig trobada vermut visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
