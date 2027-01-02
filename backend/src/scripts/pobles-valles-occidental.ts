// Pobles del Vallès Occidental i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que
// dona nom al municipi. No hi són les urbanitzacions ni els polígons, ni els noms que es repeteixen en més d'un
// municipi (les Fonts, Can Palet) o que també volen dir una altra cosa (la Salut, Montjuïc, les Planes, Mogoda,
// la Florida, la Coma, l'Eixample, el Castell, Sant Nicolau).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080517': 'Castellar del Vallès,Sant Feliu del Racó',
  '080543': 'Castellbisbal',
  '080879': 'Gallifa',
  '081206': 'Matadepera',
  '081252': 'Montcada i Reixac,Can Cuiàs,Can Sant Joan,Mas Rampinyo,Terra Nostra',
  '081568': 'Palau-solità i Plegamans',
  '081672': 'Polinyà',
  '081799': 'Rellinars',
  '081803': 'Ripollet',
  '081846': 'Rubí',
  '081878': 'Sabadell,Togores',
  '082055': 'Sant Cugat del Vallès,la Floresta,Mira-sol,Valldoreix',
  '082233': 'Sant Llorenç Savall',
  '082384': 'Sant Quirze del Vallès',
  '082520': 'Barberà del Vallès',
  '082606': 'Santa Perpètua de Mogoda,Santiga',
  '082665': 'Cerdanyola del Vallès,Bellaterra',
  '082671': 'Sentmenat',
  '082798': 'Terrassa',
  '082900': 'Ullastrell',
  '082917': 'Vacarisses',
  '083008': 'Viladecavalls',
  '089045': 'Badia del Vallès',
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Barberà: 'Barberà del Vallès',
  Castellar: 'Castellar del Vallès',
  Cerdanyola: 'Cerdanyola del Vallès',
  Montcada: 'Montcada i Reixac',
  'Palau-solità': 'Palau-solità i Plegamans',
  'Sant Cugat': 'Sant Cugat del Vallès',
  'Sant Quirze': 'Sant Quirze del Vallès',
  'Santa Perpètua': 'Santa Perpètua de Mogoda',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomVallesOccidental = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiVallesOccidental = (poble: string) =>
  pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelTextVallesOccidental = pobles.municipiDelText
export const pobleVallesOccidental = pobles.pobleDe
export const llocVallesOccidental = llocAmbPoble(POBLES)
export const MUNICIPIS_VALLES_OCCIDENTAL = new Set(Object.keys(POBLES))
