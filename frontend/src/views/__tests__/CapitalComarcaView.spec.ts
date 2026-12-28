// (La vista fa servir Intl.ListFormat, que els tipus dels tests no porten.)
/// <reference lib="es2021.intl" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import { useCapitalComarcaStore } from '@/stores/capitalComarca'
import { useTerritorisStore } from '@/stores/territoris'
import type { ModalitatCapitals } from '@/data/capitalComarca'
import CapitalComarcaView from '../CapitalComarcaView.vue'
import { mapa } from './mapaSimulat'

// El que és propi d'aquest joc: què ensenya la peça que es gira, i què en depèn a la
// vista. El que és comú (el rellotge, respondre amb una peça enlaire, el teclat, l'ona
// final…) es prova a GeoFreakView.spec.ts.

vi.mock('@/components/mapa/MapaLeaflet.vue', () => import('./mapaSimulat'))

const COMARQUES = [
  { codi: '07', nom: 'Bages', municipis: [], capitals: ['Manresa'] },
  { codi: '21', nom: 'Maresme', municipis: [], capitals: ['Mataró'] },
  { codi: '40', nom: 'Vallès Occidental', municipis: [], capitals: ['Sabadell', 'Terrassa'] },
]

let w: VueWrapper
let joc: ReturnType<typeof useCapitalComarcaStore>

// Partida ja començada, amb aquestes comarques per encertar.
async function comenca(modalitat: ModalitatCapitals, objectius = ['21']) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: CapitalComarcaView }],
  })
  await router.push('/')
  w = mount(RouterView, {
    global: {
      plugins: [router, createI18n({ legacy: false, locale: 'ca', messages: { ca } })],
      stubs: { PanellFiltres: { render: () => h('nav') }, ModalResultats: true },
    },
  })
  await flushPromises()
  joc.defineixModalitat(modalitat)
  joc.comencaPartida(objectius)
  await flushPromises()
}

async function escriu(text: string) {
  const caixa = w.find('.joc-pregunta input')
  await caixa.setValue(text)
  await caixa.trigger('keydown', { key: 'Enter' })
  await flushPromises()
}
async function aterra() {
  mapa.acabaGir()
  await flushPromises()
}
async function prem(text: string) {
  await w
    .findAll('button')
    .find((b) => b.text().includes(text))!
    .trigger('click')
  await flushPromises()
}
const anunci = () => w.find('p.joc-sr-only').text()

enableAutoUnmount(afterEach)

beforeEach(() => {
  setActivePinia(createPinia())
  joc = useCapitalComarcaStore()
  useTerritorisStore().arbre = [{ codi: '08', nom: 'Barcelona', comarques: COMARQUES }]
  mapa.reinicia()
  window.matchMedia = vi.fn<typeof window.matchMedia>().mockReturnValue({
    matches: false,
    addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
    removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
  } as unknown as MediaQueryList)
})

describe('CapitalComarcaView — la peça que es gira', () => {
  // Què s'escriu, i què duu la peça: en gran, el que s'havia de respondre.
  it.each([
    ['quinaCapital', 'mataro', { nom: 'Mataró', detall: 'Maresme' }],
    ['quinaComarca', 'maresme', { nom: 'Maresme', detall: 'Mataró' }],
  ] as const)('%s: en encertar, ensenya la parella, i compta en aterrar', async (m, text, dors) => {
    await comenca(m)
    await escriu(text)
    expect(mapa.giraPeca).toHaveBeenCalledExactlyOnceWith(
      '21',
      expect.objectContaining({ ...dors, encert: true })
    )
    expect(joc.pausada).toBe(true)
    expect(joc.partida!.encertades).toEqual([])
    await aterra()
    expect(joc.partida!.encertades).toEqual(['21'])
    expect(anunci()).toBe('Correcte!')
  })

  it.each([
    ['quinaCapital', 'manresa', { nom: 'Manresa', detall: 'Bages' }],
    ['quinaComarca', 'bages', { nom: 'Bages', detall: 'Manresa' }],
  ] as const)('%s: en fallar, la de la comarca que s’ha dit', async (m, text, dors) => {
    await comenca(m)
    await escriu(text)
    expect(mapa.giraPeca).toHaveBeenCalledExactlyOnceWith(
      '07',
      expect.objectContaining({ ...dors, encert: false })
    )
    await aterra()
    expect(joc.partida).toMatchObject({ objectiu: '21', encertades: [], errors: 1 })
    expect(anunci()).toBe(`Incorrecte, torna-ho a provar. ${dors.nom}: ${dors.detall}.`)
  })

  it('el Vallès Occidental hi duu les dues capitals, s’escrigui la que s’escrigui', async () => {
    const parella = { nom: 'Sabadell i Terrassa', detall: 'Vallès Occidental', encert: true }
    for (const capital of ['Sabadell', 'Terrassa']) {
      await comenca('quinaCapital', ['40'])
      await escriu(capital)
      expect(mapa.giraPeca).toHaveBeenLastCalledWith('40', expect.objectContaining(parella))
      await aterra()
      expect(joc.partida!.encertades).toEqual(['40'])
      w.unmount()
    }
  })

  it('no la tapa l’anunci de la ronda, i la tecla de retorn l’escurça', async () => {
    await comenca('quinaCapital', ['21', '07'])
    expect(w.find('.joc-anunci').exists()).toBe(true)
    await escriu(joc.partida!.objectiu === '21' ? 'Mataró' : 'Manresa')
    expect(w.find('.joc-anunci').exists()).toBe(false)
    await escriu('')
    expect(joc.partida!.encertades).toHaveLength(1)
    expect(mapa.giraPeca).toHaveBeenCalledTimes(1)
  })
})

describe('CapitalComarcaView — la pista', () => {
  it('en triar una opció es tanquen, i el mapa es reenquadra abans que la peça s’enlairi', async () => {
    await comenca('quinaCapital')
    const marge = (): number =>
      w.findComponent({ name: 'MapaLeaflet' }).props('modeJoc').marges.dalt
    const sensePista = marge()
    await prem('Pista')
    expect(marge()).toBeGreaterThan(sensePista)
    let enEnlairarSe = NaN
    mapa.giraPeca.mockImplementationOnce(() => {
      enEnlairarSe = marge()
      return true
    })
    await w.find('.joc-opcions button').trigger('mousedown')
    await flushPromises()
    expect(enEnlairarSe).toBe(sensePista)
    expect(w.find('.joc-opcions').exists()).toBe(false)
  })

  it('demanada amb una peça enlaire, no gasta la de la pregunta següent', async () => {
    await comenca('quinaComarca', ['21', '07'])
    const encertada = joc.partida!.objectiu!
    await escriu(encertada === '21' ? 'Maresme' : 'Bages')
    await prem('Pista')
    expect(joc.partida!.encertades).toEqual([encertada])
    expect(joc.pista).toBeNull()
    await prem('Pista')
    expect(joc.pista).toContain(joc.partida!.objectiu)
  })
})

it('CapitalComarcaView — en acabar, primer l’ona final i després els resultats', async () => {
  const resultats = () => w.findComponent({ name: 'ModalResultats' }).exists()
  await comenca('quinaCapital')
  await escriu('Mataró')
  expect(mapa.onaFinal).not.toHaveBeenCalled()
  await aterra()
  expect(mapa.onaFinal).toHaveBeenCalledTimes(1)
  expect(resultats()).toBe(false)
  await w.find('.joc-salta button').trigger('click')
  expect(mapa.saltaOna).toHaveBeenCalledTimes(1)
  expect(resultats()).toBe(true)
})
