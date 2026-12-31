import { describe, it, expect, beforeEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import InfoTerritori from '../InfoTerritori.vue'
import { useMapaStore, type NivellTerritorial } from '@/stores/mapa'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })

function muntar(noms: Record<NivellTerritorial, string[]> | null = null) {
  return mount(InfoTerritori, { props: { noms }, global: { plugins: [i18n] } })
}

const tria = (w: VueWrapper, nivell: string) =>
  w.get(`button[aria-label="Selecciona al mapa per ${nivell}"]`)
const ull = (w: VueWrapper, nivell: string) =>
  w.get(`button[aria-label="Línies al mapa: ${nivell}"]`)

beforeEach(() => {
  setActivePinia(createPinia())
  // jsdom no té matchMedia; aquí tant és quina mida fa la pantalla.
  window.matchMedia = () => ({ matches: false }) as MediaQueryList
})

describe('InfoTerritori.vue', () => {
  it('tocar un rètol tria el nivell: un i només un', async () => {
    const w = muntar()
    await tria(w, 'Comarca').trigger('click')
    expect(useMapaStore().nivellSeleccio).toBe('comarques')
    const premuts = w.findAll('.info-territori__tria[aria-pressed="true"]')
    expect(premuts).toHaveLength(1)
    expect(premuts[0]?.text()).toContain('Comarca')
  })

  it("l'ull mostra i amaga les línies sense canviar el nivell", async () => {
    const w = muntar()
    const m = useMapaStore()
    expect(ull(w, 'Comarca').attributes('aria-pressed')).toBe('false')
    await ull(w, 'Comarca').trigger('click')
    expect(ull(w, 'Comarca').attributes('aria-pressed')).toBe('true')
    expect(m.esVisible('comarques')).toBe(true)
    expect(m.nivellSeleccio).toBe('provincies')
    await ull(w, 'Comarca').trigger('click')
    expect(m.esVisible('comarques')).toBe(false)
  })

  it("l'ull del nivell triat és obert i no es pot tancar", async () => {
    const w = muntar()
    await tria(w, 'Municipi').trigger('click')
    expect(ull(w, 'Municipi').attributes('aria-pressed')).toBe('true')
    expect(ull(w, 'Municipi').attributes('disabled')).toBeDefined()
    expect(ull(w, 'Província').attributes('disabled')).toBeUndefined()
  })

  it("mostra els noms del que s'assenyala, i un guió on no n'hi ha", () => {
    const w = muntar({
      provincies: ['Girona', 'Lleida'],
      vegueries: ['Alt Pirineu'],
      comarques: ['Cerdanya'],
      municipis: [],
    })
    expect(tria(w, 'Província').text()).toContain('Girona, Lleida')
    expect(tria(w, 'Comarca').text()).toContain('Cerdanya')
    expect(tria(w, 'Municipi').text()).toContain('—')
  })

  it('la pestanya plega i desplega el panell', async () => {
    const w = muntar()
    await w.get('button[aria-label="Amaga el panell de selecció"]').trigger('click')
    expect(useMapaStore().panellPlegat).toBe(true)
    expect(w.classes()).toContain('info-territori--plegat')
    await w.get('button[aria-label="Mostra el panell de selecció"]').trigger('click')
    expect(useMapaStore().panellPlegat).toBe(false)
  })
})
