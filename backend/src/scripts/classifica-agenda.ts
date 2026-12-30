// Classificador per paraules clau del catàleg Què? de l'Agenda
// (frontend/src/data/categories.ts → TEMES_AGENDA). Com que el backend no pot
// importar TS del frontend (paquets npm independents — vegeu
// comprova-cataleg-subtemes.ts), els codis de subtema hi viuen duplicats a
// mà aquí, igual que a la resta d'importadors.
//
// NORMA (22-dic-2026, decisió explícita): tot esdeveniment que entri a
// `esdeveniments` — per qualsevol importador, ara i en el futur — ha de
// passar per `classificaAgenda()` abans de desar-se, i els codis que
// retorni s'han d'inserir a `esdeveniments_subtemes`. Si no en retorna cap,
// es desa igualment sense subtema (millor cap etiqueta que una de forçada),
// però la crida s'ha de fer sempre.
//
// És deliberadament conservador: unes poques paraules clau inequívoques per
// subtema, mai una paraula sola massa genèrica (p. ex. «ball» sol no hi és,
// només «ball popular»/«havaneres»/«silent disco», perquè «ball» apareix en
// massa títols que no ho són). Pot retornar més d'un codi quan l'esdeveniment
// és clarament totes dues coses (p. ex. un pessebre és «exposicio» I
// «acte-religios» — convenció ja documentada a categories.ts).
//
// Si es retoca el catàleg, cal revisar aquests codis a mà:
// `comprova-cataleg-subtemes` encara no mira aquest fitxer.

import { CATALEG_AGENDA } from './cataleg-agenda'

function normalitza(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’·"“”«»]/g, '')
    .toLowerCase()
}

// «Quina» sola també és una pregunta («Quina nit!»): és el joc si en diu de qui, on
// o per a què.
const QUINA = ['quina', 'quines'].flatMap((quina) =>
  ['a', 'al', 'de', 'del', 'pro', 'solidaria', 'solidaries'].map((mot) => `${quina} ${mot}`)
)

// Senceres: «benefici» i «beneficiari» no ho són.
const BENEFICS = ['benefic', 'benefica', 'benefiques', 'solidari', 'solidaria', 'solidaries']

// Reis d'Orient i patges reials: animació infantil (decisió de l'usuari, 29-dic-2026).
// «Reis» sol no hi és: també surt a la missa, al concert o a la fira de Reis.
const REIS = [
  'cavalcada',
  'cavalgada',
  'patge',
  'reis mags',
  'reis dorient',
  'reis de lorient',
  'recollida de cartes',
  'pistes magiques dels reis',
  ...['arribada', 'benvinguda', 'carta', 'cartes', 'rebuda', 'visita'].flatMap((mot) =>
    ['als', 'de', 'dels'].map((article) => `${mot} ${article} reis`)
  ),
  ...['campament', 'carter', 'cartera', 'comitiva', 'emissari', 'encarrec', 'llotja'].flatMap(
    (mot) => [`${mot} reial`, `${mot}s reials`]
  ),
  'missatger reial',
  'missatgers reials',
]

