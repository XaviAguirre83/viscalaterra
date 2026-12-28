import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import HudPartida from '../HudPartida.vue'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })
const jugador = (nom: string) => ({
  nom,
  color: '#2b6cb0',
  conquestes: [],
  errors: 0,
  encertsAmbPista: 0,
  pistes: 0,
  tempsMs: 0,
})

enableAutoUnmount(afterEach)

// A qui es pot treure el nom si la pantalla és justa (quan, ho diu el CSS).
function resumibles(noms: string[], tornActual: number) {
  const hud = mount(HudPartida, {
    props: {
      encertats: 0,
      total: 43,
      crono: '00:00',
      jugadors: noms.map(jugador),
      tornActual,
      ratxa: 0,
      errors: 0,
      pistes: null,
      intentsRestants: null,
      pistaDisponible: true,
      passaDisponible: true,
    },
    global: { plugins: [i18n] },
  })
  return hud.findAll('.joc-xip__jugador--resumible').map((j) => j.get('.joc-xip__nomjug').text())
}

describe('HudPartida — els noms dels jugadors', () => {
  it('amb tres o quatre, es pot treure el de qui no té el torn', () => {
    expect(resumibles(['Anna', 'Biel', 'Carla'], 0)).toEqual(['Biel', 'Carla'])
    expect(resumibles(['Anna', 'Biel', 'Carla', 'Dani'], 2)).toEqual(['Anna', 'Biel', 'Dani'])
  })

  it('amb dos no cal: hi caben tots dos', () => {
    expect(resumibles(['Anna', 'Biel'], 0)).toEqual([])
  })
})
