// Agenda de la Cerdanya (comarca 15, capital Puigcerdà): turisme comarcal,
// ajuntaments, premsa i agregadors. Fonts i troballes: document «Fonts d’agenda».
//
//  - cerdanya.org (Turisme Cerdanya, The Events Calendar): la més completa. El
//    poble és a la `city` del recinte. Porta els mercats setmanals i els quintos
//    un per un durant més d'un any: només se'n desen els propers 90 dies.
//  - Puigcerdà: el programa del mes, un sol text.
//  - Bellver, Lles, Montellà i Martinet, Prats i Sansor, Prullans i Riu: iCal de
//    Plone.
//  - Alp, Bolvir, Das, Fontanals, Ger, Guils, Isòvol i Urús: webs de la Diputació
//    de Girona, amb pocs actes i barrejats amb avisos.
//  - Pànxing: l'agenda del mes de la revista comarcal, en text. És on surten els
//    actes de Ger.
//  - Generalitat, pirineja, surtdecasa (triga: 10 s entre peticions) i femturisme.
//
// Sense font pròpia: Llívia (bloqueja les peticions automàtiques) i Meranges
// (enllaça cerdanya.org).
//
// Idempotent. Ús: npm run importa-agenda-cerdanya

import {
  baixaPlone,
  esRecinte,
  limitaRepetits,
  pobleExacte,
  slug,
  type EsdevenimentCru,
} from './agenda-comu'
import { GENERIQUES_COMUNES, type Acte, type CriterisAparellament } from './agenda-aparella'
import { baixaFemturisme, baixaPanxing, baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaDiputacioGirona,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  NAVEGADOR,
  nomAjuntament,
  textPla,
} from './agenda-connectors'
import { importaAgenda, type Correccions, type Importacio } from './agenda-importa'
import { datesProperes, endema, horariEnCatala, type DataText } from './dates-catala'
import { pool } from '../db'

const FONT_MUNICIPAL = 'agenda-cerdanya'
const FONT_COMARCAL = 'agenda-cerdanya-comarcal'
const FONT_PANXING = 'agenda-cerdanya-panxing'
const FONT_GENERALITAT = 'agenda-cerdanya-generalitat'
const FONT_PIRINEJA = 'agenda-cerdanya-pirineja'
const FONT_SURTDECASA = 'agenda-cerdanya-surtdecasa'
const FONT_FEMTURISME = 'agenda-cerdanya-femturisme'

const PUIGCERDA = '171411'

// Nuclis de cada municipi (nomenclàtor), primer el nom del municipi. Totes les
// fonts donen el poble en un camp propi: es compara sencer. No hi són els noms
// que podrien ser qualsevol cosa («el Golf», «la Serra», «Sant Martí»).
const POBLES: Record<string, string> = {
  '170062': 'Alp,Masella,la Molina',
  '250518':
    'Bellver de Cerdanya,Bellver,Baltarga,Beders,Bor,Coborriu,Cortàs,Éller,Nas,Nèfol,Olià,Ordèn,Pedra,Pi,Riu de Santa Maria,Sant Martí dels Castells,Santa Eugènia de Nerellà,Santa Magdalena,Talló,Talltendre,Vilella',
  '170242': 'Bolvir,Bolvir de Cerdanya,Talltorta',
  '170617': 'Das,Mosoll,Sanavastre,Tartera',
  '170694':
    'Fontanals de Cerdanya,Fontanals,Escadarcs,Estoll,les Pereres,Queixans,Soriguerola,Urtx,el Vilar d’Urtx',
  '170789': 'Ger,Gréixer,Mas de Sallent,Molí de Ger,Niula,Saga',
  '170828': 'Guils de Cerdanya,Guils,Saneja,Sant Martí d’Aravó,Sant Martí de Cerdanya',
  '170849': 'Isòvol,All,Olopte',
  '251272': 'Lles de Cerdanya,Lles,Arànser,Músser,Travesseres,Viliella',
  '170947': 'Llívia,Cereja,Gorguja',
  '170998': 'Meranges,Girul',
  '251399': 'Montellà i Martinet,Montellà,Martinet,Béixec,Estana,Víllec',
  '251752': 'Prats i Sansor,Prats,Prats de Cerdanya,Sansor',
  '251790': 'Prullans,Ambret,Ardòvol,Casa d’Orèn,Narvils,Satanut,el Tarter',
  '171411': 'Puigcerdà,Age,Deuloféu,la Guingueta,Rigolisa,Ventajola,Vilallobent',
  '259139': 'Riu de Cerdanya,Riu',
  '172060': 'Urús',
}
const municipiDe = pobleExacte(POBLES)
const NOMS = Object.fromEntries(
  Object.entries(POBLES).map(([codi, noms]) => [codi, noms.split(',')[0] ?? ''])
)

