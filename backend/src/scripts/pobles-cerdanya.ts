// Pobles de la Cerdanya i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el
// que dona nom al municipi.

import { lectorDePobles, llocAmbPoble, pobleExacte } from './agenda-comu'

const POBLES: Record<string, string> = {
  '170062': 'Alp,Masella,la Molina',
  '170242': 'Bolvir,Bolvir de Cerdanya,Talltorta',
  '170617': 'Das,Mosoll,Sanavastre,Tartera',
  '170694':
    "Fontanals de Cerdanya,Fontanals,Queixans,Escadarcs,Estoll,les Pereres,Soriguerola,Urtx,el Vilar d'Urtx",
  '170789': 'Ger,Gréixer,Mas de Sallent,Molí de Ger,Niula',
  '170828': "Guils de Cerdanya,Guils,Saneja,Sant Martí d'Aravó,Sant Martí de Cerdanya",
  '170849': 'Isòvol,Olopte',
  '170947': 'Llívia,Cereja,Gorguja',
  '170998': 'Meranges,Girul',
  '171411': 'Puigcerdà,Deuloféu,la Guingueta,Rigolisa,Ventajola,Vilallobent',
  '172060': 'Urús',
  '250518':
    'Bellver de Cerdanya,Bellver,Baltarga,Beders,Coborriu,Cortàs,Éller,Nèfol,Ordèn,Riu de Santa Maria,Sant Martí dels Castells,Santa Eugènia de Nerellà,Santa Magdalena,Talló,Talltendre',
  '251272': 'Lles de Cerdanya,Lles,Arànser,Músser,Travesseres,Viliella',
  '251399': 'Montellà i Martinet,Montellà,Martinet,Béixec,Víllec',
  '251752': 'Prats i Sansor,Prats de Cerdanya,Sansor',
  '251790': "Prullans,Ambret,Ardòvol,Casa d'Orèn,Narvils,Satanut",
  '259139': 'Riu de Cerdanya',
}

// Noms que en un text també volen dir una altra cosa («Pi», «All», «Prats»): només valen quan són
// l'únic que hi ha en un camp propi.
const NOMES_SOLS: Record<string, string> = {
  '170789': 'Saga',
  '170849': 'All',
  '171411': 'Age',
  '250518': 'Bor,Nas,Olià,Pedra,Pi,Vilella',
  '251399': 'Estana',
  '251752': 'Prats',
  '251790': 'el Tarter',
  '259139': 'Riu',
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const recintes = (noms: string, poble: string) =>
  Object.fromEntries(noms.split(',').map((nom) => [nom, poble]))
const ES_A: Record<string, string> = {
  Bellver: 'Bellver de Cerdanya',
  'Bolvir de Cerdanya': 'Bolvir',
  Guils: 'Guils de Cerdanya',
  Lles: 'Lles de Cerdanya',
  'Santa Maria de Talló': 'Talló',
  "Santa Maria d'All": 'All',
  ...recintes('Cal Fanxico', 'Bolvir'),
  ...recintes('Escoles Velles', 'Bellver de Cerdanya'),
  ...recintes(
    'Museu Cerdà,Casino Ceretà,Biblioteca Comtat de Cerdanya,Arxiu Comarcal de la Cerdanya,Campanar de Santa Maria',
    'Puigcerdà'
  ),
}

// Municipis que no són cap poble: no diuen on es fa l'acte.
const NO_POBLES = ['Fontanals de Cerdanya', 'Fontanals', 'Montellà i Martinet', 'Prats i Sansor']

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A, noPobles: NO_POBLES })
const sols = pobleExacte(NOMES_SOLS)
export const municipiCerdanya = (poble: string) => pobles.municipiDe(poble) ?? sols(poble)
export const municipiDelText = pobles.municipiDelText
export const pobleCerdanya = pobles.pobleDe
export const llocCerdanya = llocAmbPoble(POBLES)
// Codi de municipi → el seu nom.
export const NOMS = Object.fromEntries(
  Object.entries(POBLES).map(([codi, noms]) => [codi, noms.split(',')[0]!])
)
