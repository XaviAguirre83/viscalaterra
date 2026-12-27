import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import router from '@/router'
import { i18n } from '@/i18n'
import JocsView from '../JocsView.vue'

describe('JocsView — les icones dels jocs', () => {
  it.each([
    ['Geodèria', '/jocs/geoderia'],
    ['Comarques i capitals', '/jocs/capital-comarca'],
  ])('la de %s fa de botó: sense «Juga-hi», obre el joc', async (nom, ruta) => {
    // Sense navegar de debò: carregar la vista del joc (amb el mapa) és lent.
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    const vista = mount(JocsView, {
      global: { plugins: [createPinia(), i18n, router], stubs: { PanellFiltres: true } },
    })
    const targeta = vista.get(`.joc-targeta--imatge:has(img[alt="${nom}"])`)
    expect(targeta.find('.joc-targeta__cta').exists()).toBe(false)

    await targeta.trigger('click')
    expect(push).toHaveBeenCalledWith(ruta)
    expect(router.resolve(ruta).matched).toHaveLength(1)
    push.mockRestore()
  })

  it('l’adreça antiga de Geodèria porta a la nova', async () => {
    await router.push('/jocs')
    await router.push('/jocs/geofreak')
    expect(router.currentRoute.value.path).toBe('/jocs/geoderia')
  })
})
