// Pobles del Ripollès i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que
// dona nom al municipi. No hi són els que es repeteixen («el Riberal», «Baga Amunt») ni els que podrien
// ser qualsevol cosa («el Puig», «la Farga», «Sant Antoni»).

import { lectorDePobles, llocAmbPoble, pobleExacte } from './agenda-comu'

const POBLES: Record<string, string> = {
  '170366': 'Campdevànol,Sant Llorenç de Campdevànol',
  '170372': 'Campelles,el Baell',
  '170391': 'Camprodon,Beget,Creixenturri,Rocabruna,Salarça',
  '170433': 'Queralbs,Fustanyà,Vall de Núria,Vilamanya',
  '170806': 'Gombrèn,Aranyonet,Montgrony',
  '170911': 'Llanars,Espinalba,Feitús',
  '170963': 'les Llosses,la Farga de Bebié,Palmerola,Viladonja',
  '171077': 'Molló,Espinavell,Fabert,Ginestosa',
  '171122': 'Ogassa,Sant Martí de Surroca,Sant Martí d’Ogassa,Surroca',
  '171254': 'Pardines',
  '171349': 'Planoles,Planès',
  '171450': 'Ribes de Freser,Bruguera,Ribesaltes,Ventolà',
  '171479': 'Ripoll,Llaés,Rocafiguera',
  '171674': 'Sant Joan de les Abadesses',
  '171707': 'Vallfogona de Ripollès',
  '171772': 'Sant Pau de Segúries,la Ral',
  '171925': 'Setcases,Vallter',
  '172018': 'Toses,Dòrria,Fornells de la Muntanya',
  '172240': 'Vilallonga de Ter,Tregurà,Tregurà de Baix,Tregurà de Dalt',
}

// Noms que en un text també volen dir una altra cosa («Núria», «neva», «Freixenet») o un altre poble
// de Catalunya: només valen quan són l'únic que hi ha en un camp propi.
const NOMES_SOLS: Record<string, string> = {
  '170391': 'Bolòs,Freixenet',
  '170433': 'Núria',
  '171450': 'Batet,Ribes',
  '171707': 'Vallfogona',
  '172018': 'Nevà',
  '172240': 'Vilallonga',
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const recintes = (noms: string, poble: string) =>
  Object.fromEntries(noms.split(',').map((nom) => [nom, poble]))
const ES_A: Record<string, string> = {
  'Santuari de Núria': 'Vall de Núria',
  'Vallter 2000': 'Vallter',
  'Ull de Ter': 'Vallter',
  ...recintes('Museu Etnogràfic,Cinema Comtal,Pavelló Avellaneda', 'Ripoll'),
  ...recintes("Palau de l'Abadia,Espai Art l'Abadia,Espai Art60", 'Sant Joan de les Abadesses'),
  ...recintes('Casal Camprodoní,Pavelló Vell', 'Camprodon'),
  ...recintes('Sala Diagonal', 'Campdevànol'),
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
const sols = pobleExacte(NOMES_SOLS)
export const municipiRipolles = (poble: string) => pobles.municipiDe(poble) ?? sols(poble)
export const municipiDelText = pobles.municipiDelText
export const pobleRipolles = pobles.pobleDe
export const llocRipolles = llocAmbPoble(POBLES)
