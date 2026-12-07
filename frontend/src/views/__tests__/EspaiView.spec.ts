import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import es from '@/i18n/locales/es.json'
import { RUTA_ESPAI } from '@/router/espai'
import EspaiView from '../EspaiView.vue'
import { useAuthStore } from '@/stores/auth'

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca, es } })

// La ruta de l'app, amb les seccions que accepta, però sense la guarda: aquí
// la sessió ja hi és (la guarda es prova a router/__tests__/sessio.spec.ts).

let router: Router

async function muntaA(adreca: string) {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: RUTA_ESPAI, name: 'espai', component: EspaiView },
      { path: '/llocs', component: { render: () => h('div', 'llocs') } },
    ],
  })
  await router.push(adreca)
  const w = mount(RouterView, {
    global: { plugins: [router, i18n], stubs: { PanellFiltres: true } },
  })
  await flushPromises()
  return w
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().usuari = {
    id: 1,
    nom: 'Xavi',
    email: 'xavi@example.com',
    proveidor: 'local',
    nivell: 'estandard',
    reputacio: 0,
    creat_en: '2026-11-20T12:00:00.000Z',
  }
})

afterEach(() => {
  i18n.global.locale.value = 'ca'
})

describe('EspaiView.vue', () => {
  it('mostra les quatre pestanyes i marca la de la secció oberta', async () => {
    const w = await muntaA('/espai/dades')
    const pestanyes = w.findAll('nav a')
    expect(pestanyes.map((p) => p.text())).toEqual([
      'Dades',
      'Seguretat',
      'Puntuacions',
      'Aportacions',
    ])
    expect(pestanyes[0]?.attributes('aria-current')).toBe('page')
    expect(w.find('h2').text()).toBe('Dades')
  })

  it('cada pestanya porta a una secció que la ruta accepta', async () => {
    const w = await muntaA('/espai/dades')
    for (const a of w.findAll('nav a')) {
      await a.trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.name).toBe('espai')
      expect(w.find('h2').text()).toBe(a.text())
    }
  })

  it('a Dades, el nom, el correu i la data d’alta, només de lectura', async () => {
    const w = await muntaA('/espai/dades')
    const [nom, email, alta] = w.findAll('dd').map((d) => d.text())
    expect([nom, email]).toEqual(['Xavi', 'xavi@example.com'])
    // El format exacte («de 2026» o «del 2026») depèn de la versió d'ICU.
    expect(alta).toMatch(/^20 de novembre de.? 2026$/)
    expect(w.find('input').exists()).toBe(false)
  })

  it('la data d’alta segueix l’idioma de la interfície', async () => {
    i18n.global.locale.value = 'es'
    const w = await muntaA('/espai/dades')
    expect(w.findAll('dd')[2]?.text()).toMatch(/noviembre/)
  })

  it('les seccions que encara no tenen contingut ho diuen', async () => {
    const w = await muntaA('/espai/puntuacions')
    expect(w.find('h2').text()).toBe('Puntuacions')
    expect(w.text()).toContain('Aquesta secció arribarà ben aviat.')
    expect(w.find('dl').exists()).toBe(false)
  })
})
