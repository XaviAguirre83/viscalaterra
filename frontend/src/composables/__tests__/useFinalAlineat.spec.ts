import { describe, it, expect } from 'vitest'
import { farcimentFinal } from '../useFinalAlineat'

// Cinc files de 100 px sota un títol de 28 px: 528 px de llista.
const INICIS = [28, 128, 228, 328, 428]

const farciment = (inicis: number[], altLlista: number, altFinestra: number) =>
  farcimentFinal(inicis.length, (i) => inicis[i]!, altLlista, altFinestra, 28)

describe('farcimentFinal', () => {
  it('no afegeix res si la llista hi cap sencera', () => {
    expect(farciment(INICIS, 528, 528)).toBe(0)
    expect(farciment(INICIS, 528, 600)).toBe(0)
  })

  it('hi afegeix el que falta perquè la fila següent arribi a dalt', () => {
    // El recorregut s'acaba a 378 i les files encaixen a 300 i a 400.
    expect(farciment(INICIS, 528, 150)).toBe(22)
  })

  it('no afegeix res si el final ja coincideix amb una fila', () => {
    expect(farciment(INICIS, 528, 128)).toBe(0)
  })

  it("no afegeix res si l'última fila és més alta que el que se'n veu", () => {
    expect(farciment(INICIS, 528, 80)).toBe(0)
  })

  it('només mesura les files del final', () => {
    const mirades: number[] = []
    const inici = (i: number) => (mirades.push(i), INICIS[i]!)
    farcimentFinal(INICIS.length, inici, 528, 150, 28)
    expect(mirades).toEqual([4, 3])
  })

  it('arrodoneix cap amunt les mides amb decimals', () => {
    expect(farciment([28, 128.4], 228.4, 150)).toBe(22)
  })
})
