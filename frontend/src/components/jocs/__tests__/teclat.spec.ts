import { afterEach, expect, it, vi } from 'vitest'
import { teclatObert } from '../teclat'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('teclatObert: només quan el teclat tapa un bon tros de la pàgina', () => {
  expect(teclatObert()).toBe(false) // Un navegador que no ho diu.
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(664)
  const amb = (height: number, scale = 1) => {
    vi.stubGlobal('visualViewport', { height, scale })
    return teclatObert()
  }
  expect(amb(664)).toBe(false)
  expect(amb(360)).toBe(true)
  // La barra del navegador, amagada o a la vista.
  expect(amb(750)).toBe(false)
  expect(amb(580)).toBe(false)
  // La pàgina ampliada amb els dits, sense teclat i amb teclat.
  expect(amb(332, 2)).toBe(false)
  expect(amb(180, 2)).toBe(true)
})
