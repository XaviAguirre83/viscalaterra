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

function normalitza(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’·]/g, '').toLowerCase()
}

const PARAULES_CLAU: Record<string, string[]> = {
  // activitats
  benestar: ['ioga', 'yoga', 'meditacio', 'mindfulness', 'benestar'],
  curs: ['curs de', 'curset'],
  formacio: ['classes de', 'formacio'],
  taller: ['taller'],

  // cultura-popular
  'acte-religios': ['missa', 'misa', 'processo', 'patrona', 'patro', 'pessebre', 'via crucis'],
  'ball-bastons': ['ball de bastons', 'bastoners'],
  sardanes: ['sardana'],
  correfoc: ['correfoc'],
  festa: ['festa major', 'hesta major', 'hesta de cap dan', 'aplec', 'revetlla', 'festa popular'],
  'focs-artificials': ['focs artificials', 'focs dartifici', 'castell de focs'],
  trabucaires: ['trabucaires', 'trabuc'],
  'trobada-castellera': ['castellera', 'castellers'],
  'trobada-gegants': ['gegants', 'geganters', 'capgrossos'],

  // divulgacio
  exposicio: ['exposicio'],
  'visita-guiada': ['visita guiada', 'visita teatralitzada', 'visita comentada'],
  xerrada: [
    'xerrada',
    'conferencia',
    'jornades de',
    'taula rodona',
    'presentacio del llibre',
    'club de lectura',
    'grup de lectura',
    'aula dextensio',
  ],

  // esports
  'caminada-popular': ['caminada'],
  'cursa-popular': ['cursa popular', 'cursa de', 'marxa popular'],
  partit: ['partit de futbol', 'partit de basquet'],
  'patinatge-gel': ['patinatge sobre gel', 'pista de gel'],
  torneig: ['torneig', 'concurs', 'competicio'],
  'torneig-escacs': ['escacs'],

  // fires-mercats
  'fira-artesania': ['fira dartesania', 'mercat artesa'],
  'fira-nadal': ['fira de nadal', 'mercat de nadal'],
  'fira-gastronomica': ['fira gastronomica', 'mostra gastronomica'],
  'fira-medieval': ['fira medieval'],
  'mercat-setmanal': ['mercat setmanal'],

  // espectacles
  ball: ['ball popular', 'havaneres', 'silent disco'],
  cinema: ['cinema', 'cine', 'documental', 'docs del mes', 'pellicula', 'curtmetratge'],
  'cinema-fresca': ['cinema a la fresca'],
  concert: ['concert', 'jazz'],
  dansa: ['dansa'],
  performance: ['performance', 'installacio'],
  teatre: ['teatre', 'obra de teatre'],

  // nens
  'animacio-infantil': [
    'animacio infantil',
    'activitats infantils',
    'casal destiu',
    'casal dhivern',
    'casalet',
    'casal de nadal',
    'tronca de nadal',
    'fer cagar la tronca',
  ],
  circ: ['circ'],
  contacontes: ['contacontes'],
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
  'paellada-popular': ['paellada'],
  'trobada-social': ['trobada social'],
  xocolatada: ['xocolatada'],
}

// Un pessebre és alhora «exposicio» i «acte-religios» (convenció documentada
// a categories.ts): si detectem 'pessebre' per acte-religios, hi afegim
// també exposicio, perquè un pessebre és sempre una peça exposada.
const IMPLICACIONS: Record<string, string[]> = {
  pessebre: ['exposicio'],
}

// Amb límit a l'inici de paraula: sense això, 'curs' cacaria dins 'concurs'.
// Sense límit al final perquè hi encaixin els plurals ('concert' dins
// 'concerts'), tret de les paraules curtes que són l'inici d'una altra
// ('missa'/'missatge', 'patro'/'patronat'): aquestes, senceres (o en plural).
const SENCERES = new Set(['missa', 'misa', 'cine', 'patro', 'patrona', 'circ'])

// «la formació» sol ser un grup musical («Concert de la formació…»), no un curs.
const SENSE_DAVANT: Record<string, string> = { formacio: 'la ' }

function conteParaula(text: string, paraula: string): boolean {
  const escapada = paraula.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const davant = SENSE_DAVANT[paraula]
  const abans = davant ? `(?<!\\b${davant})` : ''
  const final = SENCERES.has(paraula) ? 's?\\b' : ''
  return new RegExp(`\\b${abans}${escapada}${final}`).test(text)
}

interface ClientMinim {
  query(text: string, params: unknown[]): Promise<unknown>
}

// No esborra mai subtemes ja desats (p. ex. si algú n'afegeix un a mà): només
// hi afegeix els que falten.
export async function desaSubtemes(
  client: ClientMinim,
  esdevenimentId: number,
  codis: string[]
): Promise<void> {
  for (const codi of codis) {
    await client.query(
      `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
       VALUES ($1, $2)
       ON CONFLICT (esdeveniment_id, subtema_codi) DO NOTHING`,
      [esdevenimentId, codi]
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
  return [...trobats]
}
