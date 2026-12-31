// Pobles del Maresme i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que dona
// nom al municipi. Només hi són els nuclis que no es confonen amb cap altre lloc.

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080039': 'Alella',
  '080060': 'Arenys de Mar',
  '080076': 'Arenys de Munt',
  '080095': 'Argentona',
  '080291': 'Cabrera de Mar',
  '080305': 'Cabrils',
  '080327': "Caldes d'Estrac",
  '080351': 'Calella',
  '080403': 'Canet de Mar',
  '080752': 'Dosrius,Canyamars,Can Massuet del Far',
  '081108': 'Malgrat de Mar',
  '081189': 'el Masnou',
  '081213': 'Mataró',
  '081265': 'Montgat',
  '081537': 'Òrrius',
  '081555': 'Palafolls,Sant Genís de Palafolls',
  '081635': 'Pineda de Mar',
  '081727': 'Premià de Mar',
  '081939': 'Sant Iscle de Vallalta',
  '081976': 'Sant Andreu de Llavaneres',
  '082037': 'Sant Cebrià de Vallalta',
  '082140': 'Vilassar de Dalt',
  '082191': 'Vilassar de Mar',
  '082303': 'Premià de Dalt',
  '082359': 'Sant Pol de Mar',
  '082613': 'Santa Susanna',
  '082649': 'Sant Vicenç de Montalt',
  '082819': 'Teià',
  '082824': 'Tiana',
  '082845': 'Tordera',
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Caldetes: "Caldes d'Estrac",
  Llavaneres: 'Sant Andreu de Llavaneres',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomMaresme = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiMaresme = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const pobleMaresme = pobles.pobleDe
export const llocMaresme = llocAmbPoble(POBLES)
export const MUNICIPIS_MARESME = new Set(Object.keys(POBLES))
