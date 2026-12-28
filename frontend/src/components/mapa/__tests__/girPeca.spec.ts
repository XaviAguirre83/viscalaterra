import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DURADA_GIR } from '@/data/peca3d'
import type { Poligon } from '@/data/puntEtiqueta'
import { creaGirPeca, type GirPeca, type OpcionsGir, type OpcionsOna } from '../girPeca'

// El dibuix no es pot comprovar a jsdom (no té canvas): aquí es comprova quan
// aterra la peça (o s'acaba l'ona final), que avisi un sol cop, què passa amb els
// tocs i que no quedi res a la pàgina en acabar.

// Context 2D de mentida: accepta qualsevol crida, i pot fer veure que falla.
let errorDePintura: Error | null = null
// Els textos que s'han pintat, en ordre d'aparició; els colors, i en quins canvas.
const textos = new Set<string>()
const colors = new Set<unknown>()
const llencos = new Set<HTMLCanvasElement>()
// Les imatges (rajoles, altres canvas), cada cop que es pinten.
let imatges: unknown[] = []
function contextFals(this: HTMLCanvasElement): CanvasRenderingContext2D {
  llencos.add(this)
  const propietats: Record<string, unknown> = {
    canvas: this,
    measureText: (text: string) => ({ width: text.length * 55 }),
    fillText: (text: string) => textos.add(text),
    drawImage: (imatge: unknown) => imatges.push(imatge),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    clearRect: () => {
      if (errorDePintura) throw errorDePintura
    },
  }
  return new Proxy(propietats, {
    get: (o, clau) => (clau in o ? o[clau as string] : () => {}),
    set: (_, clau, valor) => {
      if (clau === 'fillStyle') colors.add(valor)
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

const quadrat = (x: number, y: number, costat: number): Poligon => [
  [
    [x, y],
    [x + costat, y],
    [x + costat, y + costat],
    [x, y + costat],
    [x, y],
  ],
]

let contenidor: HTMLElement
let gir: GirPeca
const enAterrar = vi.fn<() => void>()
const enAcabar = vi.fn<() => void>()
const clicAlMapa = vi.fn<() => void>()
const dobleClicAlMapa = vi.fn<() => void>()

const opcions = (canvis: Partial<OpcionsGir> = {}): OpcionsGir => ({
  codi: 'a',
  contorn: [quadrat(100, 100, 40)],
  nom: 'Osona',
  encert: true,
  estilAbans: { color: '#555', fillOpacity: 0 },
  estilDespres: { color: '#111', fillColor: '#c4382e', fillOpacity: 0.8 },
  ritme: 1,
  ratxa: 0,
  marges: { dalt: 0, baix: 0, esquerra: 0 },
  veines: [{ codi: 'b', contorn: [quadrat(140, 100, 40)], estil: () => ({ color: '#555' }) }],
  enAterrar,
  ...canvis,
})

const COMARQUES = ['Osona', 'Bages', 'Moianès', 'Lluçanès', 'Ripollès']
const opcionsOna = (canvis: Partial<OpcionsOna> = {}): OpcionsOna => ({
  territoris: COMARQUES.map((nom, i) => ({
    nom,
    centre: [40 + 75 * i, 300],
    contorn: () => [quadrat(20 + 75 * i, 280, 40)],
    estil: () => ({ color: '#111', fillColor: '#c4382e', fillOpacity: 0.8 }),
  })),
  primer: 2,
  enAcabar,
  ...canvis,
})

const canvas = () => contenidor.querySelector<HTMLCanvasElement>('canvas.gir-peca')
const segons = (s: number) => vi.advanceTimersByTime(s * 1000)
const clica = () => canvas()!.dispatchEvent(new MouseEvent('click', { bubbles: true }))

function posaMoviment(reduit: boolean) {
  window.matchMedia = vi
    .fn<typeof window.matchMedia>()
    .mockReturnValue({ matches: reduit } as MediaQueryList)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'Path2D',
    class {
      moveTo() {}
      lineTo() {}
      closePath() {}
    }
  )
  errorDePintura = null
  for (const registre of [textos, colors, llencos]) registre.clear()
  imatges = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    contextFals as unknown as HTMLCanvasElement['getContext']
  )
  posaMoviment(false)
  contenidor = document.createElement('div')
  Object.defineProperty(contenidor, 'clientWidth', { value: 390 })
  Object.defineProperty(contenidor, 'clientHeight', { value: 640 })
  contenidor.addEventListener('click', clicAlMapa)
  contenidor.addEventListener('dblclick', dobleClicAlMapa)
  document.body.append(contenidor)
  gir = creaGirPeca(contenidor)
})

afterEach(() => {
  gir.destrueix()
  contenidor.remove()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('girPeca — vol', () => {
  it('avisa un sol cop, quan la peça torna al seu lloc', () => {
    expect(gir.comenca(opcions())).toBe(true)
    segons(DURADA_GIR - 0.1)
    expect(enAterrar).not.toHaveBeenCalled()
    segons(0.2)
    expect(enAterrar).toHaveBeenCalledTimes(1)
    segons(5)
    expect(enAterrar).toHaveBeenCalledTimes(1)
  })

  it('al darrere hi ha el nom i, si en té, el detall', () => {
    gir.comenca(opcions())
    segons(1)
    expect([...textos]).toEqual(['Osona'])
    gir.comenca(opcions({ nom: 'Bages', detall: 'Manresa' }))
    segons(1)
    expect([...textos]).toEqual(['Osona', 'Bages', 'Manresa'])
  })

  it('en acabar els efectes, treu el canvas', () => {
    gir.comenca(opcions())
    segons(DURADA_GIR + 0.5)
    expect(canvas()).not.toBeNull()
    segons(2)
    expect(canvas()).toBeNull()
  })

  it('amb el ritme ràpid, dura menys', () => {
    gir.comenca(opcions({ ritme: 0.5 }))
    segons(DURADA_GIR / 2 + 0.1)
    expect(enAterrar).toHaveBeenCalledTimes(1)
  })

  it('amb retard, s’enlaira (i aterra) més tard, sigui quin sigui el ritme', () => {
    for (const ritme of [1, 0.5]) {
      enAterrar.mockClear()
      gir.comenca(opcions({ ritme, retard: 0.3 }))
      segons(DURADA_GIR * ritme + 0.2)
      expect(enAterrar).not.toHaveBeenCalled()
      segons(0.2)
      expect(enAterrar).toHaveBeenCalledTimes(1)
    }
  })

  it('si encara arriben rajoles del mapa, també es veuen a la peça', () => {
    contenidor.innerHTML = '<div class="leaflet-tile-pane"><div class="leaflet-layer"></div></div>'
    const [primera, segona] = [0, 1].map(() => {
      const rajola = document.createElement('img')
      rajola.className = 'leaflet-tile'
      Object.defineProperty(rajola, 'naturalWidth', { value: 256 })
      contenidor.querySelector('.leaflet-layer')!.append(rajola)
      return rajola
    }) as [HTMLImageElement, HTMLImageElement]
    const copies = () => [primera, segona].map((r) => imatges.filter((i) => i === r).length)
    primera.classList.add('leaflet-tile-loaded')
    gir.comenca(opcions())
    segons(0.3)
    // Un sol cop, i no a cada fotograma.
    expect(copies()).toEqual([1, 0])
    segona.classList.add('leaflet-tile-loaded')
    segons(0.3)
    expect(copies()).toEqual([2, 1])
  })

  it('amb «redueix el moviment», ensenya el nom quiet i avisa igualment', () => {
    posaMoviment(true)
    expect(gir.comenca(opcions())).toBe(true)
    segons(0.9)
    expect(enAterrar).not.toHaveBeenCalled()
    segons(0.4)
    expect(enAterrar).toHaveBeenCalledTimes(1)
    segons(0.5)
    expect(canvas()).toBeNull()
  })

  it('un territori de menys d’un píxel també es pot girar', () => {
    for (const reduit of [false, true]) {
      posaMoviment(reduit)
      expect(gir.comenca(opcions({ contorn: [quadrat(100, 100, 0.5)] }))).toBe(true)
      expect(gir.acaba()).toBe(true)
    }
  })

  it('si no es pot pintar, ho diu i no avisa', () => {
    expect(gir.comenca(opcions({ contorn: [] }))).toBe(false)
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    expect(gir.comenca(opcions())).toBe(false)
    segons(5)
    expect(canvas()).toBeNull()
    expect(enAterrar).not.toHaveBeenCalled()
  })

  it('si pintar falla a mig vol, la peça aterra igualment', () => {
    gir.comenca(opcions())
    segons(0.5)
    errorDePintura = new Error('canvas perdut')
    // Cada fotograma falla: s'avança d'un en un.
    for (let i = 0; i < 200; i++) {
      try {
        vi.advanceTimersByTime(16)
      } catch {
        // L'error de cada fotograma.
      }
    }
    expect(enAterrar).toHaveBeenCalledTimes(1)
  })
})

describe('girPeca — escurçar i aturar', () => {
  it('acaba() la fa aterrar de cop, i només si n’hi ha una enlaire', () => {
    expect(gir.acaba()).toBe(false)
    gir.comenca(opcions())
    segons(0.1)
    expect(gir.acaba()).toBe(true)
    expect(enAterrar).toHaveBeenCalledTimes(1)
    expect(gir.acaba()).toBe(false)
    segons(5)
    expect(enAterrar).toHaveBeenCalledTimes(1)
  })

  it('escurca() també, però no si és un rebot de la mateixa resposta', () => {
    gir.escurca()
    gir.comenca(opcions())
    segons(0.15)
    gir.escurca()
    expect(enAterrar).not.toHaveBeenCalled()
    segons(0.3)
    gir.escurca()
    expect(enAterrar).toHaveBeenCalledTimes(1)
  })

  it('atura() (el mapa es mou) aterra i ho esborra tot de seguida', () => {
    gir.comenca(opcions())
    gir.atura()
    expect(enAterrar).toHaveBeenCalledTimes(1)
    expect(canvas()).toBeNull()
  })

  it('destrueix() ho esborra tot sense avisar', () => {
    gir.comenca(opcions())
    gir.destrueix()
    segons(5)
    expect(enAterrar).not.toHaveBeenCalled()
    expect(canvas()).toBeNull()
  })
})

describe('girPeca — tocs', () => {
  it('tocar amb la peça enlaire l’escurça, i al mapa no li arriba res', () => {
    gir.comenca(opcions())
    segons(0.6)
    clica()
    expect(enAterrar).toHaveBeenCalledTimes(1)
    expect(clicAlMapa).not.toHaveBeenCalled()
  })

  it('el segon toc d’un doble toc ni l’escurça ni fa zoom', () => {
    gir.comenca(opcions())
    segons(0.15)
    clica()
    canvas()!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    expect(enAterrar).not.toHaveBeenCalled()
    expect(dobleClicAlMapa).not.toHaveBeenCalled()
  })

  it('acabada d’aterrar, encara es queda els tocs un moment; després, ja no', () => {
    // Un error no deixa cap efecte: el canvas hi és només per als tocs.
    gir.comenca(opcions({ encert: false }))
    segons(0.6)
    clica()
    segons(0.15)
    clica()
    expect(clicAlMapa).not.toHaveBeenCalled()
    segons(0.3)
    expect(canvas()).toBeNull()

    // Amb un encert, el canvas segueix pintant l'ona però ja deixa passar els tocs.
    gir.comenca(opcions())
    segons(0.6)
    clica()
    segons(0.4)
    expect(canvas()!.style.pointerEvents).toBe('none')
    gir.comenca(opcions())
    expect(canvas()!.style.pointerEvents).toBe('auto')
  })
})

describe('girPeca — ona final', () => {
  it('ensenya tots els noms, des del de l’última resposta, i avisa un sol cop en acabar', () => {
    expect(gir.onaFinal(opcionsOna())).toBe(true)
    segons(0.5)
    expect([...textos]).toEqual(['Moianès'])
    for (let i = 0; i < 100 && textos.size < COMARQUES.length; i++) segons(0.1)
    expect(new Set(textos)).toEqual(new Set(COMARQUES))
    expect(enAcabar).not.toHaveBeenCalled()
    segons(5)
    expect(enAcabar).toHaveBeenCalledTimes(1)
    expect(canvas()).toBeNull()
  })

  it('amb una segona línia, també la pinta', () => {
    const [territori] = opcionsOna().territoris
    gir.onaFinal(opcionsOna({ territoris: [{ ...territori!, detall: 'Vic' }], primer: 0 }))
    segons(1)
    expect([...textos]).toEqual(['Osona', 'Vic'])
  })

  it('l’última peça ja és al seu lloc: només fan la volta les altres', () => {
    const DORS = '#f2b818'
    const [una, altra] = opcionsOna().territoris
    gir.onaFinal(opcionsOna({ territoris: [una!], primer: 0 }))
    segons(1.5)
    expect(colors).not.toContain(DORS)
    gir.atura()
    gir.onaFinal(opcionsOna({ territoris: [una!, altra!], primer: 0 }))
    segons(1.5)
    expect(colors).toContain(DORS)
  })

  it('en acabar, deixa anar la memòria de tots els canvas: a l’iPhone n’hi ha poca', () => {
    const ocupats = () => [...llencos].filter((c) => c.width > 0 || c.height > 0)
    gir.comenca(opcions())
    gir.acaba()
    gir.onaFinal(opcionsOna())
    segons(5)
    expect(ocupats().length).toBeGreaterThan(2)
    segons(5)
    expect(enAcabar).toHaveBeenCalledTimes(1)
    expect(ocupats()).toEqual([])
  })

  it('comença encara que l’última peça s’estigui assentant', () => {
    gir.comenca(opcions())
    gir.acaba()
    segons(0.2)
    expect(gir.onaFinal(opcionsOna())).toBe(true)
    expect(contenidor.querySelectorAll('canvas')).toHaveLength(1)
    segons(8)
    expect(enAcabar).toHaveBeenCalledTimes(1)
    expect(canvas()).toBeNull()
  })

  it('saltaOna() la fa acabar, però no de cop: primer s’esvaeix', () => {
    gir.onaFinal(opcionsOna())
    segons(1)
    gir.saltaOna()
    segons(0.15)
    expect(enAcabar).not.toHaveBeenCalled()
    // Tornar-hi no l'allarga.
    gir.saltaOna()
    segons(0.2)
    expect(enAcabar).toHaveBeenCalledTimes(1)
    expect(canvas()).toBeNull()
  })

  it('saltaOna() sense cap ona no fa res', () => {
    gir.saltaOna()
    gir.onaFinal(opcionsOna())
    segons(1)
    expect(enAcabar).not.toHaveBeenCalled()
  })

  it('si el mapa es mou, s’acaba de cop; si es destrueix, no avisa', () => {
    gir.onaFinal(opcionsOna())
    segons(1)
    gir.atura()
    expect(enAcabar).toHaveBeenCalledTimes(1)
    expect(canvas()).toBeNull()

    gir.onaFinal(opcionsOna())
    gir.destrueix()
    segons(8)
    expect(enAcabar).toHaveBeenCalledTimes(1)
    expect(canvas()).toBeNull()
  })

  it('si no es pot pintar, ho diu, no avisa i no hi deixa res', () => {
    const getContext = vi.mocked(HTMLCanvasElement.prototype.getContext)
    getContext.mockReturnValue(null)
    expect(gir.onaFinal(opcionsOna())).toBe(false)
    // Hi ha canvas per a la peça, però no per als de l'ona.
    let quants = 0
    getContext.mockImplementation(function (this: HTMLCanvasElement) {
      return ++quants > 3 ? null : contextFals.call(this)
    } as unknown as HTMLCanvasElement['getContext'])
    expect(gir.onaFinal(opcionsOna())).toBe(false)
    segons(8)
    expect(enAcabar).not.toHaveBeenCalled()
    expect(canvas()).toBeNull()
  })

  it('si pintar falla a mitja ona, s’acaba igualment', () => {
    gir.onaFinal(opcionsOna())
    segons(1)
    errorDePintura = new Error('canvas perdut')
    for (let i = 0; i < 300; i++) {
      try {
        vi.advanceTimersByTime(16)
      } catch {
        // L'error de cada fotograma.
      }
    }
    expect(enAcabar).toHaveBeenCalledTimes(1)
  })
})
