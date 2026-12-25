import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DURADA_GIR } from '@/data/peca3d'
import type { Poligon } from '@/data/puntEtiqueta'
import { creaGirPeca, type GirPeca, type OpcionsGir } from '../girPeca'

// El dibuix no es pot comprovar a jsdom (no té canvas): aquí es comprova quan
// aterra la peça, que avisi un sol cop, què passa amb els tocs i que no quedi
// res a la pàgina en acabar.

// Context 2D de mentida: accepta qualsevol crida, i pot fer veure que falla.
let errorDePintura: Error | null = null
function contextFals(this: HTMLCanvasElement): CanvasRenderingContext2D {
  const propietats: Record<string, unknown> = {
    canvas: this,
    measureText: (text: string) => ({ width: text.length * 55 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    clearRect: () => {
      if (errorDePintura) throw errorDePintura
    },
  }
  return new Proxy(propietats, {
    get: (o, clau) => (clau in o ? o[clau as string] : () => {}),
    set: () => true,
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
