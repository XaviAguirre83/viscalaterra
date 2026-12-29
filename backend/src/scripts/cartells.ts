// Actes de programes que només es publiquen en una imatge: com que cap importador no els
// pot llegir, es transcriuen aquí a mà. Cada comarca els passa com una font més.
//
//  - `url`: la pàgina de qui fa el programa, no la còpia reduïda d'un agregador.
//  - Cada fila, com surt al cartell i amb el dia de la setmana: si no quadra amb la data,
//    és que està mal llegida (o mal escrita) i no entra.
//  - Hi van els mateixos actes que a la resta de l'Agenda: els de negocis, no. Els
//    telèfons de particulars tampoc no s'hi posen.

import type { Acte } from './agenda-aparella'
import { datesProperes, horariEnCatala } from './dates-catala'

interface Cartell {
  municipiCodi: string
  fontNom: string
  url: string
  // Dia que es va publicar: els cartells no solen dur l'any.
  publicat: string
  // Hora: «11:30» o «de 12:00 a 14:00».
  actes: [dia: string, hora: string | null, lloc: string | null, titol: string][]
}

const CARTELLS: Record<string, Cartell[]> = {
  'alt-urgell': [
    {
      municipiCodi: '250772',
      fontNom: 'Ajuntament de Coll de Nargó',
      url: 'https://collnargo.ddl.net/actualitat/noticies/programa-festes-nadal-nargo',
      publicat: '2026-11-25',
      actes: [
        [
          'Divendres 1 de gener',
          '11:30',
          'Església Parroquial',
          "Missa de la solemnitat de la Mare de Déu – Cap d'any",
        ],
        [
          'Dissabte 2 de gener',
          '18:30',
          'Ermita Sant Climent',
          "Arribada del Patge Reial i després xocolatada a càrrec de l'AFA",
        ],
        [
          'Dilluns 4 de gener',
          '16:30',
          'Sala Polivalent Ajuntament',
          "Taller a càrrec de Turrais: «Preparem l'arribada de SSMM els Reis d'Orient» i berenar",
        ],
        [
          'Dimarts 5 de gener',
          '18:30',
          'Ermita Sant Climent',
          "Cavalcada de SSMM els Reis d'Orient",
        ],
        ['Dimecres 6 de gener', '11:30', 'Església Parroquial', 'Missa de Reis'],
      ],
    },
  ],
}

export function actesDeCartells(comarca: string, font: string, avui: string): Acte[] {
  const resultats: Acte[] = []
  for (const { municipiCodi, fontNom, url, publicat, actes } of CARTELLS[comarca] ?? []) {
    const perDia = new Map<string, number>()
    for (const [dia, hora, lloc, titol] of actes) {
      const dates = datesProperes(dia, publicat)
      const horari = hora ? horariEnCatala(`${hora} h`) : null
      if (!dates.length || (hora && !horari?.horaInici)) {
        console.error(`  ✗ ${fontNom}, cartell mal transcrit: «${dia}, ${hora}» (${titol})`)
        continue
      }
      for (const { dataInici, dataFi } of dates) {
        const vegada = (perDia.get(dataInici) ?? 0) + 1
        perDia.set(dataInici, vegada)
        if (dataFi < avui) continue
        const id = vegada > 1 ? `${dataInici}-${vegada}` : dataInici
        resultats.push({
          titol,
          dataInici,
          dataFi,
          horaInici: horari?.horaInici ?? null,
          horaFi: horari?.horaFi ?? null,
          municipiCodi,
          lloc,
          font,
          fontId: `cartell-${municipiCodi}-${id}`,
          fontNom,
          fontUrl: `${url}#${id}`,
        })
      }
    }
  }
  return resultats
}
