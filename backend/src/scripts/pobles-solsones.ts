// Pobles del Solsonès i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que
// dona nom al municipi. No hi són els que també volen dir una altra cosa («la Pedra», «la Selva», «el
// Racó», «Su», «Claret») ni els que fora de la comarca són més coneguts (Sallent, Valls, Prades, Santa
// Susanna, la Valldan).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '250557': 'Biosca,Lloberola',
  '250642': 'Castellar de la Ribera,Ceuró',
  '250753': 'Clariana de Cardener,Hortoneda,Sant Just i Joval,Sant Ponç',
  '251116': 'Guixers,Castelltort,la Corriu,Montcalb,Sisquer,Vilamantells',
  '251240': 'Lladurs,Montpol,el Pla dels Roures,Terrassola,Timoneda',
  '251291': 'Llobera,Peracamps,Torredenegó',
  '251364': 'la Molsosa,Enfesta',
  '251462': 'Navès,Besora,Busa,les Cases de Posada,Linya,Pegueroles,Tentellatge,la Valldora',
  '251484': 'Odèn,Cambrils,Canalda,Llinars,el Montnou,la Móra Comdal,el Sàlzer',
  '251517': 'Olius,Castellvell,el Pi de Sant Just',
  '251636': 'la Coma i la Pedra,la Coma,el Port del Comte',
  '251667': 'Pinell de Solsonès,Madrona,Miravé,Sant Climenç',
  '251673': "Pinós,Ardèvol,les Cases de Matamargó,Sant Just d'Ardèvol,Vallmanya",
  '251863': 'Riner,Freixinet,el Miracle',
  '251930': 'Sant Llorenç de Morunys',
  '252075': 'Solsona',
  '252234': "Torà,l'Aguda,Cellers,Fontanet,Llanera,Sant Serni,Vallferosa",
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  'Sant Llorenç': 'Sant Llorenç de Morunys',
  'Port del Comte': 'el Port del Comte',
  Matamargó: 'les Cases de Matamargó',
  Pinell: 'Pinell de Solsonès',
  Clariana: 'Clariana de Cardener',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomSolsones = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiSolsones = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const pobleSolsones = pobles.pobleDe
export const llocSolsones = llocAmbPoble(POBLES)
