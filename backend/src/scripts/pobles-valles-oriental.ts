// Pobles del Vallès Oriental i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que
// dona nom al municipi. No hi són les urbanitzacions, ni els noms que es repeteixen en més d'un municipi (el
// Pla, la Serra, Sanata, el Rieral, Can Volard, Can Bosc, Vallserena, Santa Susanna, Sant Feliu, el Pertegàs)
// o que també volen dir una altra cosa (el Coll, Valls, Montnegre, Santa Margarida).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080057': "l'Ametlla del Vallès",
  '080142': 'Aiguafreda',
  '080235': 'Bigues i Riells del Fai,Bigues,Riells del Fai,el Rieral de Bigues',
  '080333': 'Caldes de Montbui',
  '080399': 'Campins',
  '080410': 'Canovelles',
  '080425': 'Cànoves i Samalús,Cànoves,Samalús',
  '080462': 'Cardedeu',
  '080811': 'Fogars de Montclús,la Costa del Montseny,Mosqueroles,Santa Fe de Montseny',
  '080863': "les Franqueses del Vallès,Bellavista,Corró d'Amunt,Corró d'Avall,Llerona,Marata",
  '080885': 'la Garriga',
  '080961': 'Granollers',
  '080977': 'Gualba',
  '081056': 'la Llagosta',
  '081069': 'Llinars del Vallès,Collsabadell',
  '081075': "Lliçà d'Amunt,Palaudàries",
  '081081': 'Lliçà de Vall',
  '081154': 'Martorelles',
  '081249': 'Mollet del Vallès,Gallecs',
  '081347': 'Figaró-Montmany',
  '081350': 'Montmeló',
  '081363': 'Montornès del Vallès,Montornès Nord',
  '081379': 'Montseny',
  '081593': 'Parets del Vallès',
  '081810': 'la Roca del Vallès,Santa Agnès de Malanyanes,la Torreta',
  '081982': "Sant Antoni de Vilamajor,Sant Julià d'Alfou",
  '082021': 'Sant Celoni,la Batllòria,Olzinelles',
  '082074': 'Sant Esteve de Palautordera',
  '082093': 'Sant Fost de Campsentelles',
  '082107': 'Sant Feliu de Codines',
  '082346': 'Sant Pere de Vilamajor',
  '082482': 'Santa Eulàlia de Ronçana',
  '082567': 'Santa Maria de Martorelles',
  '082592': 'Santa Maria de Palautordera',
  '082763': "Tagamanent,l'Avencó",
  '082943': 'Vallgorguina',
  '082969': 'Vallromanes',
  '083067': 'Vilalba Sasserra',
  '089024': 'Vilanova del Vallès,Valldoriolf',
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Mollet: 'Mollet del Vallès',
  Montornès: 'Montornès del Vallès',
  Parets: 'Parets del Vallès',
  Figaró: 'Figaró-Montmany',
  'Les Franqueses': 'les Franqueses del Vallès',
  'Lliçà de Munt': "Lliçà d'Amunt",
}

const pobles = lectorDePobles({
  pobles: POBLES,
  esA: ES_A,
  // El nom oficial porta «del Fai» des del 2022, i moltes fonts encara no.
  prepara: (text) =>
    text.replace(
      /\bBigues([ -])i([ -])Riells\b(?![ -]del[ -]Fai)/gi,
      'Bigues$1i$2Riells$2del$2Fai'
    ),
})
export const nomVallesOriental = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiVallesOriental = (poble: string) =>
  pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelTextVallesOriental = pobles.municipiDelText
export const pobleVallesOriental = pobles.pobleDe
export const llocVallesOriental = llocAmbPoble(POBLES)
export const MUNICIPIS_VALLES_ORIENTAL = new Set(Object.keys(POBLES))
