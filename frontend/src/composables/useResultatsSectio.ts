import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useLlocsStore } from '@/stores/llocs'
import { useEsdevenimentsStore } from '@/stores/esdeveniments'

// Decideix quin store de resultats toca segons la secció activa (Llocs o
// Agenda). Tots dos exposen la mateixa forma (cercaFeta, resultats,
// municipisAmbResultats, destaca, neteja…), així que el mapa i la cerca
// ràpida poden llegir `store.value.X` sense saber quina secció és.
//
// Els PINS individuals (amb lat/lng) segueixen sent exclusius de Llocs: els
// esdeveniments de moment només tenen municipi, no coordenades exactes.
export function useResultatsSectio() {
  const route = useRoute()
  const llocs = useLlocsStore()
  const esdeveniments = useEsdevenimentsStore()

  const esAgenda = computed(() => route.path.startsWith('/agenda'))
  const store = computed(() => (esAgenda.value ? esdeveniments : llocs))

  return { esAgenda, store, llocs, esdeveniments }
}
