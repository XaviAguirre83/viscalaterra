// Les fonts de l'agenda de la Cerdanya, per a la recollida en la taula intermèdia
// (agenda-recull.ts):
//
//  - cerdanya.org (Patronat de Turisme, The Events Calendar): la més completa. Els mercats, els
//    quintos i les visites hi són data per data durant més d'un any: del que surt cada setmana, només
//    els propers 90 dies. La resta va per llegir: el programa i l'hora bona són al text o al cartell.
//    Bloqueja el servidor de staging: la baixa el portàtil (`--baixa turisme`) i la hi envia.
//  - Puigcerdà: el programa del mes, un sol text amb una capçalera per dia.
//  - Pànxing: l'agenda del mes de la revista comarcal, en text. És on surten els actes de Ger.
//  - Sis ajuntaments amb Plone (iCal) i set amb la web de la Diputació de Girona, que barregen actes i
//    avisos. Aquestes set són al mateix servidor, que talla si rep moltes peticions seguides: d'una en
//    una.
//  - Notícies dels ajuntaments que n'hi publiquen i del Consell Comarcal.
//  - Generalitat, Pirineja i Surt de Casa.
//
// Sense font pròpia: Llívia (la web bloqueja les peticions automàtiques) i Meranges (enllaça
// cerdanya.org). Femturisme bloqueja el servidor i no hi afegeix res.

import type { Acte } from './agenda-aparella'
import {
  baixaPlone,
  esActe,
  esRecinte,
  limitaRepetits,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import { baixaPanxing, baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaDiputacioGirona,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  NAVEGADOR,
  nomAjuntament,
  textPla,
} from './agenda-connectors'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesPlone,
  perLlegir,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesProperes, endema, horariEnCatala, type DataText } from './dates-catala'
import {
  llocCerdanya,
  municipiCerdanya,
  municipiDelText,
  NOMS,
  pobleCerdanya,
} from './pobles-cerdanya'

const CODI = 'cerdanya'
const FONT = `agenda-${CODI}`
const PUIGCERDA = '171411'

// El nom de cada un és també el de la seva font.
const AMB_PLONE: Record<string, MunicipiPlone> = {
  bellver: { codi: '250518', nom: 'Bellver de Cerdanya', base: 'https://www.bellver.org' },
  lles: { codi: '251272', nom: 'Lles de Cerdanya', base: 'https://lles.ddl.net' },
  montella: {
    codi: '251399',
    nom: 'Montellà i Martinet',
    base: 'https://www.montellamartinet.cat',
  },
  prats: { codi: '251752', nom: 'Prats i Sansor', base: 'https://pratssansor.ddl.net' },
  prullans: { codi: '251790', nom: 'Prullans', base: 'https://prullans.ddl.net' },
  riu: { codi: '259139', nom: 'Riu de Cerdanya', base: 'https://www.riucerdanya.cat' },
}
const AMB_DIPUTACIO: Record<string, MunicipiPlone & { cami?: string }> = {
  alp: { codi: '170062', nom: 'Alp', base: 'https://alp2500.cat', cami: '/category/agenda/' },
  bolvir: { codi: '170242', nom: 'Bolvir', base: 'https://bolvir.cat' },
  das: { codi: '170617', nom: 'Das', base: 'https://das.cat' },
  fontanals: { codi: '170694', nom: 'Fontanals de Cerdanya', base: 'https://fontanals.cat' },
  ger: { codi: '170789', nom: 'Ger', base: 'https://ajger.cat' },
  guils: { codi: '170828', nom: 'Guils de Cerdanya', base: 'https://guils.cat' },
  isovol: { codi: '170849', nom: 'Isòvol', base: 'https://isovol.cat' },
  urus: { codi: '172060', nom: 'Urús', base: 'https://urus.cat' },
}

