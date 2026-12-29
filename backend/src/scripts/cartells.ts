// Actes de programes que només es publiquen en una imatge o en un PDF: com que cap
// importador no els pot llegir bé, es transcriuen aquí a mà. Cada comarca els passa com
// una font més.
//
//  - `url`: el PDF o la pàgina de qui fa el programa, no la còpia reduïda d'un agregador.
//  - Cada acte, com surt al programa i amb el dia de la setmana: si no quadra amb la data,
//    és que està mal llegit (o mal escrit) i no entra.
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
  // Una línia per acte: dia | hora | lloc | títol | etiqueta | pàgina.
  //  - Hora: «11:30» o «de 12:00 a 14:00».
  //  - Etiqueta (codi del Què?), quan el títol no diu què és.
  //  - Pàgina, si és un PDF: l'enllaç de l'acte l'obre per allà.
  // L'ordre fa l'identificador: un acte o un programa nous van darrere dels que ja hi ha.
  actes: string
}

const CARTELLS: Record<string, Cartell[]> = {
  'alt-urgell': [
    {
      municipiCodi: '250772',
      fontNom: 'Ajuntament de Coll de Nargó',
      url: 'https://collnargo.ddl.net/actualitat/noticies/programa-festes-nadal-nargo',
      publicat: '2026-11-25',
      actes: `
        Divendres 1 de gener | 11:30 | Església Parroquial | Missa de la solemnitat de la Mare de Déu – Cap d'any
        Dissabte 2 de gener | 18:30 | Ermita Sant Climent | Arribada del Patge Reial i després xocolatada a càrrec de l'AFA
        Dilluns 4 de gener | 16:30 | Sala Polivalent Ajuntament | Taller a càrrec de Turrais: «Preparem l'arribada de SSMM els Reis d'Orient» i berenar
        Dimarts 5 de gener | 18:30 | Ermita Sant Climent | Cavalcada de SSMM els Reis d'Orient
        Dimecres 6 de gener | 11:30 | Església Parroquial | Missa de Reis`,
    },
  ],
  'baix-camp': [
    {
      // El que el PDF no diu o diu malament surt de la web de l'Ajuntament: els horaris de
      // l'esfera, les atraccions i el mercat d'artesania, la fi dels tallers de la ludoteca
      // i l'hora de la cercavila. No hi són la Fira del Camp a la Ciutat, perquè hi acaba
      // abans de començar, ni els actes dels centres comercials.
      municipiCodi: '431233',
      fontNom: 'Ajuntament de Reus',
      url: 'https://www.reusturisme.cat/sites/default/files/2026-11/programa%20reus%20nadal%2026.pdf',
      publicat: '2026-11-17',
      actes: `
        Del 26 de novembre al 6 de gener | 18:30 | Plaça de la Llibertat | Esfera de llum i música, amb passis a les 18.30, 19.30 i 20.30 h | espectacles | 4
        Del 26 de novembre al 7 de gener | de 11:00 a 21:00 | Plaça del Prim | Carrusel de Nadal | animacio-infantil | 10
        Del 26 de novembre al 5 de gener | de 9:00 a 21:00 | Plaça Evarist Fàbregas | Mercat d'artesania | | 12
        Del 27 de novembre al 2 de gener | de 11:00 a 21:00 | Plaça d'Anton Borrell | Fira d'atraccions infantils de Nadal | animacio-infantil | 10
        De l'1 de desembre al 9 de gener | | Mercat Central i Mercat del Carrilet | Pessebre de clicks | | 16
        Dies 22, 29 de desembre i 3 de gener | de 10:00 a 11:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Papallones de llum» | | 15
        Dies 28 de desembre i 2 de gener | de 12:00 a 13:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Papallones de llum» | | 15
        Dies 23 i 30 de desembre | de 10:00 a 11:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Gaudí il·lumina Reus» | | 15
        Dies 22, 29 de desembre i 3 de gener | de 12:00 a 13:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Gaudí il·lumina Reus» | | 15
        Dies 24, 31 de desembre i 4 de gener | de 10:00 a 11:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Els colors de Gaudí» | | 15
        Dies 23 i 30 de desembre | de 12:00 a 13:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Els colors de Gaudí» | | 15
        Dies 28 de desembre i 2 de gener | de 10:00 a 11:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Obre i sorprèn-te amb el Reus modernista!» | | 15
        Dies 24, 31 de desembre i 4 de gener | de 12:00 a 13:30 | Gaudí Centre | Ludoteca de Nadal: taller infantil «Obre i sorprèn-te amb el Reus modernista!» | | 15
        Dimarts 29 de desembre | 18:00 | Plaça de la Llibertat | Taller: elements de Nadal (Calendari d'Advent) | | 8
        Dimecres 30 de desembre | 18:00 | Plaça de la Llibertat | Taller: decora la teva llibreta dels propòsits (Calendari d'Advent) | | 8
        Dijous 31 de desembre | 12:00 | Plaça de la Llibertat | Taller: preparem la bossa de raïm de Cap d'Any (Calendari d'Advent) | | 8
        Dimarts 29 de desembre | 18:00 | Plaça del Prim | Ruta Gabriel Ferrater, a càrrec d'Ans Educació | visita-guiada | 12
        Dies 30 de desembre i 2, 3 i 4 de gener | de 10:00 a 20:30 | La Palma | Recollida de cartes dels Patges Reials | | 13
        Dimecres 30 de desembre | 11:00 | Mercat del Carrilet | Toca'm un conte de Nadal: contes i música en directe amb Cuentropía | contacontes | 13
        Dijous 31 de desembre | 10:30 | Carrers de la ciutat | Arribada i cercavila de l'Home dels Nassos | | 13
        Dijous 31 de desembre | 12:00 | Ajuntament | Salutació de l'Home dels Nassos i llançada de caramels | | 13
        Dijous 31 de desembre | 17:15 | Avinguda de Sant Jordi | Cursa Sant Silvestre | | 13
        Dijous 31 de desembre | 23:30 | Plaça del Mercadal | Hola 2027! Campanades de Cap d'Any amb Flaixbac i el DJ Andreu Presas | | 13
        Dissabte 2 de gener | de 9:00 a 14:00 | Entorn del Mercat Central i passejos Prim i Sunyer | Mercat de marxants i mercat d'antiquaris, brocanters i col·leccionistes | mercat-setmanal | 14
        Dilluns 4 de gener | de 11:00 a 13:00 | Mercat Central | Pinta't la cara: maquillatge nadalenc per a nens i nenes | taller-infantil | 14
        Dimarts 5 de gener | de 11:00 a 13:00 | Mercat del Carrilet | Pinta't la cara: maquillatge nadalenc per a nens i nenes | taller-infantil | 14
        Dimarts 5 de gener | 16:30 | Plaça d'Anton Borrell | Arribada de Ses Majestats els Reis d'Orient | | 14
        Dimarts 5 de gener | 18:30 | Passeig de Sunyer | Cavalcada de Ses Majestats els Reis d'Orient | | 14`,
    },
  ],
}

