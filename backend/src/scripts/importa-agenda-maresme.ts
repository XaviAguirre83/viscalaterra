// Agenda del Maresme (comarca 21, capital Mataró): ajuntaments, turisme comarcal,
// Diputació de Barcelona, Generalitat i surtdecasa. Fonts i troballes: document
// «Fonts d’agenda».
//
//  - `agenda.php` (nou ajuntaments) i webs de la Diputació de Barcelona (onze):
//    `agenda-connectors-barcelona.ts`.
//  - Mataró, Pineda, Premià de Dalt i Santa Susanna: iCal de Plone. Palafolls: Plone
//    amb API.
//  - Teià: llista de JEvents (Joomla). Vilassar de Mar: Drupal, i només per http.
//  - Turisme Maresme: tota la comarca, sense hora. Hi ha programes sencers («Nadal a
//    Calella») i activitats d'empreses, que no hi entren.
//  - Dades obertes de la Diputació: turisme i biblioteques.
//
// Sense font pròpia: Tiana i Cabrera de Mar (cartells) i Montgat (web aturat). Els
// seus actes surten de les fonts comarcals.
//
// Idempotent. Ús: npm run importa-agenda-maresme

import {
  baixaPlone,
  netejaTitol,
  normalitza,
  pobleExacte,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import { GENERIQUES_COMUNES, type Acte, type CriterisAparellament } from './agenda-aparella'
import { baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textPla,
} from './agenda-connectors'
import {
  baixaAgendaPhp,
  baixaDadesDiba,
  baixaWebDiba,
  subtemesDeTipus,
} from './agenda-connectors-barcelona'
import { importaAgenda, type Importacio } from './agenda-importa'
import { MESOS } from './dates-catala'
import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores } from './hores'
import { pool } from '../db'

const FONT_MUNICIPAL = 'agenda-maresme'
const FONT_COMARCAL = 'agenda-maresme-comarcal'
const FONT_GENERALITAT = 'agenda-maresme-generalitat'
const FONT_SURTDECASA = 'agenda-maresme-surtdecasa'
const FONT_DIPUTACIO = 'agenda-maresme-diputacio'
const FONT_BIBLIOTEQUES = 'agenda-maresme-biblioteques'

// Nuclis de cada municipi (nomenclàtor), primer el nom del municipi. Només els que
// no es confonen amb cap altre lloc.
const POBLES: Record<string, string> = {
  '080039': 'Alella',
  '080060': 'Arenys de Mar',
  '080076': 'Arenys de Munt',
  '080095': 'Argentona',
  '080291': 'Cabrera de Mar',
  '080305': 'Cabrils',
  '080327': "Caldes d'Estrac,Caldetes",
  '080351': 'Calella',
  '080403': 'Canet de Mar',
  '080752': 'Dosrius,Canyamars,Can Massuet del Far',
  '081189': 'el Masnou',
  '081108': 'Malgrat de Mar',
  '081213': 'Mataró',
  '081265': 'Montgat',
  '081537': 'Òrrius',
  '081555': 'Palafolls,Sant Genís de Palafolls',
  '081635': 'Pineda de Mar',
  '082303': 'Premià de Dalt',
  '081727': 'Premià de Mar',
  '081976': 'Sant Andreu de Llavaneres,Llavaneres',
  '082613': 'Santa Susanna',
  '082037': 'Sant Cebrià de Vallalta',
  '081939': 'Sant Iscle de Vallalta',
  '082359': 'Sant Pol de Mar',
  '082649': 'Sant Vicenç de Montalt',
  '082819': 'Teià',
  '082824': 'Tiana',
  '082845': 'Tordera',
  '082140': 'Vilassar de Dalt',
  '082191': 'Vilassar de Mar',
}
const municipiDe = pobleExacte(POBLES)
const nomDe = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
const municipi = (codi: string, base: string): MunicipiPlone => ({ codi, nom: nomDe(codi), base })

