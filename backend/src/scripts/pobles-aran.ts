// Pobles de la Val d'Aran i a quin municipi són, segons el nomenclàtor d'entitats de població
// (Dades Obertes, tssr-jqsj), més Baqueira, Beret i Montgarri (Naut Aran) i la Bassa d'Oles, on
// també es fan actes. Era Bordeta (Arres i Vilamòs) i Pontaut (Bausen i Canejan) són de dos
// municipis i no hi són.

import { normalitza, pobleExacte } from './agenda-comu'

const POBLES: Record<string, string> = {
  '252430':
    'Vielha e Mijaran,Vielha,Mijaran,Arròs,Aubert,Betlan,Betren,Casarilh,Casau,Escunhau,Gausac,Gausach,Mont,Montcorbau,Vila,Vilac,Bassa d’Oles',
  '250254': 'Naut Aran,Salardú,Arties,Bagergue,Baqueira,Beret,Garòs,Gessa,Montgarri,Tredòs,Unha',
  '250576': 'Es Bòrdes,Arró,Begòs,Benòs',
  '250450': 'Bausen,Pònt de Rei',
  '250313': 'Arres,Arres de Jos,Arres de Sus',
  '250595': 'Bossòst',
  '250637':
    'Canejan,Sant Joan de Toran,Toran,Bordius,Campespin,Cassenhau,Porcingles,Era Mòla,Moron,Pradet',
  '251214': 'Les',
  '252477': 'Vilamòs',
}
export const municipiAran = pobleExacte(POBLES)

// Recintes d'un sol poble, per quan el text no el diu («12:30 h. Glèisa Era Purificacion.»).
const RECINTES: Record<string, string> = {
  'era purificacion': 'Bossòst',
  'espaci actiu': 'Bossòst',
  audiovisuau: 'Vielha',
  'palai de geu': 'Vielha',
  'palai desports': 'Vielha',
  'passeig dera libertat': 'Vielha',
  'placa daran': 'Vielha',
  'sant miqueu': 'Vielha',
  'parc des ossi': 'Arties',
  'placa urtau': 'Arties',
  matacabos: 'Les',
  'museu dera nheu': 'Unha',
  'espai chin': 'Betren',
}

// Noms que també són paraules corrents o cognoms: només compten al final d'una frase.
const AMBIGUS = new Set(['les', 'mont', 'vila', 'moron', 'pradet', 'arres', 'beret', 'era mola'])

const pla = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '')
// De més llarg a més curt: «Vielha e Mijaran» abans que «Vielha».
const NOMS = Object.values(POBLES)
  .flatMap((noms) => noms.split(','))
  .sort((a, b) => b.length - a.length)
const alternatives = (noms: string[]) => noms.map((n) => pla(n)).join('|')
const segurs = NOMS.filter((n) => !AMBIGUS.has(normalitza(n)))

const EN_MAJUSCULES = new RegExp(
  `(?<![\\p{L}'’])(?:(?:${alternatives(segurs).toUpperCase()})(?!\\p{L})|(?:${alternatives(NOMS).toUpperCase()})(?=\\s*(?:$|[.,;)/]|\\p{Lu}\\p{Ll})))`,
  'gu'
)
const AL_FINAL = new RegExp(
  `(?:(?:^|, |[-–] |\\b(?:de|en|a) |\\bd['’])(${alternatives(NOMS)})|` +
    `(?<= )(${alternatives(segurs)}))[.\\s]*$`,
  'iu'
)

// El poble on es fa l'acte: el darrer que hi ha en majúscules («Aubèrja Matacabòs. LES»), el
// del final («Ludotèca d'Arties») o el del recinte.
export function pobleAran(text: string): string | null {
  // «Baqueira Beret» és l'estació d'esquí: els actes hi són a Baqueira.
  const net = pla(text).replace(/(\bbaqueira) ?\/? ?beret\b/gi, '$1')
  const final = AL_FINAL.exec(net)
  const trobat = [...net.matchAll(EN_MAJUSCULES)].at(-1)?.[0] ?? final?.[1] ?? final?.[2]
  const nom = NOMS.find((n) => trobat && normalitza(n) === normalitza(trobat))
  if (nom) return nom
  const dit = normalitza(text)
  return Object.entries(RECINTES).find(([recinte]) => dit.includes(recinte))?.[1] ?? null
}

// «SANT SILVESTRE – BOSSÒST» → «SANT SILVESTRE»: el poble va en un camp propi.
export function sensePoble(titol: string): string {
  const [, abans = '', darrer = ''] = /^(.+?)\s*(?:[-–]|\. )\s*([^-–.]+)$/.exec(titol) ?? []
  return darrer && municipiAran(darrer) ? abans : titol
}

const NOMS_DE_MUNICIPI = new Set(Object.values(POBLES).map((noms) => noms.split(',')[0]))

// On es fa l'acte: el recinte i, si no és el que dona nom al municipi, el poble («Sala Sociau,
// Gessa»).
export function llocAran(recinte: string | null, poble: string | null): string | null {
  if (!poble || NOMS_DE_MUNICIPI.has(poble)) return recinte
  if (!recinte) return poble
  return normalitza(recinte).endsWith(normalitza(poble)) ? recinte : `${recinte}, ${poble}`
}