export const COMARQUES_AMB_CARTELLS = Object.keys(CARTELLS)

// Els programes d'aquí no s'han de tornar a llegir del PDF.
const TRANSCRITS = new Set(
  Object.values(CARTELLS)
    .flat()
    .map((c) => c.url)
)
export const jaTranscrit = (url: string) => TRANSCRITS.has(url)

export function actesDeCartells(comarca: string, font: string, avui: string): Acte[] {
  const resultats: Acte[] = []
  const perDia = new Map<string, number>()
  for (const { municipiCodi, fontNom, url, publicat, actes } of CARTELLS[comarca] ?? []) {
    for (const linia of actes.trim().split('\n')) {
      const [dia = '', hora, lloc, titol, etiqueta, pagina] = linia.split('|').map((c) => c.trim())
      const dates = datesProperes(dia, publicat)
      const horari = hora ? horariEnCatala(`${hora} h`) : null
      if (!titol || !dates.length || (hora && !horari?.horaInici)) {
        console.error(`  ✗ ${fontNom}, cartell mal transcrit: «${linia.trim()}»`)
        continue
      }
      for (const { dataInici, dataFi } of dates) {
        const clau = `${municipiCodi}-${dataInici}`
        const vegada = (perDia.get(clau) ?? 0) + 1
        perDia.set(clau, vegada)
        if (dataFi < avui) continue
        const id = vegada > 1 ? `${dataInici}-${vegada}` : dataInici
        resultats.push({
          titol,
          dataInici,
          dataFi,
          horaInici: horari?.horaInici ?? null,
          horaFi: horari?.horaFi ?? null,
          municipiCodi,
          lloc: lloc || null,
          font,
          fontId: `cartell-${municipiCodi}-${id}`,
          fontNom,
          fontUrl: `${url}#${pagina ? `page=${pagina}&acte=${id}` : id}`,
          subtemesFont: etiqueta ? [etiqueta] : undefined,
        })
      }
    }
  }
  return resultats
}
