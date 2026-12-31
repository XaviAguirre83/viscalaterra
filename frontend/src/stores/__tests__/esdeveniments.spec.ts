import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useEsdevenimentsStore } from '../esdeveniments'

const acte = (id: number, municipiCodi: string, subtemes: string[]) => ({
  id,
  municipiCodi,
  subtemes,
  fontUrl: null,
})

const actes = [
  acte(1, 'a', ['cursa-popular', 'gincana']),
  acte(2, 'b', ['concert']),
  acte(3, 'c', ['torneig', 'partit']),
]

describe('subfiltre per tema', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ total: 3, esdeveniments: actes }) }))
    )
    await useEsdevenimentsStore().cerca([])
  })

  it('compta cada tema present una vegada per esdeveniment', () => {
    const store = useEsdevenimentsStore()
    expect(store.temesPresents.map((t) => [t.codi, t.n])).toEqual([
      ['esports', 2],
      ['espectacles', 1],
      ['nens', 1],
    ])
  })

  it('filtra la llista i els municipis, i acumula temes', () => {
    const store = useEsdevenimentsStore()
    store.alternaTema('nens')
    expect(store.visibles.map((e) => e.id)).toEqual([1])
    expect([...store.municipisAmbResultats]).toEqual(['a'])
    store.alternaTema('espectacles')
    expect(store.visibles.map((e) => e.id)).toEqual([1, 2])
    store.alternaTema('nens')
    store.alternaTema('espectacles')
    expect(store.visibles).toHaveLength(3)
  })

  it('una cerca nova treu el subfiltre', async () => {
    const store = useEsdevenimentsStore()
    store.alternaTema('nens')
    await store.cerca([])
    expect(store.visibles).toHaveLength(3)
  })
})
