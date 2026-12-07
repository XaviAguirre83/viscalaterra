import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { effectScope, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { guardaSessio, vigilaTancamentSessio } from '../sessio'
import { useAuthStore, type Usuari } from '@/stores/auth'

const XAVI: Usuari = {
  id: 1,
  nom: 'Xavi',
  email: 'xavi@example.com',
  proveidor: 'local',
  nivell: 'estandard',
  reputacio: 0,
  creat_en: '2026-11-20T12:00:00.000Z',
}

const buida = { render: () => h('div') }

// Router de prova amb la guarda real: dues pàgines lliures i una amb sessió.
function creaRouter(): Router {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/llocs', name: 'llocs', component: buida },
      { path: '/jocs', name: 'jocs', component: buida },
      { path: '/espai/:seccio', name: 'espai', component: buida, meta: { requereixSessio: true } },
    ],
  })
  router.beforeEach(guardaSessio)
  return router
}

// /api/auth/jo respon amb aquest usuari (o null, sense sessió). Un Response nou
// a cada crida: el cos només es pot llegir una vegada.
function jo(usuari: Usuari | null) {
  const f = vi
    .fn<typeof fetch>()
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ usuari }))))
  vi.stubGlobal('fetch', f)
  return f
}

const ruta = (router: Router) => router.currentRoute.value.fullPath

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('guardaSessio — rutes que demanen sessió', () => {
  it('sense sessió, la primera càrrega de /espai va a Llocs i obre el modal amb /espai com a destí', async () => {
    jo(null)
    const router = creaRouter()
    await router.push('/espai/dades')
    expect(ruta(router)).toBe('/llocs')
    const auth = useAuthStore()
    expect(auth.modalObert).toBe(true)
    expect(auth.tancaModal()).toBe('/espai/dades')
  })

  it('espera la sessió de l’arrencada: amb sessió, /espai s’obre', async () => {
    jo(XAVI)
    const router = creaRouter()
    await router.push('/espai/dades')
    expect(ruta(router)).toBe('/espai/dades')
    expect(useAuthStore().modalObert).toBe(false)
  })

  it('sense sessió, des d’una altra pàgina no es mou: s’hi queda amb el modal obert', async () => {
    jo(null)
    const router = creaRouter()
    await router.push('/jocs')
    await router.push('/espai/seguretat')
    expect(ruta(router)).toBe('/jocs')
    expect(useAuthStore().modalObert).toBe(true)
  })

  it('les rutes lliures no consulten la sessió', async () => {
    const f = jo(null)
    const router = creaRouter()
    await router.push('/llocs')
    expect(f).not.toHaveBeenCalled()
  })
})

describe('vigilaTancamentSessio — sortir de la sessió', () => {
  it('a /espai, en sortir torna a Llocs; en una pàgina lliure, s’hi queda', async () => {
    jo(XAVI)
    const router = creaRouter()
    const auth = useAuthStore()
    const scope = effectScope()
    scope.run(() => vigilaTancamentSessio(router))

    await router.push('/espai/dades')
    await auth.surt()
    await flushPromises()
    expect(ruta(router)).toBe('/llocs')

    await auth.entra('xavi@example.com', 'contrasenya')
    await router.push('/jocs')
    await auth.surt()
    await flushPromises()
    expect(ruta(router)).toBe('/jocs')
    scope.stop()
  })
})