// --------------------------------------------------------------------------
// cerdanya.org. Una repetició porta la data al final de l'identificador.

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const desconeguts = new Set<string>()
  const actes = await baixaTribe(
    {
      base: 'https://cerdanya.org',
      font: `${FONT}-comarcal`,
      fontNom: 'Turisme Cerdanya',
      municipi: ({ city }, organitzador) => {
        const codi = municipiCerdanya(city ?? '') ?? municipiDelText(organitzador)
        if (!codi && city) desconeguts.add(city)
        return codi
      },
    },
    avui
  )
  if (desconeguts.size) console.log(`  · cerdanya.org, pobles nous: ${[...desconeguts].join(', ')}`)
  return limitaRepetits(actes, avui).map(
    (a): Acte => (/^tec-\d+$/.test(a.fontId) ? perLlegir(a) : { ...a, cartell: null, text: null })
  )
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

async function baixaPuigcerda(avui: string): Promise<Acte[]> {
  const html = await baixaText(PROGRAMA, NAVEGADOR)
  const resultats: Acte[] = []
  const vistos = new Map<string, number>()
  let dates: DataText[] = []
  let anterior: Acte[] = []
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
        font: `${FONT}-puigcerda`,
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
// Diputació de Girona: cada web espera que acabi l'anterior.

let torn: Promise<unknown> = Promise.resolve()
function enCua<T>(baixa: () => Promise<T>): Promise<T> {
  const resultat = torn.then(baixa)
  torn = resultat.catch(() => {})
  return resultat
}

// --------------------------------------------------------------------------

// Lles i Prullans no en publiquen des del 2021.
const NOTICIES: WebNoticies[] = [
  ...[AMB_PLONE.bellver!, AMB_PLONE.montella!, AMB_PLONE.prats!, AMB_PLONE.riu!].map(
    ({ codi, nom, base }) => ({
      codi,
      fontNom: nomAjuntament(nom),
      baixa: () => noticiesPlone(base),
    })
  ),
  {
    codi: 'consell',
    fontNom: 'Consell Comarcal de la Cerdanya',
    baixa: (des) => entradesWordPress('https://cerdanya.cat', 'posts', des),
  },
]

export const CERDANYA: Comarca = {
  codi: CODI,
  fonts: [
    ['turisme', baixaTurisme],
    ['puigcerda', baixaPuigcerda],
    [
      'panxing',
      (avui) =>
        baixaPanxing({
          font: `${FONT}-panxing`,
          avui,
          municipiDe: municipiCerdanya,
          municipiDelText,
          comarca: CODI,
          noms: NOMS,
        }),
    ],
    ...Object.entries(AMB_PLONE).map(([nom, municipi]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const actes = await baixaPlone(municipi, `${FONT}-${nom}`)
        return actes.filter(esActe).map((a) =>
          perLlegir({
            ...a,
            dataFi: a.repetitFins ?? a.dataFi,
            fontNom: nomAjuntament(municipi.nom),
          })
        )
      },
    ]),
    ...Object.entries(AMB_DIPUTACIO).map(([nom, municipi]): Comarca['fonts'][number] => [
      nom,
      async (avui) => {
        const actes = await enCua(() =>
          baixaDiputacioGirona(municipi, `${FONT}-${nom}`, avui, municipi.cami)
        )
        return actes.filter(esActe).map(perLlegir)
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
          municipiDe: municipiCerdanya,
          edicio: 'pirineus',
        })
        return actes.map(perLlegir)
      },
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleCerdanya,
  municipiDe: municipiCerdanya,
  llocDe: llocCerdanya,
  // «Festa de Cap d'Any a Bellver de Cerdanya».
  enCatala: (titol) =>
    normalitza(titol)
      .replace(/ (?:a|de) (?:alp|bellver|bolvir|llivia|martinet|puigcerda)(?: de cerdanya)?\b/g, '')
      .trim(),
  // Allotjaments i curses d'empresa que cerdanya.org anuncia com un acte més.
  privats: /\btipis cerdanya\b|\balpinum\b/i,
}
