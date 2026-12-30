// Pobles del Pallars Sobirà i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el
// que dona nom al municipi. No hi són els noms que també volen dir una altra cosa («Tor», «Pujol»,
// «Canals», «Baro», «Jou»); Son hi és com a «Son del Pi».

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '250175': 'Alins,Àreu,Ainet de Besan,Araós,Norís,Besan',
  '250241':
    "Alt Àneu,València d'Àneu,Isil,Son del Pi,Sorpe,Isavarre,Alós d'Isil,Alós,Borén,la Bonaigua,Àrreu",
  '250390':
    'Baix Pallars,Gerri de la Sal,Gerri,Peramea,Bresca,Montcortès,Balestui,Bretui,Baén,Sellui,Useu,Peracalç,Mentui,Masies de Llaràs,Cabestany,Ancs,Buseu,Cortscastell,Enseu,Sarroca de Baén',
  '250827': "Espot,Estació d'Espot,Estaís,Berrader",
  '250864': "Esterri d'Àneu",
  '250870': 'Esterri de Cardós,Arrós de Cardós,Ginestarre,Benante',
  '250899': 'Farrera,Burg,Montesclado,Alendo,Glorieta,Mallolís',
  '251235': 'Lladorre,Tavascan,Aineto,Boldís Jussà,Boldís Sobirà,Lleret,Bordes de Graus,Quanca',
  '251266': 'Llavorsí,Baiasca,Arestui,Montenartró,Aidí,Romadriu,Sant Romà de Tavernoles',
  '251832': 'Rialp,Roní,Surp,Escàs,Caregue,Rodés,Beraní,Port-Ainé',
  '252081':
    'Soriguera,Vilamur,Estac,Malmercat,Tornafort,Llagunes,Escós,Arcalís,Embonui,Mencui,Puiforniu,Savarneda,Llavaners',
  '252094':
    'Sort,Llessui,Montardit de Baix,Montardit de Dalt,Olp,Altron,la Bastida de Sort,Enviny,Pujalt,Seurí,Saurí,Bernui,Bressui,Sorre,Llarvén,Castellviny',
  '252213': 'Tírvia,la Bana,Terveu',
  '259010':
    'Vall de Cardós,Ribera de Cardós,Ainet de Cardós,Anàs,Lladrós,Cassibrós,Estaon,Surri,Bonestarre',
  '259031':
    "Guingueta d'Àneu,Escaló,Escalarre,Estaron,Berrós Jussà,Berrós Sobirà,Berrós,Gavàs,Unarre,Cerbi,Burgo,Escart,Dorve,Llavorre",
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const ES_A: Record<string, string> = {
  Alós: "Alós d'Isil",
  Gerri: 'Gerri de la Sal',
  Saurí: 'Seurí',
  'Casa Gassia': "Esterri d'Àneu",
  'Ecomuseu de les Valls': "Esterri d'Àneu",
  'Els Pastors': 'Llessui',
  'Til·lers': 'Sort',
  'Lo Ventador': "Guingueta d'Àneu",
  'Sant Pere del Burgal': 'Escaló',
}

// Municipis i valls que no són cap poble: no diuen on es fa l'acte.
const NO_POBLES = ['Alt Àneu', 'Baix Pallars', 'Vall de Cardós']

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A, noPobles: NO_POBLES })
export const municipiSobira = pobles.municipiDe
export const municipiDelText = pobles.municipiDelText
export const pobleSobira = pobles.pobleDe
export const llocSobira = llocAmbPoble(POBLES)
