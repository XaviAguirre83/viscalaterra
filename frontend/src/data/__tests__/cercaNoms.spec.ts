import { describe, it, expect } from 'vitest'
import { creaCercador } from '../cercaNoms'

const NOMS = [
  "l'Ametlla del Vallès",
  'Argentona',
  "l'Escala",
  'Garrigàs',
  'la Garriga',
  'Granollers',
  'Les',
  'les Borges Blanques',
  'Mas de Barberans',
  'les Masies de Roda',
  'el Masnou',
  'Polinyà',
  'Sant Esteve de Palautordera',
  'Sant Pere Pescador',
  'Sant Pol de Mar',
  'Santpedor',
  'Vila-sana',
  'Vila-seca',
  'Vilassar de Dalt',
  'Vilassar de Mar',
]
const cercador = creaCercador(NOMS.map((nom, i) => ({ codi: `m${i}`, nom })))
const suggereix = (text: string) => cercador.suggereix(text).map((c) => c.nom)
const exacte = (text: string) => cercador.exacte(text)?.nom

describe('cercaNoms — els noms que se suggereixen', () => {
  it('cap fins a la tercera lletra (els espais i els signes no en són)', () => {
    for (const text of ['', 'a', 'gr', "l'a", ' g r ', "l' ", '...'])
      expect(suggereix(text)).toEqual([])
    expect(suggereix('gra')).toEqual(['Granollers'])
    expect(suggereix("l'am")).toEqual(["l'Ametlla del Vallès"])
  })

  it('els que tenen una paraula que comença així, no els que ho duen al mig', () => {
    expect(suggereix('pol')).toEqual(['Polinyà', 'Sant Pol de Mar'])
    expect(suggereix('ollers')).toEqual([])
  })

  it('ni els accents, ni les majúscules, ni els espais, ni els guions hi compten', () => {
    expect(suggereix('POLINYA')).toEqual(['Polinyà'])
    for (const text of ['vilase', 'vila se', 'Vila-se'])
      expect(suggereix(text)).toEqual(['Vila-seca'])
    expect(suggereix('sant pedor')).toEqual(['Santpedor'])
  })

  it('es poden saltar paraules, però no canviar-ne l’ordre', () => {
    expect(suggereix('vilassar mar')).toEqual(['Vilassar de Mar'])
    expect(suggereix('mar vilassar')).toEqual([])
  })

  it('primer els que comencen així, sense comptar-hi l’article, i per ordre alfabètic', () => {
    expect(suggereix('mas')).toEqual(['Mas de Barberans', 'les Masies de Roda', 'el Masnou'])
    // Saltant-se paraules hi encaixa, però pitjor.
    expect(suggereix('sant p')).toEqual([
      'Sant Pere Pescador',
      'Sant Pol de Mar',
      'Santpedor',
      'Sant Esteve de Palautordera',
    ])
    // El municipi de Les, abans que tots els que duen aquest article.
    expect(suggereix('les')).toEqual([
      'Les',
      'les Borges Blanques',
      "l'Escala",
      'les Masies de Roda',
    ])
  })

  it('com a màxim, set', () => {
    const molts = creaCercador(
      Array.from({ length: 20 }, (_, i) => ({ codi: `${i}`, nom: `Sant ${i}` }))
    )
    expect(molts.suggereix('sant')).toHaveLength(7)
  })
})

describe('cercaNoms — el nom exacte', () => {
  it('amb l’article o sense', () => {
    expect(exacte('la garriga')).toBe('la Garriga')
    expect(exacte('garriga')).toBe('la Garriga')
    expect(exacte('les')).toBe('Les')
    expect(exacte('vilaseca')).toBe('Vila-seca')
  })

  it('no si n’hi falta un tros, o si no hi ha res escrit', () => {
    for (const text of ['garrig', 'vilassar', 'les borges', '', ' ', "'"]) {
      expect(exacte(text)).toBeUndefined()
    }
  })
})
