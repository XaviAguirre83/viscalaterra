// Pobles del Bages i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que dona
// nom al municipi. En falten els que són noms de persona o paraules corrents («Camps», «el Castell»,
// «l'Estació», «Sant Pau», «Salo») i els que hi ha a dos llocs (Boades).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080023': 'Aguilar de Segarra,les Coromines',
  '080109': 'Artés,Vista del Pirineu',
  '080121': "Avinyó,Horta d'Avinyó,Santa Eugènia de Relat,la Vall d'Urbisol",
  '080180': 'Balsareny,la Rabeia,Vilafruns',
  '080386': 'Callús,Antius,Can Cavaller,el Cortès,els Manxons,Viladelleva',
  '080478': 'Cardona,la Coromina',
  '080538':
    'Castellbell i el Vilar,els Abadals,Can Serra i Pedró,Molí Alzina,Pla de les Botges,Pla de les Roques,Raval del Clot,Raval del Ferran,Raval del Jordi,Raval del Teixidor,Solei del Barraquer,la Vall de Montserrat',
  '080594': 'Castellfollit del Boix,Grevalosa,Maians',
  '080615': 'Castellgalí,Mas Planoi,Mas Planoi IV,la Torre del Breny',
  '080620': 'Castellnou de Bages,Argençola,les Pinedes de Castellnou,el Serrat de Castellnou',
  '080847': 'Fonollosa,Canet de Fals,Fals',
  '080902': 'Gaià',
  '080983':
    "Sant Salvador de Guardiola,Carrer de Dalt i Ca l'Esteve,Coll d'Arboç,Raval del Parrot,Raval del Sellerès,Salelles,Set-rengs",
  '081136':
    "Manresa,el Camí del Suanya,els Comtals,les Ferreres,Mas d'en Pla,Mas d'en Roca,Mas Terrós,la Plana del Pont Nou,Viladordis,el Xup",
  '081271': 'Monistrol de Montserrat,els Bacus,la Colònia Gomis,Monestir de Montserrat,Vilamarics',
  '081398': 'Mura',
  '081402': 'Navarcles,el Galobard,la Planota',
  '081419':
    'Navàs,Castelladral,el Mujal,el Palà de Torroella,Sant Cugat del Racó,Sant Salvador de Torroella,Valldeperes',
  '081786': 'Rajadell,Can Servitge,Monistrolet',
  '081825': 'el Pont de Vilomara i Rocafort,Rocafort,Pont de Vilomara',
  '081918':
    'Sallent,la Botjosa,Cabrianes,Cornet,Sallés de la Serra,Sant Martí i Fucimanya,Sant Ponç,Serraïma,Serra-sanç',
  '081923': 'Santpedor,el Mirador de Montserrat',
  '082129': 'Sant Feliu Sasserra',
  '082135':
    'Sant Fruitós de Bages,les Brucardes,Pineda de Bages,el Pont de Cabrianes,la Rosaleda,Sant Benet de Bages,Torroella de Baix',
  '082188': 'Sant Joan de Vilatorrada,Joncadella,Sant Martí de Torroella',
  '082299': 'Sant Mateu de Bages,Castelltallat,Coaner,Valls de Torroella',
  '082423': 'Marganell,el Casot,la Colònia Puig,Pla de Roldors',
  '082628': 'Sant Vicenç de Castellet,Can Xesc,el Clot del Tufau,Vallhonesta',
  '082747': 'Súria,el Fusteret',
  '082779': 'Talamanca',
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const ES_A: Record<string, string> = {
  'Pont de Vilomara': 'el Pont de Vilomara i Rocafort',
  'Santvicenç de Castellet': 'Sant Vicenç de Castellet',
  Kursaal: 'Manresa',
  'Teatre Conservatori': 'Manresa',
  'Monestir de Montserrat': 'Monistrol de Montserrat',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomBages = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiBages = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelTextBages = pobles.municipiDelText
export const pobleBages = pobles.pobleDe
export const llocBages = llocAmbPoble(POBLES)
export const MUNICIPIS_BAGES = new Set(Object.keys(POBLES))
