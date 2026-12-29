import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { urlSegura } from '@/data/url'

// Un Esdeveniment tal com el retorna POST /api/esdeveniments/cerca (camelCase).
export interface Esdeveniment {
  id: number
  titol: string
  dataInici: string
  dataFi: string
  // 'HH:MM', opcionals: només informatives, mai es filtra per hora.
  horaInici: string | null
  horaFi: string | null
  // El recinte o el poble, tal com el diu la font.
  llocNom: string | null
  municipiCodi: string | null
  municipiNom: string | null
  comarcaCodi: string | null
  provinciaNom: string | null
  fontNom: string | null
  fontUrl: string | null
  // Codis del catàleg Què? (subtema, o codi de tema sencer: vegeu la
  // convenció a data/categories.ts). Buit si encara no s'ha categoritzat.
  subtemes: string[]
}

// Store de la cerca d'Agenda (On? + Què? + Quan? en mode 'dates'; els altres
// 3 modes del Quan? encara no filtren). Mateixa forma que `stores/llocs.ts`
// perquè els dos puguin compartir el mapa i la cerca ràpida a través de
// `useResultatsSectio`.
export const useEsdevenimentsStore = defineStore('esdeveniments', () => {
  const resultats = ref<Esdeveniment[]>([])
  const carregant = ref(false)
  const error = ref<string | null>(null)
  const cercaFeta = ref(false)
  const totaCatalunya = ref(false)
  const destacat = ref<number | null>(null)
  const fraccioLlista = ref<number | null>(null)

  const municipisAmbResultats = computed(() => {
    const s = new Set<string>()
    for (const e of resultats.value) if (e.municipiCodi) s.add(e.municipiCodi)
    return s
  })

  const total = computed(() => resultats.value.length)

  // municipis = codis del On? (buit ⇒ tot l'àmbit amb dades, s'omet del cos).
  // subtemes = Què? (buit ⇒ sense filtre de categoria: a l'Agenda el Què? és
  // opcional, a diferència de Llocs — vegeu memòria agenda-cultural-concepte).
  // rang = Quan? en mode 'dates' (únic mode que filtra, de moment).
  async function cerca(
    municipis: string[],
    rang?: { dataInici: string; dataFi: string | null },
    subtemes: string[] = []
  ) {
    carregant.value = true
    error.value = null
    try {
      const res = await fetch('/api/esdeveniments/cerca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(municipis.length > 0 ? { municipis } : {}),
          ...(rang ? { dataInici: rang.dataInici, dataFi: rang.dataFi } : {}),
          ...(subtemes.length > 0 ? { subtemes } : {}),
        }),
      })
      if (!res.ok) throw new Error(`Error ${res.status}`)
      const data = (await res.json()) as { total: number; esdeveniments: Esdeveniment[] }
      resultats.value = data.esdeveniments.map((e) => ({
        ...e,
        fontUrl: urlSegura(e.fontUrl),
      }))
      totaCatalunya.value = municipis.length === 0
      cercaFeta.value = true
      destacat.value = null
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Error desconegut'
      resultats.value = []
      cercaFeta.value = true
    } finally {
      carregant.value = false
    }
  }

  function neteja() {
    resultats.value = []
    cercaFeta.value = false
    totaCatalunya.value = false
    error.value = null
    destacat.value = null
  }

  function destaca(id: number | null) {
    destacat.value = id
  }

  function defineixFraccioLlista(f: number | null) {
    fraccioLlista.value = f
  }

  return {
    resultats,
    carregant,
    error,
    cercaFeta,
    totaCatalunya,
    llocDestacat: destacat,
    fraccioLlista,
    municipisAmbResultats,
    total,
    cerca,
    neteja,
    destaca,
    defineixFraccioLlista,
  }
})
