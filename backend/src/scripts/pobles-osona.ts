// Pobles d'Osona i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que dona
// nom al municipi. En falten els que són noms de persona o paraules corrents («el Pou», «el Vicenç»,
// «les Corts», «la Castanya», «les Guilleries», «l'Esquerda», que és un museu de Roda) i els que hi ha
// a dos llocs (Gallifa, Sant Quirze).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080174': 'Balenyà,els Hostalets de Balenyà',
  '080266': 'el Brull,Sant Jaume de Viladrover',
  '080370': 'Calldetenes,Sant Martí de Riudeperes',
  '080673': 'Centelles',
  '080832': 'Folgueroles',
  '081000': 'Gurb,Granollers de la Plana,Sant Julià Sassorba,Vespella',
  '081115': 'Malla',
  '081120': 'Manlleu',
  '081167': 'les Masies de Roda',
  '081173': 'les Masies de Voltregà,la Gleva,Conanglell,Vinyoles,la Colònia Lacambra',
  '081290': 'Muntanyola,Múnter',
  '081311': 'Montesquiu,la Farga de Bebié',
  '081509': "Orís,la Mambla d'Orís,Sant Genís d'Orís",
  '081831': 'Roda de Ter',
  '081957': 'Sant Agustí de Lluçanès',
  '081995': 'Sant Bartomeu del Grau',
  '082016': 'Sant Boi de Lluçanès',
  '082153': 'Sant Hipòlit de Voltregà',
  '082205': 'Sant Julià de Vilatorta,Vilalleons',
  '082248': 'Sant Martí de Centelles,Sant Miquel Sesperxes,Valldaneu',
  '082331': 'Sant Pere de Torelló,Sant Andreu de la Vola',
  '082378': 'Sant Quirze de Besora',
  '082418': "Sant Sadurní d'Osormort",
  '082439': 'Santa Cecília de Voltregà',
  '082460': 'Santa Eugènia de Berga',
  '082476': 'Santa Eulàlia de Riuprimer',
  '082536': 'Santa Maria de Besora',
  '082541': "l'Esquirol,Cantonigròs,Sant Julià de Cabrera,Sant Martí Sescorts",
  '082652': 'Sant Vicenç de Torelló,Borgonyà',
  '082690': 'Seva,Sant Miquel de Balenyà',
  '082726': 'Sora',
  '082750': 'Tavèrnoles',
  '082785': 'Taradell',
  '082802': 'Tavertet,Sant Bartomeu Sesgorgues',
  '082830': 'Tona',
  '082858': 'Torelló',
  '082981': 'Vic',
  '083036': 'Vilanova de Sau,Sant Romà de Sau',
  '089019': 'Rupit i Pruit,Rupit,Pruit',
  '170638': 'Espinelves',
  '172121': 'Vidrà,Ciuret',
  '172207': 'Viladrau',
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const ES_A: Record<string, string> = {
  'Hostalets de Balenyà': 'els Hostalets de Balenyà',
  Hostalets: 'els Hostalets de Balenyà',
  "L'Atlàntida": 'Vic',
}

const pobles = lectorDePobles({
  pobles: POBLES,
  esA: ES_A,
  // «La seva festa» no és a Seva.
  prepara: (text) => text.replace(/\b(la|les|el|els|a|de la|per la) seva\b/gi, '$1'),
})
export const nomOsona = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiOsona = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelTextOsona = pobles.municipiDelText
export const pobleOsona = pobles.pobleDe
export const llocOsona = llocAmbPoble(POBLES)
export const MUNICIPIS_OSONA = new Set(Object.keys(POBLES))
