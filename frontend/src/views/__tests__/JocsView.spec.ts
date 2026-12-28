import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import router from '@/router'
import { i18n } from '@/i18n'
import JocsView from '../JocsView.vue'

function munta() {
  return mount(JocsView, {
    global: { plugins: [createPinia(), i18n, router], stubs: { PanellFiltres: true } },
  })
}

describe('JocsView — les icones dels jocs', () => {
  it.each([
    ['Geodèria', '/jocs/geoderia'],
    ['Comarques i capitals', '/jocs/capital-comarca'],
  ])('la de %s fa de botó: sense «Juga-hi», obre el joc', async (nom, ruta) => {
    // Sense navegar de debò: carregar la vista del joc (amb el mapa) és lent.
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    const targeta = munta().get(`.jocs-targeta--imatge:has(img[alt="${nom}"])`)
    expect(targeta.find('.jocs-targeta__cta').exists()).toBe(false)

    await targeta.trigger('click')
    expect(push).toHaveBeenCalledWith(ruta)
    expect(router.resolve(ruta).matched).toHaveLength(1)
    push.mockRestore()
  })

  it('no fa servir cap classe de jocs.css, que es queda carregat en tornar d’un joc', () => {
    const css = readFileSync('src/components/jocs/jocs.css', 'utf8')
    const delsJocs = new Set(css.match(/(?<=\.)joc-[\w-]+/g))
    expect(delsJocs).toContain('joc-targeta')

    const delMenu = munta()
      .findAll('*')
      .flatMap((e) => e.classes())
    expect(delMenu.filter((c) => delsJocs.has(c))).toEqual([])
  })

  it('l’adreça antiga de Geodèria porta a la nova', async () => {
    await router.push('/jocs')
    await router.push('/jocs/geofreak')
    expect(router.currentRoute.value.path).toBe('/jocs/geoderia')
  })
})