const PARAULES_CLAU: Record<string, string[]> = {
  // activitats
  'acte-benefic': [
    'donacio de sang',
    'donacions de sang',
    'donacio de plasma',
    ...BENEFICS,
    'gran recapte',
    'recapte daliments',
    'recollida daliments',
  ],
  benestar: ['ioga', 'yoga', 'meditacio', 'mindfulness', 'benestar'],
  curs: ['curs de', 'curset'],
  formacio: ['classes de', 'formacio'],
  taller: ['taller'],

  // cultura-popular (el tema sencer: no tenen subtema propi)
  'cultura-popular': ['carnestoltes', 'home dels nassos'],
  'acte-religios': ['missa', 'misa', 'processo', 'patrona', 'patro', 'pessebre', 'via crucis'],
  'ball-bastons': ['ball de bastons', 'bastoners'],
  sardanes: ['sardana'],
  correfoc: ['correfoc'],
  festa: [
    'festa major',
    'hesta major',
    'festa de cap dany',
    'hesta de cap dan',
    'campanades de cap dany',
    'aplec',
    'revetlla',
    'festa popular',
  ],
  'focs-artificials': ['focs artificials', 'focs dartifici', 'castell de focs', 'focs de cap dany'],
  trabucaires: ['trabucaires', 'trabuc'],
  'trobada-castellera': ['castellera', 'castellers'],
  'trobada-gegants': ['gegants', 'geganters', 'gegantera', 'capgrossos'],

  // divulgacio
  exposicio: ['exposicio'],
  'visita-guiada': ['visita guiada', 'visites guiades', 'visita teatralitzada', 'visita comentada'],
  xerrada: [
    'xerrada',
    'conferencia',
    'jornades de',
    'taula rodona',
    'presentacio del llibre',
    'club de lectura',
    'grup de lectura',
    'aula dextensio',
    'aula universitaria',
    'tertulia',
    'club descriptura',
    'club de conversa',
    'grup de conversa',
    'conversa en',
    'converses a la carta',
  ],

  // esports
  'caminada-popular': ['caminada', 'marxa nordica', 'excursio a peu', 'excursions a peu'],
  'cursa-popular': [
    'cursa popular',
    'cursa de',
    'marxa popular',
    'sant silvestre',
    'trail',
    'batega el bac',
    'surroca amunt',
  ],
  'esports-neu': [
    'esqui',
    'esquiad',
    'skimo',
    'marxa beret',
    'sortida a espot esqui',
    'raqueta de neu',
    'raquetes de neu',
    'snowboard',
    'surf de neu',
    'esports de neu',
  ],
  partit: ['partit de futbol', 'partit de basquet'],
  'patinatge-gel': ['patinatge sobre gel', 'pista de gel'],
  torneig: ['torneig', 'concurs', 'competicio'],
  'torneig-escacs': ['escacs'],

  // fires-mercats
  'fires-mercats': ['fira de les 40 hores'],
  'fira-artesania': ['fira dartesania', 'mercat dartesania', 'mercat artesa'],
  'fira-nadal': ['fira de nadal', 'mercat de nadal', 'mercat artesanal de nadal'],
  'fira-gastronomica': ['fira gastronomica', 'mostra gastronomica'],
  'fira-medieval': ['fira medieval'],
  'mercat-setmanal': ['mercat setmanal'],

  // espectacles
  ball: ['ball popular', 'ball de diumenge', 'havaneres', 'silent disco'],
  cinema: [
    'cinema',
    'cine',
    'cineclub',
    'cineforum',
    'documental',
    'docs del mes',
    'pellicula',
    'curtmetratge',
  ],
  'cinema-fresca': ['cinema a la fresca'],
  concert: ['concert', 'jazz', 'orquestra simfonica', 'femap'],
  dansa: ['dansa'],
  performance: ['performance', 'installacio'],
  teatre: ['teatre', 'obra de teatre', 'pastorets', 'estel de natzaret'],

  // nens
  'animacio-infantil': [
    ...REIS,
    'animacio infantil',
    'activitats infantils',
    'casal destiu',
    'casal dhivern',
    'casalet',
    'casal de nadal',
    'parc de nadal',
    'parc infantil de nadal',
    'tronca de nadal',
    'fer cagar la tronca',
    'cagada del tio',
    'caga tio',
    'cagatio',
    'cagar el tio',
    'tio de nadal',
  ],
  circ: ['circ'],
  contacontes: ['contacontes', 'hora del conte', 'contes menuts'],
  'festa-escuma': ['festa de lescuma', 'escuma party'],
  gincana: ['gincana', 'recerca del tresor', 'troba la bola'],
  inflables: ['inflables', 'castell inflable'],
  magia: ['espectacle de magia'],
  pallassos: ['pallassos', 'pallasso'],
  'taller-infantil': ['taller infantil', 'pintacares'],
  'teatre-infantil': ['teatre familiar', 'teatre infantil', 'experiencies teatralitzades'],
  titelles: ['titelles'],

  // social-culinari
  'botifarrada-popular': ['botifarrada'],
  'calcotada-popular': ['calcotada'],
  'cata-olis': ['tast dolis', 'cata dolis'],
  'cata-vermut': ['vermut'],
  'cata-vins': ['cata de vins', 'tast de vins'],
  jocs: [
    'quinto',
    ...QUINA,
    'gran quina',
    'bingo',
    'joc de taula',
    'jocs de taula',
    'jocs gegants',
    'jocs populars',
    'jocs tradicionals',
  ],
  'paellada-popular': ['paellada'],
  rifes: ['rifa', 'rifes', 'tombola', 'sorteig de la panera'],
  'trobada-social': ['trobada social'],
  xocolatada: ['xocolatada'],
}

// Un pessebre és alhora «exposicio» i «acte-religios» (convenció documentada
// a categories.ts): si detectem 'pessebre' per acte-religios, hi afegim
// també exposicio, perquè un pessebre és sempre una peça exposada. Una rifa
// també és un joc.
const IMPLICACIONS: Record<string, string[]> = {
  pessebre: ['exposicio'],
  rifa: ['jocs'],
  rifes: ['jocs'],
  tombola: ['jocs'],
  'sorteig de la panera': ['jocs'],
}

// Només diuen quan és l'acte: compten si el títol no en diu res més concret («Concert
// de Cap d'Any» és un concert; «Quinto de la Nit de Reis», un joc).
const DIADES: Record<string, string> = {
  'cap dany': 'festa',
  'cap dan': 'festa',
  'nit de reis': 'animacio-infantil',
}

// Un acte per a nens o per a tota la família és del tema «Nens i família», a més del que sigui
// («Cinema familiar», «Correfoc infantil»). Una xerrada no: en parla, però és per als pares.
export const PER_A_NENS =
  /\b(infantils?|mainada|nadons|nens i nenes|nenes i nens|familiars?|en familia|tota la familia|(amb|per a) (families|infants|nens))\b/