// Actes d'empreses privades: a l'Agenda només hi van els públics (ajuntament,
// entitats, mercats), encara que els anunciï turisme.
const NEGOCIS_PRIVATS = /\btipis cerdanya\b|^alpinum\b/i

// «Viu el Nadal a Bolvir!»: el programa sencer, que ja hi és acte per acte.
const PROGRAMES =
  /^(viu el|un) nadal\b|^(festes|concerts) de nadal a\b|^nadal a\b|^quintos i quines a\b/i

const CORRECCIONS: Correccions = {
  // Cavalcada de Bellver: el text i l'ajuntament diuen les 17.45 h, no les 17.30.
  'tec-217497': { dies: ['2027-01-05'], horaInici: '17:45', horaFi: '20:30' },
  // Cavalcada de Llívia: les 11.58 h són les de publicació; l'hora és al text.
  'pj-20261223120056012690': { dies: ['2027-01-05'], horaInici: '18:00' },
  // Cap d'Any a Llívia: «31 de desembre a les 12:00h» és la mitjanit.
  'pj-20261223115658012687': { dies: ['2027-01-01'] },
}

// --------------------------------------------------------------------------
// cerdanya.org. Les categories només compten si el títol no diu què és.

const IGUALS =
  'animacio-infantil caminada-popular cinema circ concert cultura-popular curs dansa ' +
  'exposicio sardanes taller teatre visita-guiada xerrada'

const SUBTEMES: Record<string, string[]> = {
  ...Object.fromEntries(IGUALS.split(' ').map((codi) => [codi, [codi]])),
  'activitat-de-nadal': ['cultura-popular'],
  'activitat-per-a-nens': ['nens'],
  aplec: ['festa'],
  'cinema-a-la-fresca': ['cinema-fresca'],
  'competicio-esportiva': ['esports'],
  conferencia: ['xerrada'],
  'diada-castellera': ['trobada-castellera'],
  'espectacle-de-dansa': ['dansa'],
  'espectacle-de-magia': ['magia'],
  'festa-major': ['festa'],
  'festa-petita': ['festa'],
  'festival-de-cinema': ['cinema'],
  'festival-de-musica': ['concert'],
  'festival-de-senderisme': ['caminada-popular'],
  fira: ['fires-mercats'],
  mercat: ['fires-mercats'],
  'mercat-de-nadal': ['fira-nadal'],
  missa: ['acte-religios'],
  'mostra-gastronomica': ['fira-gastronomica'],
  'presentacio-llibre': ['xerrada'],
  'quintos-i-quines': ['jocs'],
  revetlla: ['festa'],
}

async function baixaTurisme(avui: string): Promise<EsdevenimentCru[]> {
  const desconeguts = new Set<string>()
  const actes = await baixaTribe(
    {
      base: 'https://cerdanya.org',
      font: FONT_COMARCAL,
      fontNom: 'Turisme Cerdanya',
      subtemes: SUBTEMES,
      municipi: ({ city }) => {
        if (!city) return null
        const codi = municipiDe(city)
        if (!codi) desconeguts.add(city)
        return codi ?? undefined
      },
    },
    avui
  )
  if (desconeguts.size) console.log(`  · cerdanya.org, fora: ${[...desconeguts].join(', ')}`)
  return limitaRepetits(actes, avui)
}

// --------------------------------------------------------------------------
// Puigcerdà: cada dia té una capçalera en majúscules («DILLUNS 28 DE DESEMBRE») i
// cada acte, un paràgraf: hora, títol en negreta, explicació i lloc en una frase.

const PROGRAMA = 'https://www.puigcerda.cat/ca/agenda-de-puigcerda/'

const CAPCALERA = /^(?:DEL )?(?:DILLUNS|DIMARTS|DIMECRES|DIJOUS|DIVENDRES|DISSABTE|DIUMENGE)\b/

// Sense partir «SS.MM. els Reis» ni «Dr. Puig».
const frases = (text: string) =>
  text.split(/(?<=[.!?])(?<!(?:SS\.MM|\b(?:Dra?|Sra?|Sta?|Mn))\.)\s+(?=[^\p{Ll}])/u)
const sensePunt = (text: string) => text.replace(/[.\s]+$/, '')

