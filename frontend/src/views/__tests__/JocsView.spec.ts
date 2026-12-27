import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import router from '@/router'
import { i18n } from '@/i18n'
import JocsView from '../JocsView.vue'

describe('JocsView — la icona de Geodèria', () => {
  it('fa de botó: porta el nom, no té «Juga-hi» i obre el joc', async () => {
    const vista = mount(JocsView, {
      global: { plugins: [createPinia(), i18n, router], stubs: { PanellFiltres: true } },
    })
    const targeta = vista.get('.joc-targeta--imatge')
    expect(targeta.get('img').attributes('alt')).toBe('Geodèria')
    expect(targeta.find('.joc-targeta__cta').exists()).toBe(false)

    await targeta.trigger('click')
    await router.isReady()
    expect(router.currentRoute.value.path).toBe('/jocs/geoderia')
  })

  it('l’adreça antiga del joc porta a la nova', async () => {
    await router.push('/jocs')
    await router.push('/jocs/geofreak')
    expect(router.currentRoute.value.path).toBe('/jocs/geoderia')
  })
})
