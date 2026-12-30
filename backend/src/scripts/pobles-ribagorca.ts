// Pobles de l'Alta Ribagorça i a quin municipi són (nomenclàtor oficial). El primer de cada llista és
// el que dona nom al municipi. No hi són els noms que també volen dir una altra cosa («Iran», «les
// Bordes»).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '250432':
    "Vall de Boí,Boí Taüll,Barruera,Boí,Taüll,Pla de l'Ermita,Erill la Vall,Durro,Cardet,Cóll,Saraís,Caldes de Boí",
  '251734':
    "Pont de Suert,Llesp,Malpàs,Gotarta,Viu de Llevata,Sarroqueta,Corroncui,Casòs,Castilló de Tor,Irgo,Castellàs,Igüerri,Abella d'Adons,Beguda d'Adons,Adons,Erta,Ventolà,Perves,Pinyana,Peranera,Erillcastell,Esperan,Viuet",
  '252458': 'Vilaller,Senet',
}

// Recintes que només hi ha en un poble.
const ES_A: Record<string, string> = {
  'Espai Joan Perelada': 'Barruera',
  'Cinema Ribagorçana': 'Pont de Suert',
  'Centre de Fauna': 'Pont de Suert',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A, noPobles: ['Vall de Boí'] })
export const municipiRibagorca = pobles.municipiDe
export const municipiDelText = pobles.municipiDelText
export const pobleRibagorca = pobles.pobleDe
export const llocRibagorca = llocAmbPoble(POBLES)
