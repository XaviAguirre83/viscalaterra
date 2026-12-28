import { defineComponent, h } from 'vue'
import { vi } from 'vitest'

// El mapa dels tests dels jocs, al lloc de MapaLeaflet.vue (amb vi.mock): la peça es
// queda enlaire fins que la prova la fa aterrar, i l'ona final dura fins que la prova la
// fa acabar (o la salta el jugador).

let enAterrar: (() => void) | null = null
let enAcabar: (() => void) | null = null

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
const onaFinal = vi.fn<(enAcabar: () => void) => boolean>((avisa) => {
  enAcabar = avisa
  return true
})
const saltaOna = vi.fn<() => void>(() => enAcabar?.())

export const mapa = {
  giraPeca,
  acabaGir,
  onaFinal,
  saltaOna,
  // Abans de cada prova.
  reinicia() {
    enAterrar = enAcabar = null
    for (const metode of [giraPeca, acabaGir, onaFinal, saltaOna]) metode.mockClear()
  },
}

export default defineComponent({
  name: 'MapaLeaflet',
  props: { modeJoc: { type: Object, default: null } },
  emits: ['clicJoc'],
  setup(_, { expose }) {
    expose({ giraPeca, acabaGir, escurcaGir: acabaGir, onaFinal, saltaOna })
    return () => h('div', { class: 'leaflet-container', tabindex: 0 })
  },
})
