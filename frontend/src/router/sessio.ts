import { watch } from 'vue'
import { START_LOCATION, type NavigationGuard, type Router } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** La ruta només té sentit amb sessió (p. ex. /espai). */
    requereixSessio?: boolean
  }
}

// Rutes amb `meta.requereixSessio`: s'espera la consulta de sessió de l'arrencada
// (si encara no ha acabat) i, sense sessió, s'obre el modal d'entrada amb la
// ruta com a destí (un cop dins, la capçalera hi porta). Mentrestant, si s'hi
// anava des d'una altra pàgina, s'hi queda; si és la primera càrrega (un enllaç,
// un preferit), va a Llocs.
export const guardaSessio: NavigationGuard = async (to, from) => {
  if (!to.meta.requereixSessio) return true
  const auth = useAuthStore()
  await auth.comprovaSessio()
  if (auth.autenticat) return true
  auth.obreModal(to.fullPath)
  return from === START_LOCATION ? { name: 'llocs' } : false
}

// Si es tanca la sessió en una d'aquestes rutes, torna a Llocs. Es crida una
// vegada, en muntar l'app (App.vue).
export function vigilaTancamentSessio(router: Router) {
  const auth = useAuthStore()
  watch(
    () => auth.autenticat,
    (autenticat) => {
      if (!autenticat && router.currentRoute.value.meta.requereixSessio) {
        router.replace({ name: 'llocs' })
      }
    }
  )
}
