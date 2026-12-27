import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import { useGeofreakStore } from '@/stores/geofreak'
import { useTerritorisStore } from '@/stores/territoris'
import GeoFreakView from '../GeoFreakView.vue'

// «On és...?»: el que passa entre tocar un territori i que la resposta compti.
// El mapa és simulat: la peça es queda enlaire fins que la prova la fa aterrar.
const mapa = vi.hoisted(() => {
  let enAterrar: (() => void) | null = null
  const acabaGir = vi.fn<() => boolean>(() => {
    const aterra = enAterrar
    enAterrar = null
    aterra?.()
    return aterra !== null
  })
  const giraPeca = vi.fn<(codi: string, opcions: { enAterrar: () => void }) => boolean>(
    (_codi, opcions) => {
      enAterrar = opcions.enAterrar
      return true
    }
  )
  // L'ona final dura fins que la prova la fa acabar (o la salta el jugador).
  let enAcabar: (() => void) | null = null
  const onaFinal = vi.fn<(enAcabar: () => void) => boolean>((avisa) => {
    enAcabar = avisa
    return true
  })
  const saltaOna = vi.fn<() => void>(() => enAcabar?.())
  return { giraPeca, acabaGir, onaFinal, saltaOna, oblida: () => (enAterrar = enAcabar = null) }
})

vi.mock('@/components/mapa/MapaLeaflet.vue', async () => {
  const { defineComponent, h: crea } = await import('vue')
  return {
    default: defineComponent({
      name: 'MapaLeaflet',
      props: { modeJoc: { type: Object, default: null } },
      emits: ['clicJoc'],
      setup(_, { expose }) {
        const { giraPeca, acabaGir, onaFinal, saltaOna } = mapa
        expose({ giraPeca, acabaGir, onaFinal, saltaOna, flaixJoc: vi.fn<() => void>() })
        return () => crea('div', { class: 'mapa' })
      },
    }),
  }
})

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })

const PROVINCIES: [string, string][] = [
  ['08', 'Barcelona'],
  ['17', 'Girona'],
  ['25', 'Lleida'],
  ['43', 'Tarragona'],
]
const codis = PROVINCIES.map(([codi]) => codi)
const nomDe = new Map(PROVINCIES)

let w: VueWrapper
let geofreak: ReturnType<typeof useGeofreakStore>

async function munta() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/jocs/geofreak', component: GeoFreakView },
      { path: '/llocs', component: { render: () => h('div', 'llocs') } },
    ],
  })
  await router.push('/jocs/geofreak')
  w = mount(RouterView, {
    global: {
      plugins: [router, i18n],
      stubs: {
        PanellFiltres: {
          setup:
            (_, { slots }) =>
            () =>
              h('nav', slots.default?.()),
        },
        ModalResultats: true,
      },
    },
  })
  await flushPromises()
}

// Partida de «On és...?» amb les quatre províncies, ja començada.
async function comenca(jugadors = [{ nom: '', color: '' }], objectius = codis) {
  await munta()
  geofreak.defineixModalitat('onEs')
  geofreak.defineixNivell(objectius === codis ? 0 : 8)
  geofreak.defineixJugadors(jugadors)
  geofreak.comencaPartida(objectius)
  await flushPromises()
}

async function toca(codi: string) {
  w.findComponent({ name: 'MapaLeaflet' }).vm.$emit('clicJoc', codi, nomDe.get(codi))
  await flushPromises()
}
async function aterra() {
  mapa.acabaGir()
  await flushPromises()
}
async function prem(text: string) {
  const boto = w.findAll('button').find((b) => b.text().includes(text))!
  await boto.trigger('click')
  await flushPromises()
}

const objectiu = () => geofreak.partida!.objectiu!
const unaAltra = () => codis.find((c) => c !== objectiu())!
const pregunta = () => w.find('nav strong').text()
const anunci = () => w.find('p.joc-sr-only').text()
const opcionsGir = () => mapa.giraPeca.mock.lastCall![1]
const resultats = () => w.findComponent({ name: 'ModalResultats' }).exists()

enableAutoUnmount(afterEach)

beforeEach(() => {
  setActivePinia(createPinia())
  geofreak = useGeofreakStore()
  useTerritorisStore().arbre = PROVINCIES.map(([codi, nom]) => ({ codi, nom, comarques: [] }))
  mapa.oblida()
  mapa.giraPeca.mockClear()
  mapa.onaFinal.mockClear()
  window.matchMedia = vi.fn<typeof window.matchMedia>().mockReturnValue({
    matches: false,
    addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
    removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
  } as unknown as MediaQueryList)
})

