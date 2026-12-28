// La llista de noms que surt en escriure una resposta, als jocs. Ha d'ajudar a escriure
// un nom que ja se sap, no a recordar-lo: els candidats són tots els de Catalunya
// (cada joc hi posa els seus) i no en surt cap fins a la tercera lletra.
//
// Es busca des del principi de cada paraula, i ni els accents, ni els articles, ni els
// espais i guions hi compten: "pol" → Sant Pol de Mar; "vilaseca" → Vila-seca.
//
// Mòdul pur (sense Vue): testejable.

import type { Candidat } from '@/data/partida'
import { normalitza } from '@/data/text'

const LLETRES_MINIMES = 3
const MAX_SUGGERIMENTS = 7
const ARTICLES = ['el', 'la', 'els', 'les', 'l']

interface Entrada {
  candidat: Candidat
  // El nom, tot seguit ("vilaseca"), i on hi comença cada paraula.
  lletres: string
  inicis: number[]
  // On comença sense l'article: "elmasnou" → 2.
  principi: number
  // Per ordenar-los: també sense l'article ("masnou").
  clau: string
}

const paraulesDe = (text: string): string[] => normalitza(text).match(/[a-z0-9]+/g) ?? []

function entrada(candidat: Candidat): Entrada {
  const paraules = paraulesDe(candidat.nom)
  let mida = 0
  const inicis = paraules.map((p) => (mida += p.length) - p.length)
  // (Hi ha un municipi que es diu Les: un article sol és el nom.)
  const article = paraules.length > 1 && ARTICLES.includes(paraules[0]!) ? 1 : 0
  return {
    candidat,
    lletres: paraules.join(''),
    inicis,
    principi: inicis[article] ?? 0,
    clau: paraules.slice(article).join(' '),
  }
}

// Com hi encaixa el que s'ha escrit, de més a menys: 0, el nom comença així; 1, comença
// així amb l'article; 2, ho duu a dins; 3, també, però saltant-se paraules ("vilassar
// mar" → Vilassar de Mar). null: no hi encaixa.
function encaix({ lletres, inicis, principi }: Entrada, escrites: string[]): number | null {
  const seguit = escrites.join('')
  if (lletres.startsWith(seguit, principi)) return 0
  if (lletres.startsWith(seguit)) return 1
  if (inicis.some((i) => lletres.startsWith(seguit, i))) return 2
  let desDe = 0
  for (const paraula of escrites) {
    const on = inicis.find((i) => i >= desDe && lletres.startsWith(paraula, i))
    if (on === undefined) return null
    desDe = on + paraula.length
  }
  return 3
}

export function creaCercador(candidats: Candidat[]) {
  const entrades = candidats
    .map(entrada)
    .sort((a, b) => (a.clau < b.clau ? -1 : a.clau > b.clau ? 1 : 0))

  return {
    // Els que hi encaixen: primer els que ho fan més bé i, si no, per ordre alfabètic.
    suggereix(text: string): Candidat[] {
      const escrites = paraulesDe(text)
      if (escrites.join('').length < LLETRES_MINIMES) return []
      const grups: Candidat[][] = [[], [], [], []]
      for (const e of entrades) {
        const grup = encaix(e, escrites)
        if (grup !== null) grups[grup]!.push(e.candidat)
      }
      return grups.flat().slice(0, MAX_SUGGERIMENTS)
    },

    // El que es diu exactament així, amb l'article o sense.
    exacte(text: string): Candidat | undefined {
      const escrit = paraulesDe(text).join('')
      return entrades.find((e) => e.lletres === escrit || e.lletres.slice(e.principi) === escrit)
        ?.candidat
    },
  }
}
