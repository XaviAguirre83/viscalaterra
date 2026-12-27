// (La vista fa servir Intl.ListFormat, que els tipus dels tests no porten.)
/// <reference lib="es2021.intl" />
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import { useCapitalComarcaStore } from '@/stores/capitalComarca'
import { useTerritorisStore } from '@/stores/territoris'
import CapitalComarcaView from '../CapitalComarcaView.vue'

// Que l'ona final també hi sigui en aquest joc; com funciona es prova a
// GeoFreakView.spec.ts. El mapa és simulat.
const mapa = vi.hoisted(() => {
  let enAcabar: (() => void) | null = null
  const onaFinal = vi.fn<(avisa: () => void) => boolean>((avisa) => {
    enAcabar = avisa
    return true
  })
  return { onaFinal, saltaOna: vi.fn<() => void>(() => enAcabar?.()) }
})

vi.mock('@/components/mapa/MapaLeaflet.vue', async () => {
  const { defineComponent } = await import('vue')
  return {
    default: defineComponent({
      name: 'MapaLeaflet',
      setup(_, { expose }) {
        expose({ ...mapa, flaixJoc: vi.fn<() => void>() })
        return () => null
      },
    }),
  }
})

enableAutoUnmount(afterEach)

beforeEach(() => {
  setActivePinia(createPinia())
  const maresme = { codi: '21', nom: 'Maresme', municipis: [], capitals: ['Mataró'] }
  useTerritorisStore().arbre = [{ codi: '08', nom: 'Barcelona', comarques: [maresme] }]
  window.matchMedia = vi.fn<typeof window.matchMedia>().mockReturnValue({
    matches: false,
    addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
    removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
  } as unknown as MediaQueryList)
})

it('en completar la partida, primer l’ona final i després els resultats', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: CapitalComarcaView }],
  })
  await router.push('/')
  const w = mount(RouterView, {
    global: {
      plugins: [router, createI18n({ legacy: false, locale: 'ca', messages: { ca } })],
      stubs: { PanellFiltres: { render: () => h('nav') }, ModalResultats: true },
    },
  })
  await flushPromises()
  const resultats = () => w.findComponent({ name: 'ModalResultats' }).exists()
  const joc = useCapitalComarcaStore()
  joc.defineixModalitat('quinaCapital')
  joc.comencaPartida(['21'])
  await flushPromises()
  joc.respon('21')
  await flushPromises()
  expect(mapa.onaFinal).toHaveBeenCalledTimes(1)
  expect(resultats()).toBe(false)

  await w.find('.joc-salta button').trigger('click')
  expect(mapa.saltaOna).toHaveBeenCalledTimes(1)
  expect(resultats()).toBe(true)
})