const PER_ALS_GRANS =
  /\b(xerrada|conferencia|taula rodona|missa|misa|dol infantil|(conciliacio|descans|mediacio|violencia) familiar|constellacions familiars|familiars de)\b/

// Amb límit a l'inici de paraula: sense això, 'curs' cacaria dins 'concurs'.
// Sense límit al final perquè hi encaixin els plurals ('concert' dins
// 'concerts'), tret de les paraules curtes que són l'inici d'una altra
// ('missa'/'missatge', 'patro'/'patronat'): aquestes, senceres (o en plural).
const SENCERES = new Set([
  'missa',
  'misa',
  'cine',
  'patro',
  'patrona',
  'circ',
  'cap dan',
  'trail',
  'esqui',
  ...BENEFICS,
  ...QUINA,
])

// El que no pot anar just davant de la paraula (expressió regular):
//  - «la formació» sol ser un grup musical («Concert de la formació…»), no un curs.
//  - «els quintos» són els nascuts el mateix any, no el joc.
//  - als «jocs gegants» o la «quina dels gegants» no hi ha trobada de gegants.
//  - la missa o l'ermita de Sant Silvestre no són la cursa.
//  - «Espot Esquí» és el nom de l'estació, i a unes pistes també s'hi fan concerts.
const SENSE_DAVANT: Record<string, string> = {
  formacio: 'la ',
  'sant silvestre': '(?:missa|festa|ermita|esglesia|capella)(?: major)? (?:de |a )',
  quinto: '(?:els |dels |(?:festa|sopar|trobada) de )',
  gegants: '(?:jocs |(?:quina|quinto) .*)',
  esqui: '(?:espot|l?estacio|estacions|pistes) ',
}

// «[ld]?»: sense l'apòstrof, l'article queda enganxat («L'hora del conte» és «lhora
// del conte»).
function conteParaula(text: string, paraula: string): boolean {
  const escapada = paraula.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const davant = SENSE_DAVANT[paraula]
  const abans = davant ? `(?<!\\b${davant})` : ''
  const final = SENCERES.has(paraula) ? 's?\\b' : ''
  return new RegExp(`\\b${abans}[ld]?${escapada}${final}`).test(text)
}

interface ClientMinim {
  query(text: string, params: unknown[]): Promise<unknown>
}

// Els d'un tema sencer; cap, si el codi ja és un subtema.
const subtemesDe = (codi: string) =>
  CATALEG_AGENDA.find((t) => t.codi === codi)?.subtemes.map((s) => s.codi) ?? []

// El codi d'un tema sencer només hi va si no hi encaixa cap dels seus subtemes.
const senseTemaSobrer = (codis: string[]) =>
  codis.filter((codi) => !subtemesDe(codi).some((sub) => codis.includes(sub)))

// No esborra mai subtemes ja desats (p. ex. si algú n'afegeix un a mà): només
// hi afegeix els que falten. Un tema sencer no hi va si ja en té algun subtema.
export async function desaSubtemes(
  client: ClientMinim,
  esdevenimentId: number,
  codis: string[]
): Promise<void> {
  for (const codi of codis) {
    await client.query(
      `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
       SELECT $1::int, $2::text WHERE NOT EXISTS (
         SELECT 1 FROM esdeveniments_subtemes
         WHERE esdeveniment_id = $1::int AND subtema_codi = ANY($3::text[]))
       ON CONFLICT (esdeveniment_id, subtema_codi) DO NOTHING`,
      [esdevenimentId, codi, subtemesDe(codi)]
    )
  }
}

export function classificaAgenda(titol: string, contingut?: string): string[] {
  const text = normalitza(`${titol} ${contingut ?? ''}`)
  const trobats = new Set<string>()
  for (const [codi, paraules] of Object.entries(PARAULES_CLAU)) {
    if (paraules.some((p) => conteParaula(text, p))) trobats.add(codi)
  }
  for (const [paraula, implicacions] of Object.entries(IMPLICACIONS)) {
    if (conteParaula(text, paraula)) for (const codi of implicacions) trobats.add(codi)
  }
  if (!trobats.size) {
    for (const [diada, codi] of Object.entries(DIADES)) {
      if (conteParaula(text, diada)) trobats.add(codi)
    }
  }
  if (PER_A_NENS.test(text) && !PER_ALS_GRANS.test(text)) trobats.add('nens')
  return senseTemaSobrer([...trobats])
}

// Les etiquetes del títol amb les de la categoria que hi posa la font, que compten quan el títol
// no diu què és o només en diu el tema. Que és per a nens o famílies ho pot dir sempre («Boom!!
// Un taller explosiu»).
export function ambLaFont(delTitol: string[], deLaFont: string[] = []): string[] {
  const nomesTema = delTitol.every((codi) => subtemesDe(codi).length)
  const bones = nomesTema ? deLaFont : deLaFont.filter((codi) => codi === 'nens')
  return senseTemaSobrer([...new Set([...delTitol, ...bones])])
}
