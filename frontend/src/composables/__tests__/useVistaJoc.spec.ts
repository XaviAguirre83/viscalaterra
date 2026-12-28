import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import ca from '@/i18n/locales/ca.json'
import type { ResultatRonda } from '@/data/partida'
import { useVistaJoc, type MotorJocStore, type OpcionsVistaJoc } from '../useVistaJoc'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })

// Joc de prova: només el que fan servir la pausa, les respostes i la sortida.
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
    jugadorActual: null,
    tornActual: 0,
    totalObjectius: 2,
    ratxa: 0,
    respon: vi.fn<(codi: string) => ResultatRonda>(() => 'encert'),
    pausa: vi.fn<() => void>(),
    repren: vi.fn<() => void>(),
  })
}

let joc: ReturnType<typeof jocDeProva>
let vista: ReturnType<typeof useVistaJoc>
let router: Router
const obreConfiguracio = vi.fn<() => void>()
type Mapa = NonNullable<OpcionsVistaJoc['mapa']['value']>
type Caixa = NonNullable<OpcionsVistaJoc['caixa']['value']>
// El mapa: la peça es queda enlaire fins que se la fa aterrar. Sense ona final, si la
// prova no diu el contrari.
let enAterrar: (() => void) | null = null
const acabaGir = vi.fn<Mapa['acabaGir']>(() => {
  const aterra = enAterrar
  enAterrar = null
  aterra?.()
  return aterra !== null
})
const giraPeca = vi.fn<Mapa['giraPeca']>((_codi, opcions) => {
  enAterrar = opcions.enAterrar
  return true
})
const onaFinal = vi.fn<Mapa['onaFinal']>()
const saltaOna = vi.fn<Mapa['saltaOna']>()
const mapa = ref<Mapa>({ giraPeca, acabaGir, onaFinal, saltaOna })
// Sense caixa, es respon tocant el mapa.
const caixa = ref<Caixa | null>(null)
const caixaFalsa = (): Caixa => ({
  focus: vi.fn<Caixa['focus']>(),
  neteja: vi.fn<Caixa['neteja']>(),
  sacseja: vi.fn<Caixa['sacseja']>(),
  avisa: vi.fn<Caixa['avisa']>(),
})

