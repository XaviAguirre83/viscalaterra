import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import SaltaOna from '../SaltaOna.vue'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })
const salta = vi.fn<() => void>()
const munta = () =>
  mount(SaltaOna, {
    props: { onSalta: salta },
    attachTo: document.body,
    global: { plugins: [i18n] },
  })

enableAutoUnmount(afterEach)
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  salta.mockClear()
  vi.useRealTimers()
})

describe('SaltaOna', () => {
  it('el botó té el focus d’entrada i la salta des del primer moment', async () => {
    const boto = munta().find('button')
    expect(document.activeElement).toBe(boto.element)
    expect(boto.text()).toBe('Mostra els resultats')
    await boto.trigger('click')
    expect(salta).toHaveBeenCalledTimes(1)
  })

  it('tocar el mapa també, però no amb els tocs que venien de l’última peça', async () => {
    const capa = munta()
    await capa.trigger('click')
    vi.advanceTimersByTime(1000)
    await capa.trigger('click')
    expect(salta).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    await capa.trigger('click')
    expect(salta).toHaveBeenCalledTimes(1)
  })

  it('Esc també, i només mentre hi és', () => {
    const capa = munta()
    const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    esc()
    expect(salta).toHaveBeenCalledTimes(1)
    capa.unmount()
    esc()
    expect(salta).toHaveBeenCalledTimes(1)
  })

  it('la tecla de retorn que venia de l’última peça, o que encara es prem, no prem el botó', () => {
    const boto = munta().find('button').element
    // `false`: l'acció de la tecla (prémer el botó) queda anul·lada.
    const prem = (key: string, repeat = false) =>
      boto.dispatchEvent(new KeyboardEvent('keydown', { key, repeat, cancelable: true }))
    expect(prem('Enter')).toBe(false)
    expect(prem('Tab')).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(prem('Enter', true)).toBe(false)
    expect(prem('Enter')).toBe(true)
  })
})
