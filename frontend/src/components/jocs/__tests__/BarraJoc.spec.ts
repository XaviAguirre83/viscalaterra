import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import BarraJoc from '../BarraJoc.vue'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })

enableAutoUnmount(afterEach)

function rotul(context: string) {
  const barra = mount(BarraJoc, {
    props: { context, clauPregunta: '1', mostraPregunta: true, jugador: null },
    global: { plugins: [i18n] },
  })
  return barra.get('.joc-barra__context')
}

describe('BarraJoc — on es juga', () => {
  it('es llegeix sencer, i el verb va a part (en mòbil no hi cap)', () => {
    const r = rotul('municipis del Maresme (Comarca)')
    expect(r.text().replace(/\u00a0/g, ' ')).toBe('Jugant a municipis del Maresme (Comarca)')
    expect(r.get('.joc-barra__verb').text()).toBe('Jugant a')
  })

  // En mòbil només es veu la primera línia.
  it('la línia només es pot partir davant del tipus de territori', () => {
    const trossos = (context: string) =>
      rotul(context)
        .element.lastChild!.textContent!.trim()
        .split(' ')
        .map((t) => t.replace(/\u00a0/g, ' '))
    expect(trossos('municipis del Camp de Tarragona (Vegueria)')).toEqual([
      'municipis del Camp de Tarragona',
      '(Vegueria)',
    ])
    expect(trossos('municipis de tota Catalunya')).toEqual(['municipis de tota Catalunya'])
  })
})
