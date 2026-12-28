import { afterEach, beforeAll, beforeEach, describe, it, expect, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import CaixaResposta from '../CaixaResposta.vue'
import type { Candidat } from '@/data/partida'

const CANDIDATS: Candidat[] = [
  { codi: '21', nom: 'Mataró' },
  { codi: '41', nom: 'Granollers' },
  { codi: '24', nom: 'Vic' },
  { codi: '40', nom: 'Sabadell' },
  { codi: '40', nom: 'Terrassa' },
  { codi: '07', nom: 'Manresa' },
  { codi: '081121', nom: 'Manlleu' },
]

function muntar(opcionsPista: Candidat[] | null = null, candidats = CANDIDATS) {
  return mount(CaixaResposta, {
    props: {
      candidats,
      opcionsPista,
      placeholder: 'Escriu…',
      etiqueta: 'Resposta',
    },
    attachTo: document.body,
  })
}

// La pantalla (jsdom no en té): tàctil o no, i l'alçada (px) que en tapa el teclat.
function posaPantalla(tactil: boolean, teclat: number) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: tactil && consulta === '(pointer: coarse)',
  }))
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(700)
  vi.stubGlobal('visualViewport', { height: 700 - teclat, scale: 1 })
}
beforeEach(() => posaPantalla(false, 0))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// jsdom no implementa scrollIntoView (la caixa el fa servir en moure's amb
// les fletxes per mantenir el suggeriment ressaltat a la vista).
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn<() => void>()
})

describe('CaixaResposta.vue', () => {
  it('la llista surt a partir de la tercera lletra', async () => {
    const w = muntar()
    const llista = () => w.findAll('.joc-suggeriments button').map((b) => b.text())
    await w.find('input').setValue('MA')
    expect(llista()).toEqual([])
    await w.find('input').setValue('MAN')
    expect(llista()).toEqual(['Manlleu', 'Manresa'])
    w.unmount()
  })

  it('Enter amb un únic suggeriment el respon i buida la caixa', async () => {
    const w = muntar()
    const input = w.find('input')
    await input.setValue('grano')
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('respon')).toEqual([['41', 'Granollers']])
    expect((input.element as HTMLInputElement).value).toBe('')
    w.unmount()
  })

  it('Enter amb el text exacte respon encara que hi hagi més suggeriments', async () => {
    const w = muntar(null, [
      { codi: 'a', nom: 'Garrigàs' },
      { codi: 'b', nom: 'la Garriga' },
    ])
    const input = w.find('input')
    await input.setValue('garriga')
    expect(w.findAll('.joc-suggeriments button')).toHaveLength(2)
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('respon')).toEqual([['b', 'la Garriga']])
    w.unmount()
  })

  it('Enter amb un text ambigu no respon (no penalitza)', async () => {
    const w = muntar()
    const input = w.find('input')
    for (const text of ['ma', 'man']) {
      await input.setValue(text)
      await input.trigger('keydown', { key: 'Enter' })
    }
    expect(w.emitted('respon')).toBeUndefined()
    w.unmount()
  })

  it('les fletxes ressalten un suggeriment i Enter el respon', async () => {
    const w = muntar()
    const input = w.find('input')
    await input.setValue('man') // Manlleu, Manresa
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('respon')).toEqual([['07', 'Manresa']])
    w.unmount()
  })

  it('un codi amb dos noms respon igual amb qualsevol dels dos', async () => {
    const w = muntar()
    const input = w.find('input')
    await input.setValue('terrassa')
    await input.trigger('keydown', { key: 'Enter' })
    await input.setValue('sabadell')
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('respon')).toEqual([
      ['40', 'Terrassa'],
      ['40', 'Sabadell'],
    ])
    w.unmount()
  })

  it('amb la pista, les opcions substitueixen els suggeriments i responen en prémer', async () => {
    const w = muntar([
      { codi: '21', nom: 'Mataró' },
      { codi: '24', nom: 'Vic' },
    ])
    await w.find('input').setValue('man')
    expect(w.find('.joc-suggeriments').exists()).toBe(false)
    const opcions = w.findAll('.joc-opcions button')
    expect(opcions.map((b) => b.text())).toEqual(['Mataró', 'Vic'])
    await opcions[1]!.trigger('mousedown')
    expect(w.emitted('respon')).toEqual([['24', 'Vic']])
    w.unmount()
  })

  it('Enter sense res escrit avisa; amb la tecla mantinguda, ni avisa ni respon', async () => {
    const w = muntar()
    const input = w.find('input')
    await input.trigger('keydown', { key: 'Enter', repeat: true })
    expect(w.emitted('salta')).toBeUndefined()
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('salta')).toHaveLength(1)
    await input.setValue('vic')
    await input.trigger('keydown', { key: 'Enter', repeat: true })
    expect(w.emitted('respon')).toBeUndefined()
    w.unmount()
  })

  it('un avís se’n va en tornar a escriure, o sol al cap d’una estona', async () => {
    vi.useFakeTimers()
    const w = muntar()
    const avis = () => w.find('.joc-avis')
    w.vm.avisa({ nom: 'Granollers', detall: 'fora del Maresme' }, true)
    await nextTick()
    expect(avis().text()).toBe('Granollers · fora del Maresme')
    expect(avis().classes()).toContain('joc-avis--error')
    await w.find('input').setValue('m')
    expect(avis().exists()).toBe(false)

    await w.find('input').setValue('')
    w.vm.avisa({ nom: 'Mataró', detall: 'ja s’ha encertat' }, false)
    await vi.advanceTimersByTimeAsync(3000)
    expect(avis().classes()).not.toContain('joc-avis--error')
    expect(w.find('input').classes()).not.toContain('joc-resposta--sacseig')
    await vi.advanceTimersByTimeAsync(1000)
    expect(avis().exists()).toBe(false)
    w.unmount()
    vi.useRealTimers()
  })
})

describe('CaixaResposta.vue — el teclat del mòbil', () => {
  // Respon i diu si la caixa hi conserva el focus.
  async function respon() {
    const w = muntar()
    const input = w.find<HTMLInputElement>('input')
    input.element.focus()
    await input.setValue('vic')
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('respon')).toEqual([['24', 'Vic']])
    const enfocada = document.activeElement === input.element
    w.unmount()
    return enfocada
  }

  it('s’amaga en respondre, que si no taparia el mapa', async () => {
    posaPantalla(true, 300)
    expect(await respon()).toBe(false)
  })

  it('amb ratolí, o amb un teclat de debò, el focus no es mou de la caixa', async () => {
    expect(await respon()).toBe(true)
    posaPantalla(true, 55)
    expect(await respon()).toBe(true)
  })

  it('i només surt en tocar la caixa', () => {
    const enfocada = (tactil: boolean) => {
      posaPantalla(tactil, 0)
      const w = muntar()
      w.vm.focus()
      const actiu = document.activeElement === w.find('input').element
      w.unmount()
      return actiu
    }
    expect(enfocada(true)).toBe(false)
    expect(enfocada(false)).toBe(true)
  })
})