// La primera frase, amb les següents mentre siguin dins de la mateixa negreta
// («Concerts de Nadal. Lux aeterna.»). Si és llarga, el tros en negreta.
function titolPrograma(text: string, negretes: string[]): string {
  const [primera = '', ...resta] = frases(text)
  const negreta = negretes[0] ?? ''
  if (primera.length > 100 && negreta) return sensePunt(negreta)
  let titol = primera
  for (const frase of resta) {
    const llarg = `${titol} ${frase}`
    if (llarg.length > 100 || !negreta.startsWith(sensePunt(llarg))) break
    titol = llarg
  }
  return sensePunt(titol)
}

async function baixaPuigcerda(avui: string): Promise<EsdevenimentCru[]> {
  const html = await baixaText(PROGRAMA, NAVEGADOR)
  const resultats: EsdevenimentCru[] = []
  const vistos = new Map<string, number>()
  let dates: DataText[] = []
  let anterior: EsdevenimentCru[] = []
  for (const [, cos = ''] of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const net = (tros: string) => textPla(tros).replace(/ (?=[.,;:)])/g, '')
    const text = net(cos)
    if (CAPCALERA.test(text) && text === text.toUpperCase()) {
      dates = datesProperes(text, avui)
      if (!dates.length) console.log(`  · Puigcerdà, dia no reconegut: «${text}»`)
      anterior = []
      continue
    }
    const horari = horariEnCatala(text)
    const resta = horari ? horari.resta : text
    const negretes = [...cos.matchAll(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/g)]
      .map((m) => net(m[2] ?? ''))
      .filter(Boolean)
    // Sense hora ni negreta és una nota o el peu de la pàgina.
    if (!resta || !dates.length || (!horari && !resta.startsWith(negretes[0] ?? '·'))) continue

    // «17.00 h al local Social de Vilallobent.»: l'hora i el lloc de l'acte d'abans.
    const continuacio = /^(?:al|a la|a les|a l['’]) ?(.+)$/i.exec(resta)?.[1] ?? ''
    if (horari && esRecinte(continuacio)) {
      for (const a of anterior.filter((b) => !b.horaInici)) {
        a.horaInici = horari.horaInici
        a.horaFi = horari.horaFi
        a.lloc = sensePunt(continuacio.charAt(0).toUpperCase() + continuacio.slice(1))
      }
      continue
    }

    const titol = titolPrograma(resta, negretes)
    const lloc = frases(resta).find((f, i) => i > 0 && esRecinte(f))
    anterior = dates.map((d) => {
      // Les 00.30 h del dia 31 són ja del dia 1.
      const matinada = !!horari?.horaInici && horari.horaInici < '06:00'
      const dia = (iso: string) => (matinada ? endema(iso) : iso)
      const base = `${dia(d.dataInici)}-${slug(resta).split('-').slice(0, 6).join('-')}`
      const vegada = (vistos.get(base) ?? 0) + 1
      vistos.set(base, vegada)
      const id = vegada > 1 ? `${base}-${vegada}` : base
      return {
        titol,
        dataInici: dia(d.dataInici),
        dataFi: dia(d.dataFi),
        horaInici: horari?.horaInici ?? null,
        horaFi: horari?.horaFi ?? null,
        lloc: lloc ? sensePunt(lloc) : null,
        municipiCodi: PUIGCERDA,
        font: FONT_MUNICIPAL,
        fontId: `pgc-${id}`,
        fontNom: 'Ajuntament de Puigcerdà',
        fontUrl: `${PROGRAMA}#${id}`,
      }
    })
    resultats.push(...anterior)
  }
  if (!resultats.length) throw new Error('cap acte al programa (ha canviat la pàgina?)')
  return resultats
}

// --------------------------------------------------------------------------

const PLONE: [codi: string, nom: string, base: string][] = [
  ['250518', 'Bellver de Cerdanya', 'https://www.bellver.org'],
  ['251272', 'Lles de Cerdanya', 'https://lles.ddl.net'],
  ['251399', 'Montellà i Martinet', 'https://www.montellamartinet.cat'],
  ['251752', 'Prats i Sansor', 'https://pratssansor.ddl.net'],
  ['251790', 'Prullans', 'https://prullans.ddl.net'],
  ['259139', 'Riu de Cerdanya', 'https://www.riucerdanya.cat'],
]

// Webs de la Diputació de Girona.
const DIPUTACIO: [codi: string, nom: string, base: string, cami?: string][] = [
  ['170062', 'Alp', 'https://alp2500.cat', '/category/agenda/'],
  ['170242', 'Bolvir', 'https://bolvir.cat'],
  ['170617', 'Das', 'https://das.cat'],
  ['170694', 'Fontanals de Cerdanya', 'https://fontanals.cat'],
  ['170789', 'Ger', 'https://ajger.cat'],
  ['170828', 'Guils de Cerdanya', 'https://guils.cat'],
  ['170849', 'Isòvol', 'https://isovol.cat'],
  ['172060', 'Urús', 'https://urus.cat'],
]

// Pirineja: el poble és el darrer tros del lloc i del títol («Teatre - Puigcerdà»).
const TROSSOS = /\s+-\s*|\s*-\s+/
const darrerTros = (text: string) => text.split(TROSSOS).pop() ?? ''

function netejaLloc(lloc: string): string {
  const poble = darrerTros(lloc)
  return poble !== lloc && municipiDe(poble)
    ? lloc.slice(0, -poble.length).replace(/[\s-]+$/, '')
    : lloc
}

const CRITERIS: CriterisAparellament = {
  fonts: [
    FONT_MUNICIPAL,
    FONT_COMARCAL,
    FONT_PANXING,
    FONT_GENERALITAT,
    FONT_PIRINEJA,
    FONT_SURTDECASA,
    FONT_FEMTURISME,
  ],
  generiques: new Set([
    // En un mateix poble i a la mateixa hora, dues presentacions (o dues festes de Cap
    // d'Any) són la mateixa.
    ...GENERIQUES_COMUNES.filter((mot) => mot !== 'presentacio' && mot !== 'capdany'),
    ...`cerdanya puigcerda bellver bolvir llivia martinet montella prats sansor prullans
      fontanals queixans guils isovol meranges quinto quintos quina quines
      concerts`.split(/\s+/),
  ]),
  comarca: 'cerdanya',
  // «Poliesportiu de Llívia» i «Poliesportiu» són el mateix recinte.
  netejaRecinte: (nom) => {
    const [, recinte, poble] = /^(.+?) (?:de |d['’])(.+)$/i.exec(nom) ?? []
    return recinte && municipiDe(poble ?? '') ? recinte : nom
  },
  titolInclos: true,
}

function fonts(avui: string): Importacio['fonts'] {
  const agregador = (font: string) => ({ font, avui, municipiDe })
  return [
    ['cerdanya.org', () => baixaTurisme(avui)],
    ['Puigcerdà', () => baixaPuigcerda(avui)],
    ...PLONE.map(([codi, nom, base]): [string, () => Promise<Acte[]>] => [
      nom,
      async () =>
        (await baixaPlone({ codi, nom, base }, FONT_MUNICIPAL)).map((a) => ({
          ...a,
          fontNom: nomAjuntament(nom),
        })),
    ]),
    ...DIPUTACIO.map(([codi, nom, base, cami]): [string, () => Promise<Acte[]>] => [
      nom,
      () => baixaDiputacioGirona({ codi, nom, base }, FONT_MUNICIPAL, avui, cami),
    ]),
    [
      'Pànxing',
      () => baixaPanxing({ ...agregador(FONT_PANXING), comarca: 'cerdanya', noms: NOMS }),
    ],
    [
      'Generalitat',
      () => baixaGeneralitat({ ...agregador(FONT_GENERALITAT), comarca: 'cerdanya' }),
    ],
    [
      'pirineja',
      () =>
        baixaPirineja({
          ...agregador(FONT_PIRINEJA),
          comarca: 'cerdanya',
          municipiDe: (text) => municipiDe(darrerTros(text)),
          netejaLloc,
        }),
    ],
    ['surtdecasa', () => baixaSurtdecasa({ ...agregador(FONT_SURTDECASA), edicio: 'pirineus' })],
    [
      'femturisme',
      () =>
        baixaFemturisme({
          ...agregador(FONT_FEMTURISME),
          ubicacions: ['cerdanya', 'puigcerda'],
        }),
    ],
  ]
}

async function main() {
  console.log("Baixant l'agenda de la Cerdanya…")
  const avui = new Date().toISOString().slice(0, 10)
  await importaAgenda({
    nom: 'Cerdanya',
    avui,
    fonts: fonts(avui),
    criteris: CRITERIS,
    correccions: CORRECCIONS,
    descarta: (a) => NEGOCIS_PRIVATS.test(a.titol) || PROGRAMES.test(a.titol),
  })
}

main()
  .then(() => pool.end())
  .then(() => process.exit())
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
