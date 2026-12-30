// Pobles del Baix Camp i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que
// dona nom al municipi. No hi són els que es repeteixen («el Pinar», «Castellmoster») ni els que podrien
// ser qualsevol cosa («Sant Antoni», «el Puig», «Portugal»).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '430038': "l'Albiol,Bonretorn,les Masies Catalanes",
  '430075': "l'Aleixar",
  '430094': "Alforja,les Barqueres,els Garrigots,Mas de l'Aleu,els Servians",
  '430115': 'Almoster,el Picarany,los Pontarrons',
  '430154': 'Arbolí',
  '430173': "l'Argentera",
  '430311': 'les Borges del Camp',
  '430332': 'Botarell',
  '430385': "Cambrils,l'Ardiaca,Mas d'en Bosc,Parc de Samà,Vilafortuny",
  '430398': 'Capafonts',
  '430424': 'Castellvell del Camp,les Arboceres',
  '430458': 'Colldejou',
  '430537': 'Duesaigües',
  '430574': 'la Febró',
  '430810': 'Maspujols',
  '430884': 'Montbrió del Camp',
  '430923': 'Mont-roig del Camp,Miami Platja,les Pobles',
  '431166': 'Prades',
  '431188': 'Pratdip,les Planes del Rei',
  '431233': 'Reus',
  '431270': 'Riudecanyes,Montclar',
  '431286': 'Riudecols,les Irles,les Voltes',
  '431299': 'Riudoms',
  '431457': 'la Selva del Camp,Paretdelgada',
  '431628':
    "Vandellòs i l'Hospitalet de l'Infant,Vandellòs,l'Hospitalet de l'Infant,l'Almadrava,Masboquera,Masriudoms",
  '431671': "Vilanova d'Escornalbou,l'Arbocet",
  '431690': 'Vilaplana',
  '431785': 'Vinyols i els Arcs',
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const recintes = (noms: string, poble: string) =>
  Object.fromEntries(noms.split(',').map((nom) => [nom, poble]))
const ES_A: Record<string, string> = {
  Castellvell: 'Castellvell del Camp',
  Montbrió: 'Montbrió del Camp',
  'Mont-roig': 'Mont-roig del Camp',
  Miami: 'Miami Platja',
  Vinyols: 'Vinyols i els Arcs',
  "l'Hospitalet": "l'Hospitalet de l'Infant",
  ...recintes(
    'Teatre Bartrina,Teatre Fortuny,Sala Santa Llúcia,Orfeó Reusenc,Lo Submarino,Cal Massó,' +
      'Fira Reus,Gaudí Centre,Mercat del Carrilet',
    'Reus'
  ),
  ...recintes('Casal Riudomenc', 'Riudoms'),
  ...recintes('Mas Miró', 'Mont-roig del Camp'),
  ...recintes('Platja Cristall', 'Miami Platja'),
}

const pobles = lectorDePobles({
  pobles: POBLES,
  esA: ES_A,
  noPobles: ["Vandellòs i l'Hospitalet de l'Infant"],
})
export const municipiBaixCamp = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelText = pobles.municipiDelText
export const pobleBaixCamp = pobles.pobleDe
export const llocBaixCamp = llocAmbPoble(POBLES)
