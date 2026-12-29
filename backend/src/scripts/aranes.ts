// L'aranès dels títols de la Val d'Aran (i el castellà d'uns quants). Es passen al català només
// per a les regles de classificació i per comparar-los entre ells: a l'Agenda surten com els
// escriu la font.

import { normalitza, senseMajuscules } from './agenda-comu'

// Sense accents ni apòstrofs, com ho deixa `normalitza`.
const EN_CATALA: Record<string, string> = {
  'an nau': 'cap dany',
  'ano nuevo': 'cap dany',
  'cap dan': 'cap dany',
  'fin de ano': 'cap dany',
  'condi un conde': 'hora del conte',
  'pair nadau': 'pare noel',
  'papa noel': 'pare noel',
  'reis magues': 'reis mags',
  'reyes magos': 'reis mags',
  allugada: 'encesa',
  alugada: 'encesa',
  encendido: 'encesa',
  baile: 'ball',
  balh: 'ball',
  belen: 'pessebre',
  presep: 'pessebre',
  cabalgata: 'cavalcada',
  cavaucada: 'cavalcada',
  carrera: 'cursa',
  corsa: 'cursa',
  charla: 'xerrada',
  concierto: 'concert',
  concors: 'concurs',
  conde: 'conte',
  corau: 'coral',
  creacion: 'creacio',
  cuentacuentos: 'contacontes',
  danca: 'dansa',
  dances: 'danses',
  exposicion: 'exposicio',
  familhar: 'familiar',
  familhau: 'familiar',
  feria: 'fira',
  heira: 'fira',
  fiesta: 'festa',
  hesta: 'festa',
  hestes: 'festes',
  formacion: 'formacio',
  gleisa: 'esglesia',
  infantila: 'infantil',
  infantiles: 'infantils',
  infantiu: 'infantil',
  inauguracion: 'inauguracio',
  libre: 'llibre',
  libro: 'llibre',
  liurament: 'lliurament',
  lums: 'llums',
  mercado: 'mercat',
  misa: 'missa',
  nadau: 'nadal',
  navidad: 'nadal',
  net: 'nit',
  page: 'patge',
  reiau: 'reial',
  reiaus: 'reials',
  payaso: 'pallasso',
  payasso: 'pallasso',
  pelicula: 'pellicula',
  presentacion: 'presentacio',
  talher: 'taller',
  talhers: 'tallers',
  torneg: 'torneig',
  torneo: 'torneig',
  tornegs: 'tornejos',
}
const PARAULES = new RegExp(
  `\\b(?:${Object.keys(EN_CATALA)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\b`,
  'g'
)

export const enCatala = (titol: string) =>
  normalitza(titol).replace(PARAULES, (mot) => EN_CATALA[mot] ?? mot)

const PARTICULES = new Set(
  (
    'a al als amb ara ares as ath aths con damb de del der dera deres des deth e el en ena ' +
    'entà entara entath era eres es eth i la las los o pera peth per que sus un ua y'
  ).split(' ')
)

// «HÈSTA DE CAP D'AN DETH POBLE» → «Hèsta de Cap d'An deth Poble».
export const titolAranes = (titol: string) => senseMajuscules(titol, PARTICULES)
