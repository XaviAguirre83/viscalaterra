// Pobles de la Garrotxa i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el que
// dona nom al municipi. No hi són els que es repeteixen en dos municipis («la Canya», «Pocafarina»,
// «l'Hostalnou», «el Pla de Baix»), els que també volen dir una altra cosa («Bastons», «la Farga», «la
// Salut», «Sant Antoni») ni els que fora de la comarca són més coneguts («els Angles», «Vilallonga»).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '170101': 'Argelaguer,el Guilar,Tapioles',
  '170195': 'Besalú',
  '170216': 'Beuda,Lligordà,Palera,Segueró',
  '170464': 'Castellfollit de la Roca',
  '170985': 'Maià de Montcal,Bruguers,Dosquers,Jonqueres,Usall,Vila-rodona',
  '171058': 'Mieres,Brugueroles,Ruïtlles,Samuntà de Baix,Samuntà de Dalt',
  '171096': 'Montagut i Oix,Montagut,Oix,Monars,Santa Bàrbara de Pruneres,Talaixà,Toralles',
  '171143': 'Olot,Batet de la Serra,Sant Cristòfol les Fonts',
  '171334': "les Planes d'Hostoles,Cogolls,les Encies",
  '171390': 'les Preses,Bosc de Tosca,Sant Miquel del Corb',
  '171498': 'Riudaura',
  '171544': 'Sales de Llierca,Gitarriu,Monteia,Sadernes',
  '171616': 'Sant Feliu de Pallerols,Sant Iscle de Colltort,Sant Miquel de Pineda',
  '171621': 'Sant Ferriol,Fares,Juïnyà,Ossinyà,el Torn',
  '171655': 'Sant Jaume de Llierca',
  '171833': 'Sant Aniol de Finestres,la Barroca,Sant Esteve de Llémena',
  '171848': 'Santa Pau,Pujolars,el Sallent,Sant Miquel Sacot,Santa Margarida de la Cot',
  '171851': 'Sant Joan les Fonts,Begudà',
  '172001': 'Tortellà',
  '172076':
    "la Vall d'en Bas,Falgars d'en Bas,els Hostalets d'en Bas,Joanetes,el Mallol,la Pinya,Puigpardines,Sant Esteve d'en Bas,Sant Privat d'en Bas",
  '172082':
    "la Vall de Bianya,Capsec,Castellar de la Muntanya,l'Hostalnou de Bianya,Llocalou,Santa Margarida de Bianya,Sant Andreu de Socarrats,Sant Martí del Clot,Sant Pere Despuig,Sant Salvador de Bianya,la Vall del Bac",
}

// Altres maneres de dir un poble.
const ES_A: Record<string, string> = {
  Castellfollit: 'Castellfollit de la Roca',
  'les Planes': "les Planes d'Hostoles",
  Maià: 'Maià de Montcal',
  'els Hostalets': "els Hostalets d'en Bas",
  'Sant Privat': "Sant Privat d'en Bas",
  'la Cot': 'Sant Miquel Sacot',
}

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A })
export const nomGarrotxa = (codi: string) => POBLES[codi]?.split(',')[0] ?? ''
export const municipiGarrotxa = (poble: string) => pobles.municipiDe(ES_A[poble.trim()] ?? poble)
export const pobleGarrotxa = pobles.pobleDe
export const llocGarrotxa = llocAmbPoble(POBLES)