describe('GeoFreakView — respondre tocant el mapa', () => {
  it('la resposta compta, i surt la pregunta següent, quan la peça torna al seu lloc', async () => {
    await comenca()
    const [codi, nom] = [objectiu(), nomDe.get(objectiu())!]
    expect(pregunta()).toBe(nom)
    await toca(codi)
    expect(mapa.giraPeca).toHaveBeenCalledTimes(1)
    expect(mapa.giraPeca.mock.lastCall![0]).toBe(codi)
    expect(opcionsGir()).toMatchObject({ nom, encert: true, color: null, ritme: 1 })
    // Enlaire: rellotge parat i la mateixa pregunta.
    expect(geofreak.pausada).toBe(true)
    expect(geofreak.partida!.encertades).toEqual([])
    expect(pregunta()).toBe(nom)

    await aterra()
    expect(geofreak.pausada).toBe(false)
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(pregunta()).not.toBe(nom)
    expect(anunci()).toBe('Correcte!')
  })

  it('en fallar, la peça ensenya el nom del territori tocat i també es diu per text', async () => {
    await comenca()
    const tocada = unaAltra()
    await toca(tocada)
    expect(opcionsGir()).toMatchObject({ nom: nomDe.get(tocada), encert: false })
    expect(geofreak.partida!.errors).toBe(0)
    await aterra()
    expect(geofreak.partida!.errors).toBe(1)
    expect(anunci()).toContain(`Has tocat: ${nomDe.get(tocada)}.`)
  })

  it('l’anunci de la ronda no tapa la peça', async () => {
    await comenca()
    expect(w.find('.joc-anunci').exists()).toBe(true)
    await toca(unaAltra())
    expect(w.find('.joc-anunci').exists()).toBe(false)
  })

  it('si la peça no es pot girar, la resposta compta de seguida', async () => {
    await comenca()
    mapa.giraPeca.mockReturnValueOnce(false)
    const codi = objectiu()
    await toca(codi)
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(geofreak.pausada).toBe(false)
  })

  it('si l’animació falla, la partida no s’encalla', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {})
    await comenca()
    mapa.giraPeca.mockImplementationOnce(() => {
      throw new Error('geometria estranya')
    })
    await toca(unaAltra())
    expect(consola).toHaveBeenCalled()
    expect(geofreak.partida!.errors).toBe(1)
    expect(geofreak.pausada).toBe(false)
    consola.mockRestore()
  })

  it('en multijugador, la peça es pinta del color de qui la conquereix', async () => {
    await comenca([
      { nom: 'Anna', color: '#111111' },
      { nom: 'Biel', color: '#222222' },
    ])
    await toca(objectiu())
    expect(opcionsGir()).toMatchObject({ color: '#111111' })
    await aterra()
    await toca(objectiu())
    expect(opcionsGir()).toMatchObject({ color: '#222222' })
  })

  it('amb molts territoris, la peça va més de pressa', async () => {
    await comenca(
      undefined,
      Array.from({ length: 100 }, (_, i) => `m${i}`)
    )
    await toca(objectiu())
    expect(opcionsGir()).toMatchObject({ ritme: 0.7 })
  })

  it('l’última encertada acaba la partida en aterrar', async () => {
    await comenca(undefined, codis.slice(0, 1))
    await toca(codis[0]!)
    expect(geofreak.fase).toBe('partida')
    await aterra()
    expect(geofreak.fase).toBe('resultats')
  })
})

describe('GeoFreakView — l’ona final', () => {
  async function completa() {
    await comenca(undefined, codis.slice(0, 1))
    await toca(codis[0]!)
    await aterra()
  }

  it('els resultats surten quan s’acaba l’ona', async () => {
    await completa()
    expect(mapa.onaFinal).toHaveBeenCalledTimes(1)
    expect(resultats()).toBe(false)
    // El HUD de la partida ja no hi és.
    expect(w.findAll('button').some((b) => b.text().includes('Surt'))).toBe(false)
    mapa.saltaOna()
    await flushPromises()
    expect(resultats()).toBe(true)
  })

  it('es pot saltar amb el botó o amb Esc', async () => {
    await completa()
    await prem('Mostra els resultats')
    expect(resultats()).toBe(true)
    w.unmount()

    await completa()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(resultats()).toBe(true)
  })

  it('si no n’hi ha, els resultats surten de seguida', async () => {
    mapa.onaFinal.mockReturnValueOnce(false)
    await completa()
    expect(resultats()).toBe(true)
  })

  it('torna a sortir a la partida següent', async () => {
    await completa()
    await prem('Mostra els resultats')
    w.findComponent({ name: 'ModalResultats' }).vm.$emit('rejuga')
    await flushPromises()
    geofreak.comencaPartida(codis.slice(0, 1))
    await flushPromises()
    await toca(codis[0]!)
    await aterra()
    expect(mapa.onaFinal).toHaveBeenCalledTimes(2)
    expect(resultats()).toBe(false)
  })
})

describe('GeoFreakView — Pista, Passa i Surt amb una peça enlaire', () => {
  it('Passa: si la resposta era bona, no fa passar la pregunta nova', async () => {
    await comenca()
    const passaRonda = vi.spyOn(geofreak, 'passaRonda')
    const codi = objectiu()
    await toca(codi)
    await prem('Passa')
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(passaRonda).not.toHaveBeenCalled()
  })

  it('Passa: si s’ha fallat i la pregunta és la mateixa, la passa', async () => {
    await comenca()
    const abans = objectiu()
    await toca(unaAltra())
    await prem('Passa')
    expect(geofreak.partida!.errors).toBe(1)
    expect(objectiu()).not.toBe(abans)
  })

  it('Pista: el mateix criteri', async () => {
    await comenca()
    await toca(objectiu())
    await prem('Pista')
    expect(geofreak.pista).toBeNull()

    await toca(unaAltra())
    await prem('Pista')
    expect(geofreak.pista).toContain(objectiu())
  })

  it('Surt: primer compta la resposta, i com que ja hi ha progrés, demana confirmació', async () => {
    await comenca()
    const codi = objectiu()
    await toca(codi)
    await prem('Surt')
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(geofreak.pausada).toBe(true)
    expect(w.find('[role="alertdialog"], [role="dialog"]').exists()).toBe(true)
  })
})
