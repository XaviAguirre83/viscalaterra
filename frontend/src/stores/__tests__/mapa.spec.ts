import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useMapaStore } from '../mapa'

beforeEach(() => {
  setActivePinia(createPinia())
})

describe("mapa — capes visibles (l'ull de cada rètol)", () => {
  it('arrenca amb només provincies visible', () => {
    const m = useMapaStore()
    expect([...m.capesVisibles]).toEqual(['provincies'])
  })

  it('alternaCapa activa i desactiva lliurement qualsevol combinació', () => {
    const m = useMapaStore()
    m.defineixNivellSeleccio('vegueries')
    m.alternaCapa('comarques')
    m.alternaCapa('municipis')
    expect(m.esVisible('provincies')).toBe(true)
    expect(m.esVisible('comarques')).toBe(true)
    expect(m.esVisible('municipis')).toBe(true)
    m.alternaCapa('provincies')
    expect(m.esVisible('provincies')).toBe(false)
  })

  it('alternaCapa reassigna el Set (nova identitat, per als watchers)', () => {
    const m = useMapaStore()
    const abans = m.capesVisibles
    m.alternaCapa('vegueries')
    expect(m.capesVisibles).not.toBe(abans)
  })
})

describe('mapa — nivell de selecció (radio dels rètols)', () => {
  it('arrenca seleccionant per provincies', () => {
    const m = useMapaStore()
    expect(m.nivellSeleccio).toBe('provincies')
  })

  it('defineixNivellSeleccio canvia el nivell (sempre exactament un)', () => {
    const m = useMapaStore()
    m.defineixNivellSeleccio('comarques')
    expect(m.nivellSeleccio).toBe('comarques')
    m.defineixNivellSeleccio('municipis')
    expect(m.nivellSeleccio).toBe('municipis')
  })

  it('les línies del nivell triat es veuen sempre i no es poden amagar', () => {
    const m = useMapaStore()
    m.defineixNivellSeleccio('comarques')
    expect(m.esVisible('comarques')).toBe(true)
    m.alternaCapa('comarques')
    expect(m.esVisible('comarques')).toBe(true)
  })

  it("en canviar de nivell, les línies de l'anterior tornen a com les tenia l'usuari", () => {
    const m = useMapaStore()
    m.defineixNivellSeleccio('comarques') // l'ull de comarques no s'ha obert mai
    m.defineixNivellSeleccio('municipis')
    expect(m.esVisible('comarques')).toBe(false)
    expect(m.esVisible('provincies')).toBe(true) // oberta per defecte
  })
})
