// Pobles del Lluçanès i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que dona
// nom al municipi.

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '080044': 'Alpens',
  '081094': 'Lluçà,Santa Eulàlia de Puig-oriol',
  '081496': 'Olost,Santa Creu de Jutglar',
  '081516': "Oristà,la Torre d'Oristà,Raval de Sant Feliu",
  '081607': 'Perafita',
  '081712': 'Prats de Lluçanès',
  '082251': "Sant Martí d'Albars",
  '082711': 'Sobremunt,Santa Llúcia de Sobremunt,Sorreig',
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Prats: 'Prats de Lluçanès',
  'Santa Eulàlia': 'Santa Eulàlia de Puig-oriol',
  'Santa Creu': 'Santa Creu de Jutglar',
}
// Un jaciment que diu a quin municipi és, però que no és cap poble.
const PUIG_CIUTAT = { 'Puig Ciutat': 'Oristà' }

const pobles = lectorDePobles({ pobles: POBLES, esA: { ...ES_A, ...PUIG_CIUTAT } })
export const nomLlucanes = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiLlucanes = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const municipiDelTextLlucanes = pobles.municipiDelText
export const pobleLlucanes = pobles.pobleDe
export const llocLlucanes = llocAmbPoble(POBLES)
export const MUNICIPIS_LLUCANES = new Set(Object.keys(POBLES))
