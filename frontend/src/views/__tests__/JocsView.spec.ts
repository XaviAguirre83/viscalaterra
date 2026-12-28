import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import router from '@/router'
import { i18n, IDIOMES } from '@/i18n'
import JocsView from '../JocsView.vue'

function munta() {
  return mount(JocsView, {
    global: { plugins: [createPinia(), i18n, router], stubs: { PanellFiltres: true } },
  })
}

afterEach(() => {
  i18n.global.locale.value = 'ca'
})

describe('JocsView — les icones dels jocs', () => {
  it.each([
    ['Geodèria', '/jocs/geoderia'],
    ['Comarques i capitals', '/jocs/capital-comarca'],
  ])('la de %s fa de botó i obre el joc', async (nom, ruta) => {
    // Sense navegar de debò: carregar la vista del joc (amb el mapa) és lent.
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    await munta().get(`.jocs-targeta:has(img[alt="${nom}"])`).trigger('click')
    expect(push).toHaveBeenCalledWith(ruta)
    expect(router.resolve(ruta).matched).toHaveLength(1)
    push.mockRestore()
  })

  it('Escuts i banderes encara no es pot jugar', () => {
    const targeta = munta().get('.jocs-targeta:has(img[alt="Escuts i banderes"])')
    expect(targeta.attributes()).toHaveProperty('disabled')
    expect(targeta.text()).toContain('Properament')
  })

  it.each(IDIOMES)('en «%s», cada icona porta el nom del joc en aquell idioma', (idioma) => {
    i18n.global.locale.value = idioma
    const icones = munta().findAll('img')
    expect(icones.map((i) => i.attributes('src')?.split('/').pop())).toEqual([
      'geoderia.webp',
      `comarques-i-capitals-${idioma}.webp`,
      `escuts-i-banderes-${idioma}.webp`,
    ])
  })

  it('en canviar d’idioma, les icones canvien a l’instant', async () => {
    const menu = munta()
    i18n.global.locale.value = 'en'
    await menu.vm.$nextTick()
    expect(menu.get('img[alt="Counties and capitals"]').attributes('src')).toContain('-en.webp')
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
