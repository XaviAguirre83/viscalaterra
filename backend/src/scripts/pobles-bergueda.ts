// Pobles del Berguedà i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que dona
// nom al municipi. No hi són els que també volen dir una altra cosa («la Plana», «la Molina», «la Guàrdia»,
// «Sant Josep», «els Torrents») ni els que són en dos municipis (Cal Rosal, Llinars, Viladomiu).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080116': 'Avià,Graugés,Obiols',
  '080168': 'Bagà',
  '080229': 'Berga,la Valldan',
  '080240': 'Borredà',
  '080459': 'Capolat',
  '080497': "Casserres,l'Ametlla de Casserres,el Guixaró",
  '080500': 'Castellar del Riu,Espinalbet,Rasos de Peguera',
  '080522': "Castellar de n'Hug",
  '080575': "Castell de l'Areny",
  '080787': "l'Espunyola,Mare de Déu del Bosc",
  '080804': 'Fígols',
  '080924': 'Gironella,Cal Bassacs,Cal Ramons,Viladomiu Nou,Viladomiu Vell',
  '080930': 'Gisclareny',
  '080996': 'Guardiola de Berguedà',
  '081304': 'Montclar',
  '081326': 'Montmajor,Gargallà,Sorba,Sant Feliu de Lluelles,el Pujol de Planès',
  '081424': 'la Nou de Berguedà',
  '081445': 'Olvan',
  '081666': 'la Pobla de Lillet',
  '081751': "Puig-reig,l'Ametlla de Merola,Cal Marçal,Cal Pons,Cal Riera,Cal Vidal",
  '081770': 'la Quar',
  '081884': 'Sagàs',
  '081901': 'Saldes',
  '082166': 'Sant Jaume de Frontanyà',
  '082554': 'Santa Maria de Merlès,Sant Martí de Merlès,Sant Pau de Pinós',
  '082687': 'Cercs,la Rodonella,Sant Corneli,Sant Jordi de Cercs',
  '082938': 'Vallcebre,Sant Julià de Fréixens',
  '082994': 'Vilada',
  '083089': 'Viver i Serrateix,Serrateix,Viver,Sant Joan de Montdarn',
  '089030': 'Sant Julià de Cerdanyola',
  '251001': 'Gósol',
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Guardiola: 'Guardiola de Berguedà',
  'La Nou': 'la Nou de Berguedà',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomBergueda = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiBergueda = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const pobleBergueda = pobles.pobleDe
export const llocBergueda = llocAmbPoble(POBLES)
export const MUNICIPIS_BERGUEDA = new Set(Object.keys(POBLES))
