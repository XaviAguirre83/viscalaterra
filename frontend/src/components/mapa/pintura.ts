import { interpola, limita } from '@/data/peca3d'
import type { Poligon, Punt } from '@/data/puntEtiqueta'

// Eines de pintura compartides pels dibuixos que van sobre el mapa dels jocs: la
// peça que es gira (./girPeca) i l'ona final (./onaFinal).

export type Llenc = CanvasRenderingContext2D

// Alguna cosa que es pinta sobre el mapa durant una estona.
export interface Efecte {
  t: number
  durada: number
  // Durada relativa: 1, normal; menys, més ràpid.
  ritme: number
  pinta: (k: Llenc, t: number) => void
}

export const DAURAT = '255, 205, 84'
// El mateix daurat, més encès: les resplendors.
export const RESPLENDOR = '255, 221, 126'
// Sota una peça aixecada.
export const BUIT = '38, 48, 60'
// El vel que apaga el mapa perquè es vegi el que hi ha a sobre.
export const VEL = '19, 29, 41'

// Color més fosc (f < 1) o més clar (f > 1).
export function tona(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16)
  const fins = f > 1 ? 255 : 0
  const canals = [n >> 16, (n >> 8) & 255, n & 255]
  return `rgb(${canals.map((v) => Math.round(interpola(v, fins, limita(Math.abs(1 - f))))).join()})`
}

export function traca(k: Llenc | Path2D, anells: Punt[][]) {
  for (const anell of anells) {
    anell.forEach(([x, y], i) => (i ? k.lineTo(x, y) : k.moveTo(x, y)))
    k.closePath()
  }
}

// Un territori al seu lloc del mapa.
export interface Tros {
  cami: Path2D
  // x, y, amplada i alçada (px).
  caixa: [number, number, number, number]
}

export function creaTros(contorn: Poligon[], [dx, dy]: Punt = [0, 0]): Tros {
  const cami = new Path2D()
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const poligon of contorn) {
    const anells = poligon.map((anell) => anell.map(([x, y]): Punt => [x + dx, y + dy]))
    traca(cami, anells)
    for (const [x, y] of anells[0] ?? []) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  }
  return { cami, caixa: [x0, y0, x1 - x0, y1 - y0] }
}