const VistaJoc = defineComponent({
  setup() {
    vista = useVistaJoc(joc as unknown as MotorJocStore, {
      mapa,
      caixa,
      dors: (codi) => ({ nom: `nom de ${codi}`, detall: caixa.value ? 'detall' : undefined }),
      foraDeJoc: (codi) => (codi === 'x' ? 'fora d’aquí' : null),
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
let pantalla: { matches: boolean } & Pick<
  MediaQueryList,
  'addEventListener' | 'removeEventListener'
>

beforeEach(() => {
  obreConfiguracio.mockClear()
  enAterrar = null
  acabaGir.mockClear()
  giraPeca.mockClear()
  caixa.value = null
  onaFinal.mockReset().mockReturnValue(false)
  // jsdom no té matchMedia: ni horitzontal ni mòbil.
  pantalla = {
    matches: false,
    addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
    removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
  }
  window.matchMedia = vi
    .fn<typeof window.matchMedia>()
    .mockReturnValue(pantalla as unknown as MediaQueryList)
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

// La peça enlaire: la resposta ja està donada, però encara no compta. (Com es respon,
// amb el mapa o la caixa de cada joc, es prova a GeoFreakView i a CapitalComarcaView.)
describe('useVistaJoc — mentre es mostra una resposta', () => {
  it('el rellotge és parat, i torna a córrer quan compta', async () => {
    await muntaAlJoc()
    await vista.respon('a', 'A')
    expect(vista.mostrantResposta.value).toBe(true)
    expect(joc.pausa).toHaveBeenCalledTimes(1)
    expect(joc.repren).not.toHaveBeenCalled()
    expect(joc.respon).not.toHaveBeenCalled()
    acabaGir()
    expect(vista.mostrantResposta.value).toBe(false)
    expect(joc.repren).toHaveBeenCalledTimes(1)
    expect(joc.respon).toHaveBeenCalledExactlyOnceWith('a')
  })

  it('si mentrestant el mòbil s’ha posat en horitzontal, compta però segueix parat', async () => {
    await muntaAlJoc()
    await vista.respon('a', 'A')
    pantalla.matches = true
    acabaGir()
    expect(joc.respon).toHaveBeenCalled()
    expect(joc.repren).not.toHaveBeenCalled()
  })

  it('«Surt» i navegar fora la tanquen abans de mirar si hi ha progrés', async () => {
    // Encara no hi havia res jugat: la resposta que es mostra és la primera.
    async function responLaPrimera() {
      await muntaAlJoc('partida', 0)
      joc.respon.mockImplementation((codi) => {
        joc.partida.encertades = [codi]
        return 'encert'
      })
      await vista.respon('a', 'A')
    }
    await responLaPrimera()
    vista.demanaSortida()
    expect(joc.respon).toHaveBeenCalledTimes(1)
    expect(vista.confirmantSortida.value).toBe(true)
    expect(obreConfiguracio).not.toHaveBeenCalled()

    await responLaPrimera()
    await router.push('/llocs')
    await flushPromises()
    expect(ruta()).toBe('/joc')
    expect(vista.confirmantSortida.value).toBe(true)
  })

  it('si era l’última, «Surt» deixa veure els resultats i navegar fora no pregunta', async () => {
    async function responLUltima() {
      await muntaAlJoc()
      joc.respon.mockImplementation(() => {
        joc.fase = 'resultats'
        return 'encert'
      })
      await vista.respon('a', 'A')
    }
    await responLUltima()
    vista.demanaSortida()
    expect(vista.confirmantSortida.value).toBe(false)
    expect(obreConfiguracio).not.toHaveBeenCalled()

    await responLUltima()
    await router.push('/llocs')
    await flushPromises()
    expect(ruta()).toBe('/llocs')
  })

  it('el resultat també es diu per text: en un error, amb el que ensenya la peça', async () => {
    async function anunci(resultat: ResultatRonda) {
      joc.respon.mockReturnValueOnce(resultat)
      await vista.respon('b', 'B')
      acabaGir()
      await flushPromises()
      return vista.anunciResultat.value
    }
    // Tocant el mapa: quin territori s'ha tocat.
    await muntaAlJoc()
    expect(await anunci('encert')).toBe('Correcte!')
    expect(await anunci('error')).toBe('Incorrecte, torna-ho a provar. Has tocat: nom de b.')
    // Escrivint, això ja se sap; el detall, no.
    caixa.value = caixaFalsa()
    expect(await anunci('error')).toBe('Incorrecte, torna-ho a provar. nom de b: detall.')
    expect(await anunci('encert')).toBe('Correcte!')
  })
})

// Escrivint es pot respondre un nom que no té cap peça per girar.
describe('useVistaJoc — respostes sense peça', () => {
  beforeEach(() => (caixa.value = caixaFalsa()))

  it('una de fora del joc és un error, i compta de seguida', async () => {
    await muntaAlJoc()
    joc.respon.mockReturnValueOnce('salt')
    await vista.respon('x', 'Vic')
    await flushPromises()
    expect(giraPeca).not.toHaveBeenCalled()
    expect(joc.respon).toHaveBeenCalledExactlyOnceWith('x')
    expect(joc.pausa).not.toHaveBeenCalled()
    expect(caixa.value!.avisa).toHaveBeenCalledExactlyOnceWith(
      { nom: 'Vic', detall: 'fora d’aquí' },
      true
    )
    expect(vista.anunciResultat.value).toBe('Incorrecte. Aquesta ronda se salta. Vic: fora d’aquí.')
  })

  it('una de ja encertada no compta, només s’avisa', async () => {
    await muntaAlJoc()
    await vista.respon('e0', 'Alella')
    await flushPromises()
    expect(giraPeca).not.toHaveBeenCalled()
    expect(joc.respon).not.toHaveBeenCalled()
    expect(caixa.value!.avisa).toHaveBeenCalledExactlyOnceWith(
      { nom: 'Alella', detall: "ja s'ha encertat" },
      false
    )
    expect(vista.anunciResultat.value).toBe("Alella: ja s'ha encertat.")
  })
})

describe('useVistaJoc — l’ona final', () => {
  async function completa() {
    await muntaAlJoc()
    joc.fase = 'resultats'
    await flushPromises()
  }

  it('en completar la partida, els resultats s’esperen fins que s’acaba', async () => {
    onaFinal.mockReturnValue(true)
    await muntaAlJoc()
    expect(vista.celebrant.value).toBe(false)
    expect(onaFinal).not.toHaveBeenCalled()
    joc.fase = 'resultats'
    await flushPromises()
    expect(vista.celebrant.value).toBe(true)
    onaFinal.mock.lastCall![0]()
    expect(vista.celebrant.value).toBe(false)
  })

  it('si no se’n fa, no s’espera res', async () => {
    await completa()
    expect(onaFinal).toHaveBeenCalledTimes(1)
    expect(vista.celebrant.value).toBe(false)
  })

  it('en tornar a configurar o a jugar, ja no hi és', async () => {
    onaFinal.mockReturnValue(true)
    await completa()
    joc.fase = 'configuracio'
    await flushPromises()
    expect(vista.celebrant.value).toBe(false)
    expect(onaFinal).toHaveBeenCalledTimes(1)
  })
})
