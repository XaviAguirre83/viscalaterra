// Model del joc Comarques i capitals: relacionar cada comarca amb la seva capital,
// en un sentit o en l'altre. Sempre les 43 comarques, sense nivells (vegeu
// viscalaterra_plan.md § Comarques i capitals).
//
// Els objectius són sempre codis de comarca, es pregunti la capital o la
// comarca: així les rondes, la pista i la puntuació són les comunes
// (data/partida.ts) i aquest mòdul només hi posa els noms. Mòdul pur (sense
// Vue), com data/geofreak.ts.

import { puntuacio, type Candidat, type DadesPuntuacio } from '@/data/partida'
import type { Municipi } from '@/types/territori'

// «Quina és la capital de...?»   → es mostra la comarca; s'escriu la capital.
// «De quina comarca és capital...?» → es mostra la capital; s'escriu la comarca.
export type ModalitatCapitals = 'quinaCapital' | 'quinaComarca'

export const MODALITATS_CAPITALS: ModalitatCapitals[] = ['quinaCapital', 'quinaComarca']

export interface ConfiguracioCapitals {
  // null = encara no triada (el wizard no deixa començar).
  modalitat: ModalitatCapitals | null
}

export function configuracioBuida(): ConfiguracioCapitals {
  return { modalitat: null }
}

export function configuracioCompleta(c: ConfiguracioCapitals): boolean {
  return c.modalitat !== null
}

// ── Capitals ───────────────────────────────────────────────────────────────

// Codi de comarca → noms de les seves capitals, tal com venen de l'arbre. Una
// comarca pot tenir-ne més d'una: el Vallès Occidental en té dues, Sabadell i
// Terrassa, i totes dues són respostes bones. Les comarques transfrontereres
// surten repetides a l'arbre (una per província): compten una sola vegada.
export function capitalsPerComarca(
  comarques: { codi: string; capitals: string[] }[]
): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const c of comarques) {
    if (m.has(c.codi) || c.capitals.length === 0) continue
    m.set(c.codi, [...new Set(c.capitals)])
  }
  return m
}

// Capital que es pregunta a «De quina comarca és capital...?»: amb dues
// capitals, una de les dues a l'atzar.
export function triaCapital(noms: string[], aleatori: () => number = Math.random): string {
  return noms[Math.floor(aleatori() * noms.length)] ?? ''
}

// Respostes possibles a «Quina és la capital de...?»: tots els municipis. Una capital
// respon amb el codi de la seva comarca (totes dues, les del Vallès Occidental); la
// resta, amb el seu, que no és de cap comarca.
export function candidatsCapitals(municipis: Municipi[]): Candidat[] {
  return municipis.map((m) => ({ codi: m.es_cap_comarca ? m.comarca_codi : m.codi, nom: m.nom }))
}

// ── Pista ──────────────────────────────────────────────────────────────────

// Grups de candidats per als distractors, del més proper al més llunyà: les
// comarques de les mateixes províncies que l'objectiu (una transfronterera en
// té dues) i després qualsevol. Així la pista mai regala la resposta posant-la
// entre tres de l'altra punta del país.
export function grupsDistractors(
  objectiu: string,
  vius: string[],
  provinciesDe: (codiComarca: string) => string[]
): string[][] {
  const provincies = new Set(provinciesDe(objectiu))
  const veines = vius.filter((c) => provinciesDe(c).some((p) => provincies.has(p)))
  return [veines, vius]
}

// ── Puntuació ──────────────────────────────────────────────────────────────

// La fórmula comuna sense multiplicador: no hi ha nivells (temps i ràtio
// d'encerts, amb l'encert amb pista a mig encert).
export function calculaPunts(dades: DadesPuntuacio): number {
  return puntuacio({ ...dades, multiplicador: 1 })
}