const AGENDA_PHP: [codi: string, base: string][] = [
  ['080039', 'https://alella.cat'],
  ['080060', 'https://arenysdemar.cat'],
  ['080095', 'https://argentona.cat'],
  ['080327', 'https://caldetes.cat'],
  ['080403', 'https://www.canetdemar.cat'],
  ['081727', 'https://premiademar.cat'],
  ['081976', 'https://ajllavaneres.cat'],
  ['082359', 'https://www.santpol.cat'],
  ['082649', 'https://www.svmontalt.cat'],
]

const WEBS_DIBA: [codi: string, base: string, cami?: string][] = [
  ['080076', 'https://www.arenysdemunt.cat'],
  ['080305', 'https://www.cabrils.cat'],
  ['080351', 'https://www.calella.cat'],
  ['080752', 'https://www.dosrius.cat'],
  ['081108', 'https://www.ajmalgrat.cat', '/comunicacio/agenda'],
  ['081189', 'https://www.elmasnou.cat'],
  ['081537', 'https://www.orrius.cat'],
  ['081939', 'https://www.santiscle.cat'],
  ['082037', 'https://www.stcebria.cat'],
  ['082140', 'https://www.vilassardedalt.cat'],
  ['082845', 'https://www.tordera.cat'],
]

const PLONE: [codi: string, base: string, cami: string][] = [
  ['081213', 'https://www.mataro.cat', '/ca/actualitat/agenda'],
  ['081635', 'https://www.pinedademar.cat', '/el-municipi/agenda'],
  ['082303', 'https://www.premiadedalt.cat', '/events'],
  ['082613', 'https://www.stasusanna.cat', '/ca/actualitat/agenda'],
]

// El que no és cap acte: serveis, tràmits, inscripcions i cursos de tot l'any.
const SERVEIS =
  /\b(banca|bancaria) mobil\b|deixalleria|unitat mobil|recollida (de tiquets|porta a porta)|\btancat\b|^canvi d.?horari|^ple (municipal|ordinari|extraordinari|de l)|sorteig public|^reunio interna|^cursos? temporada|^(obertes les )?(pre)?inscripcio|^nits d.?estudi|activitat permanent|^renovacio dni|^cita previa|^consell (d.?)?infants|^grup impulsor|^bus consum|^recollida d|^inici de la programacio|^cap nen sense joguina|^campanya nadal|^biblioteca can salvador de la placa/
const ANULLAT = /\b(anul·?lad|cancel·?lad|suspes|ajornad)/

// Activitats d'empreses i campanyes comercials: no van a l'Agenda.
const NEGOCIS_PRIVATS =
  /bouquet d.?alella|art laieta|wim hof|la tribu de gel|\bearly bird\b|negoci empresa mataro|bossa de comerc|passaport de compres|tast de vins a castells/

// Una oferta de tot l'any (un museu obert, un club nàutic, un curs) no és un acte; una
// exposició llarga, sí. A les biblioteques, un rang llarg és un club o un curs.
const DIES_PERMANENT = 120
const DIES_BIBLIOTECA = 60
const EXPOSICIO = /\bexposicio|\bpessebre/

function esPermanent(a: Acte): boolean {
  const dies = (Date.parse(a.dataFi) - Date.parse(a.dataInici)) / 86_400_000
  const limit = a.font === FONT_BIBLIOTEQUES ? DIES_BIBLIOTECA : DIES_PERMANENT
  return dies > limit && !(EXPOSICIO.test(normalitza(a.titol)) && dies < 400)
}

// El cartell de tot un programa, que les fonts ja donen acte per acte.
const PROGRAMES =
  /^(?:(?:el |fem |viu el |cicle de |activitats de |festes de )*nadal(?: i reis)?|cavalcades de reis)(?: 20\d\d)?(?: al?\b)? ?(.*)$/

// Cabrera de Mar, Montgat i Tiana: sense agenda pròpia, el cartell és l'únic que hi ha.
const SENSE_WEB = new Set(['080291', '081265', '082824'])

