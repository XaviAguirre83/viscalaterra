// Pobles del Moianès i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que dona
// nom al municipi. No hi són els ravals ni els que també volen dir una altra cosa (Viladecavalls, les
// Casetes, la Frau).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080348': 'Calders',
  '080556': 'Castellcir,Marfà',
  '080641': 'Castellterçol',
  '080706': 'Collsuspina',
  '080790': "l'Estany",
  '080958': 'Granera',
  '081287': 'Monistrol de Calders',
  '081385': 'Moià',
  '082397': 'Sant Quirze Safaja',
  '082589':
    "Santa Maria d'Oló,Sant Joan d'Oló,Sant Feliuet de Terrassola,Sant Vicenç de Vilarassau",
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Oló: "Santa Maria d'Oló",
  Estany: "l'Estany",
  Castelltersol: 'Castellterçol',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomMoianes = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiMoianes = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelTextMoianes = pobles.municipiDelText
export const pobleMoianes = pobles.pobleDe
export const llocMoianes = llocAmbPoble(POBLES)
export const MUNICIPIS_MOIANES = new Set(Object.keys(POBLES))
