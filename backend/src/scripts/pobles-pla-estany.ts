// Pobles del Pla de l'Estany i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el
// que dona nom al municipi. No hi són els que també volen dir una altra cosa («Casals», «Corts»,
// «Olives», «Orfes», «Sords», «els Pins», «Mata», «les Pedreres», «el Portell», «Lió») ni els veïnats
// d'Esponellà, que porten noms de persona.

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '170157': 'Banyoles,el Mas Usall,Puigpalter de Baix,Puigpalter de Dalt',
  '170353': 'Camós,Santa Maria de Camós,Sant Vicenç de Camós',
  '170561':
    'Cornellà del Terri,Borgonyà,Pont-xetmar,Pujals dels Cavallers,Pujals dels Pagesos,Ravós del Terri,Santa Llogaia del Terri,Sant Andreu del Terri',
  '170583': 'Crespià,Can Llavanera,Pedrinyà,Pompià',
  '170656': 'Esponellà,Centenys,Vilert',
  '170715': 'Fontcoberta,Figueroles,Melianta,Vilavenut',
  '171236': 'Palol de Revardit,Riudellots de la Creu,Sant Martí de la Mota',
  '171371': 'Porqueres,Miànigues,Pujarnol,Usall',
  '171740': 'Sant Miquel de Campmajor,Briolf,Falgons,Sant Martí de Campmajor,Ventatjol',
  '171903': "Serinyà,Baió,Bosquerós,la Cellera d'Amont",
  '172180':
    "Vilademuls,Galliners,Ollers,Parets d'Empordà,Sant Esteve de Guialbes,Sant Marçal de Quarantella,Terradelles,Vilademí,Vilafreser,Vilamarí",
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const ES_A: Record<string, string> = {
  Cornellà: 'Cornellà del Terri',
  Palol: 'Palol de Revardit',
  Campmajor: 'Sant Miquel de Campmajor',
  Guialbes: 'Sant Esteve de Guialbes',
  'Museu Darder': 'Banyoles',
  'Monestir de Sant Esteve': 'Banyoles',
  'Pavelló de la Draga': 'Banyoles',
  'Parc Neolític': 'Banyoles',
  "Factoria d'Arts Escèniques": 'Banyoles',
  'Can Xerric': 'Serinyà',
  Vilauba: 'Camós',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomPlaEstany = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiPlaEstany = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const poblePlaEstany = pobles.pobleDe
export const municipiDelText = pobles.municipiDelText
export const llocPlaEstany = llocAmbPoble(POBLES)