function esPrograma(titol: string): boolean {
  const m = PROGRAMES.exec(normalitza(titol))
  if (!m) return false
  const on = (m[1] ?? '').replace(/ ?20\d\d.*$/, '').trim()
  return !on || on === 'maresme' || on === 'masnou' || Boolean(municipiDe(on))
}

// «Festa de Sant Antoni Abat a Vilassar de Dalt» → «Festa de Sant Antoni Abat».
function netejaTitular(titol: string, municipiCodi: string | null): string {
  const net = netejaTitol(titol.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+/gu, ' '))
  const [, abans, poble] = /^(.+?),? (?:a|al) ((?:(?! a ).)+)$/i.exec(net) ?? []
  const curt = abans && municipiCodi && municipiDe(poble ?? '') === municipiCodi ? abans : net
  return curt === curt.toUpperCase() ? curt.charAt(0) + curt.slice(1).toLowerCase() : curt
}

// --------------------------------------------------------------------------
// Turisme Maresme: les dades surten a la llista, en un JSON-LD que no és JSON vàlid.

const TURISME = 'https://www.turismemaresme.cat'

async function baixaTurisme(): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (let pagina = 1; pagina <= 30; pagina++) {
    const html = await baixaText(`${TURISME}/ca/descobreix/agenda?page=${pagina}`, NAVEGADOR)
    for (const tros of html.split('"@type": "ListItem"').slice(1)) {
      const camp = (nom: string) => new RegExp(`"${nom}":\\s*"([^"]*)"`).exec(tros)?.[1] ?? ''
      const cami = camp('url')
      const id = /\/agenda\/(\d+)\//.exec(cami)?.[1]
      const dataInici = camp('startDate').slice(0, 10)
      if (!id || !dataInici) continue
      const municipiCodi = municipiDe(camp('addressLocality'))
      // Una mateixa fitxa surt un cop per data.
      resultats.push({
        titol: netejaTitular(camp('name'), municipiCodi),
        dataInici,
        dataFi: camp('endDate').slice(0, 10) || dataInici,
        horaInici: null,
        horaFi: null,
        lloc: null,
        municipiCodi,
        font: FONT_COMARCAL,
        fontId: `tm-${id}-${dataInici}`,
        fontNom: 'Turisme Maresme',
        fontUrl: `${TURISME}${cami}#${dataInici}`,
      })
    }
    if (!html.includes(`agenda?page=${pagina + 1}"`)) break
  }
  if (!resultats.length) throw new Error('cap acte a la llista (ha canviat la pàgina?)')
  return resultats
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
    items: { '@id': string; title: string; start: string; end: string; location: string | null }[]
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
      font: FONT_MUNICIPAL,
      fontId: `pal-${slug(cami.split('/').pop() ?? '')}`,
      fontNom: nomAjuntament('Palafolls'),
      fontUrl: `${PALAFOLLS}${cami}`,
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
        font: FONT_MUNICIPAL,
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
      font: FONT_MUNICIPAL,
      fontId: `vil-${slug(cami.split('/').pop() ?? '')}`,
      fontNom: nomAjuntament('Vilassar de Mar'),
      fontUrl: `${VILASSAR}${cami}`,
    })
  }
  if (!resultats.length) throw new Error('cap acte a les fitxes (ha canviat la pàgina?)')
  return resultats
}

// --------------------------------------------------------------------------

