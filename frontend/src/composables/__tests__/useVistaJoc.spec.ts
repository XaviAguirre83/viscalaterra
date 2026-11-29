import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import ca from '@/i18n/locales/ca.json'
import { useVistaJoc, type MotorJocStore } from '../useVistaJoc'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })

// Joc de prova: només el que fan servir la pausa i la sortida.
function jocDeProva(fase: string, encertades: number) {
  return reactive({
    fase,
    partida: {
      pendents: ['b'],
      objectiu: 'a',
      encertades: Array.from({ length: encertades }, (_, i) => `e${i}`),
      errors: 0,
      intentsRonda: 0,
    },
    pausada: false,
    esMultijugador: false,
    pausa: vi.fn<() => void>(),
    repren: vi.fn<() => void>(),
  })
}

let joc: ReturnType<typeof jocDeProva>
let vista: ReturnType<typeof useVistaJoc>
let router: Router
const obreConfiguracio = vi.fn<() => void>()

const VistaJoc = defineComponent({
  setup() {
    vista = useVistaJoc(joc as unknown as MotorJocStore, {
      ambResposta: () => false,
      focusResposta: () => {},
      obreConfiguracio,
    })
    return () => h('div', 'joc')
  },
})

// Munta la vista del joc a /joc, amb una altra secció (/llocs) on anar.
async function muntaAlJoc(fase = 'partida', encertades = 1) {
  joc = jocDeProva(fase, encertades)
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/joc', component: VistaJoc },
      { path: '/llocs', component: { render: () => h('div', 'llocs') } },
    ],
  })
  await router.push('/joc')
  mount(RouterView, { global: { plugins: [router, i18n] } })
  await flushPromises()
}

const ruta = () => router.currentRoute.value.path

beforeEach(() => {
  obreConfiguracio.mockClear()
  // jsdom no té matchMedia: ni horitzontal ni mòbil.
  window.matchMedia = vi.fn<typeof window.matchMedia>().mockReturnValue({
    matches: false,
    addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
    removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
  } as unknown as MediaQueryList)
})

describe('useVistaJoc — sortir de la vista en plena partida', () => {
  it('amb progrés, la navegació s’atura, es demana confirmació i la partida es pausa', async () => {
    await muntaAlJoc()
    await router.push('/llocs')
    await flushPromises()
    expect(ruta()).toBe('/joc')
    expect(vista.confirmantSortida.value).toBe(true)
    expect(joc.pausa).toHaveBeenCalled()
  })

  it('si es confirma, segueix cap a on anava', async () => {
    await muntaAlJoc()
    await router.push('/llocs')
    await flushPromises()
    vista.confirmaSortida()
    await flushPromises()
    expect(ruta()).toBe('/llocs')
    expect(obreConfiguracio).not.toHaveBeenCalled()
  })

  it('si es continua, la partida segueix on era i es torna a preguntar a la propera', async () => {
    await muntaAlJoc()
    await router.push('/llocs')
    await flushPromises()
    vista.continuaPartida()
    await flushPromises()
    expect(ruta()).toBe('/joc')
    expect(vista.confirmantSortida.value).toBe(false)
    expect(joc.repren).toHaveBeenCalled()

    await router.push('/llocs')
    await flushPromises()
    expect(ruta()).toBe('/joc')
    expect(vista.confirmantSortida.value).toBe(true)
  })

  it('sense res jugat, o fora de la partida, surt sense preguntar', async () => {
    await muntaAlJoc('partida', 0)
    await router.push('/llocs')
    await flushPromises()
    expect(ruta()).toBe('/llocs')

    await muntaAlJoc('configuracio', 1)
    await router.push('/llocs')
    await flushPromises()
    expect(ruta()).toBe('/llocs')
  })

  it('«Surt» (sense navegar) torna al wizard, com fins ara', async () => {
    await muntaAlJoc()
    vista.demanaSortida()
    expect(vista.confirmantSortida.value).toBe(true)
    vista.confirmaSortida()
    expect(obreConfiguracio).toHaveBeenCalledTimes(1)
    expect(ruta()).toBe('/joc')
  })
})
