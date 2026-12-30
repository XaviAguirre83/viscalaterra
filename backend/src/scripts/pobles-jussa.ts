// Pobles del Pallars Jussà i a quin municipi són (Idescat, 2025). El primer de cada llista és el que
// dona nom al municipi. No hi són els noms massa corrents («Mur», «la Rua», «Castellnou»).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '250019': 'Abella de la Conca,Bóixols,Carreu',
  '259046':
    'Castell de Mur,Guàrdia de Noguera,Guàrdia,Cellers,Vilamolat de Mur,Meüll,Collmorter,Santa Llúcia de Mur,Puigmaçana',
  '251615':
    'Conca de Dalt,Aramunt,Pessonada,Sant Martí de Canals,Rivert,Erinyà,Pont de Claverol,Serradell,Sossís,Toralla,Hortoneda,Claverol,Torallola',
  '250984':
    'Gavet de la Conca,Gavet,Sant Salvador de Toló,Sant Serni,Aransís,Sant Miquel de la Vall,Fontsagrada,Sant Martí de Barcedana,Sant Cristòfol de la Vall,Mata-solana,Toló,Perolet,Merea',
  '251155':
    "Isona i Conca Dellà,Isona,Conca Dellà,Figuerola d'Orcau,Conques,Sant Romà d'Abella,Biscarri,Basturs,Benavent de la Conca,Orcau,Siall,Llordà,Covet,Gramenet,Montadó",
  '251713': 'Pobla de Segur,Sant Joan de Vinyafrescal,Puimanyons,Montsor',
  '252271':
    'Torre de Cabdella,Vall Fosca,Pobleta de Bellveí,Plana de Mont-ros,Espui,Mont-ros,Central de Cabdella,Guiró,Aguiró,Pobellà,Cabdella,Paüls de Flamisell,Obeix,Astell,Molinos,Beranui,Antist,Aiguabella,Castell-estaó,Envall,Estavill',
  '251288': 'Llimiana',
  '251902': 'Salàs de Pallars,Salàs,Sensui',
  '251961':
    "Sant Esteve de la Sarga,Alzina,Moror,Alsamora,Estorm,Castellnou de Montsec,Beniure,la Clua,Mont-rebei,Torre d'Amargós",
  '252017':
    "Sarroca de Bellera,les Esglésies,Sentís,Buira,Erdo,Xerallo,Manyanet,Vilella,Castellnou d'Avellanos,Avellanos,Benés,el Mesull,la Mola d'Amunt,Vilancòs,Santa Coloma d'Erdo,la Bastida de Bellera",
  '252022': 'Senterada,Reguard,Cérvoles,Lluçà,Naens,Puigcerver,Burguet,Cadolla,Larén',
  '252154': 'Talarn,Central Fecsa-Nerets',
  '252347':
    "Tremp,Vilamitjana,Palau de Noguera,Suterranya,Aulàs,Puigcercós,Espluga de Serra,Castissent,Gurp,Eroles,Santa Engràcia,Torre de Tamúrcia,Pont d'Orrit,Sapeira,Masos de Tamúrcia,Fígols de Tremp,Claret,Espills,Torogó,Tendrui,Sant Adrià de Tendrui,Escarlà,Tercui,el Castellet,Casterner de les Olles,Puigverd,Claramunt",
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const ES_A: Record<string, string> = {
  'Conca Dellà': 'Isona i Conca Dellà',
  Gavet: 'Gavet de la Conca',
  Guàrdia: 'Guàrdia de Noguera',
  Salàs: 'Salàs de Pallars',
  'Ermita de la Posa': 'Isona',
  Adoberies: 'Tremp',
  Epicentre: 'Tremp',
  'la Lira': 'Tremp',
  Valldeflors: 'Tremp',
}

// Municipis i valls que no són cap poble: no diuen on es fa l'acte.
const NO_POBLES = ['Castell de Mur', 'Conca de Dalt', 'Isona i Conca Dellà', 'Vall Fosca']

// L'Ajuntament de la Torre l'escriu amb pe.
const ambBe = (text: string) => text.replace(/capdella/gi, 'Cabdella')

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A, noPobles: NO_POBLES, prepara: ambBe })
export const municipiJussa = pobles.municipiDe
export const municipiDelText = pobles.municipiDelText
export const pobleJussa = pobles.pobleDe
export const llocJussa = llocAmbPoble(POBLES)