const CRITERIS: CriterisAparellament = {
  fonts: [
    FONT_MUNICIPAL,
    FONT_COMARCAL,
    FONT_GENERALITAT,
    FONT_SURTDECASA,
    FONT_DIPUTACIO,
    FONT_BIBLIOTEQUES,
  ],
  generiques: new Set([
    ...GENERIQUES_COMUNES.filter((mot) => mot !== 'capdany'),
    ...`maresme alella arenys argentona cabrera cabrils caldes estrac calella canet dosrius masnou
      malgrat mataro montgat orrius palafolls pineda premia llavaneres susanna cebria iscle
      vallalta vicenc montalt tiana tordera vilassar museu visita guiada visites guiades lectura
      club hora contes cicle trobada grup`.split(/\s+/),
  ]),
  comarca: 'maresme',
  netejaRecinte: (nom) => {
    const [, recinte, poble] = /^(.+?) (?:de |d['’]|del )(.+)$/i.exec(nom) ?? []
    return recinte && municipiDe(poble ?? '') ? recinte : nom
  },
  titolInclos: true,
}

function fonts(avui: string): Importacio['fonts'] {
  const municipis = new Set(Object.keys(POBLES))
  const ambTitol = (actes: Acte[]) =>
    actes.map((a) => ({ ...a, titol: netejaTitular(a.titol, a.municipiCodi) }))
  return [
    ...AGENDA_PHP.map(([codi, base]): Importacio['fonts'][number] => [
      nomDe(codi),
      async () => ambTitol(await baixaAgendaPhp(municipi(codi, base), FONT_MUNICIPAL, avui)),
    ]),
    ...WEBS_DIBA.map(([codi, base, cami]): Importacio['fonts'][number] => [
      nomDe(codi),
      async () => ambTitol(await baixaWebDiba(municipi(codi, base), FONT_MUNICIPAL, cami)),
    ]),
    ...PLONE.map(([codi, base, cami]): Importacio['fonts'][number] => [
      nomDe(codi),
      async () => {
        const ical = `${base}${cami}/@@event_listing_ical?mode=future`
        const actes = await baixaPlone({ ...municipi(codi, base), ical }, FONT_MUNICIPAL)
        // «Carrer del Progrés, 22. Biblioteca M. Serra i Moret».
        return ambTitol(
          actes.map((a) => ({
            ...a,
            subtemesFont: subtemesDeTipus(a.categoria ?? ''),
            lloc:
              a.lloc?.replace(/^(?:carrer|c\.|pg\.|passeig) [^.]*\d+\. (?=\p{Lu})/iu, '') ?? null,
          }))
        )
      },
    ]),
    ['Palafolls', baixaPalafolls],
    ['Teià', () => baixaTeia(avui)],
    ['Vilassar de Mar', baixaVilassarDeMar],
    ['Turisme Maresme', baixaTurisme],
    [
      'Biblioteques',
      async () =>
        ambTitol(
          await baixaDadesDiba({
            conjunt: 'biblioteques',
            font: FONT_BIBLIOTEQUES,
            avui,
            municipis,
          })
        ),
    ],
    [
      'Diputació de Barcelona',
      async () =>
        ambTitol(
          await baixaDadesDiba({ conjunt: 'turisme', font: FONT_DIPUTACIO, avui, municipis })
        ),
    ],
    [
      'Generalitat',
      () => baixaGeneralitat({ comarca: 'maresme', font: FONT_GENERALITAT, avui, municipiDe }),
    ],
    [
      'surtdecasa',
      () => baixaSurtdecasa({ font: FONT_SURTDECASA, avui, municipiDe, edicio: 'barcelona' }),
    ],
  ]
}

async function main() {
  console.log("Baixant l'agenda del Maresme…")
  const avui = new Date().toISOString().slice(0, 10)
  await importaAgenda({
    nom: 'Maresme',
    avui,
    fonts: fonts(avui),
    criteris: CRITERIS,
    descarta: (a) => {
      const titol = normalitza(a.titol)
      return (
        SERVEIS.test(titol) ||
        /servei d.?ocupacio/.test(normalitza(a.lloc ?? '')) ||
        esPermanent(a) ||
        ANULLAT.test(titol) ||
        NEGOCIS_PRIVATS.test(`${titol} ${normalitza(a.lloc ?? '')}`) ||
        (esPrograma(a.titol) && !SENSE_WEB.has(a.municipiCodi ?? ''))
      )
    },
  })
}

main()
  .then(() => pool.end())
  .then(() => process.exit())
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
