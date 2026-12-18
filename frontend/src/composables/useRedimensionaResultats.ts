import { ref, computed, onMounted, onBeforeUnmount, type Ref } from 'vue'

// Separador arrossegable entre el mapa i la llista de resultats (Llocs i
// Agenda en comparteixen la mecànica: la capçalera de la llista fa de
// separador — arrossegant-la amunt o avall, l'usuari reparteix la columna
// entre mapa i llista; el mapa es reajusta sol. Un toc sense moviment plega o
// desplega la llista, com un "bottom sheet". L'alçada triada es desa al store
// de la secció activa (per això `fraccioLlista`/`defineixFraccioLlista`
// entren com a paràmetres, no fixats a un store concret).
export function useRedimensionaResultats(
  fraccioLlista: Ref<number | null>,
  defineixFraccioLlista: (f: number | null) => void
) {
  const MIN_MAPA_PX = 120 // el mapa mai es queda més baix que això
  const MIN_COS_PX = 60 // si en deixar anar la llista queda més baixa, es plega
  const LLINDAR_PX = 4 // moviment mínim perquè un toc compti com a arrossegament
  const PAS_TECLAT = 0.05 // fletxes ↑/↓ sobre l'agafador: 5 % de la columna

  const collapsat = ref(false)
  const seccio = ref<HTMLElement | null>(null)
  const capcalera = ref<HTMLElement | null>(null)
  const arrossegant = ref(false)

  interface Mides {
    columna: number // columna sencera (mapa + llista)
    cap: number // capçalera de la llista
    actual: number // llista sencera, capçalera inclosa
  }

  function mides(): Mides | null {
    const el = seccio.value
    const columna = el?.parentElement?.clientHeight ?? 0
    if (!el || !capcalera.value || columna === 0) return null
    return { columna, cap: capcalera.value.offsetHeight, actual: el.offsetHeight }
  }

  // Fixa l'alçada a `px`, dins de [capçalera, columna − mapa mínim].
  function fixaAlcada(px: number, m: Mides) {
    const max = Math.max(m.cap, m.columna - MIN_MAPA_PX)
    defineixFraccioLlista(Math.min(Math.max(px, m.cap), max) / m.columna)
  }

  // Sense alçada triada (null), la llista s'ajusta al contingut amb el màxim del CSS.
  const estilAlcada = computed(() => {
    const f = fraccioLlista.value
    if (collapsat.value || f == null) return undefined
    return { height: `${(f * 100).toFixed(2)}%`, maxHeight: `calc(100% - ${MIN_MAPA_PX}px)` }
  })

  let gest: { id: number; y0: number; h0: number; m: Mides; fraccio0: number | null } | null = null
  // En deixar anar, el navegador dispara un click: si s'ha arrossegat, s'ignora.
  let ignoraClicFins = 0

  function treuEscoltadors() {
    window.removeEventListener('pointermove', mouGest)
    window.removeEventListener('pointerup', acabaGest)
    window.removeEventListener('pointercancel', acabaGest)
  }

  function iniciaGest(e: PointerEvent) {
    if (e.button !== 0 || gest) return
    if ((e.target as Element).closest('.resultats__neteja')) return // el ✕ no arrossega
    const m = mides()
    if (!m) return
    gest = { id: e.pointerId, y0: e.clientY, h0: m.actual, m, fraccio0: fraccioLlista.value }
    window.addEventListener('pointermove', mouGest)
    window.addEventListener('pointerup', acabaGest)
    window.addEventListener('pointercancel', acabaGest)
  }

  function mouGest(e: PointerEvent) {
    if (!gest || e.pointerId !== gest.id) return
    const dy = gest.y0 - e.clientY // > 0: amunt ⇒ llista més alta
    if (!arrossegant.value) {
      if (Math.abs(dy) < LLINDAR_PX) return
      arrossegant.value = true
      collapsat.value = false
      capcalera.value?.setPointerCapture(e.pointerId)
    }
    fixaAlcada(gest.h0 + dy, gest.m)
  }

  function acabaGest(e: PointerEvent) {
    if (!gest || e.pointerId !== gest.id) return
    const g = gest
    gest = null
    treuEscoltadors()
    if (!arrossegant.value) return // ha estat un toc: el click farà el toggle
    arrossegant.value = false
    ignoraClicFins = performance.now() + 400
    const px = (fraccioLlista.value ?? 0) * g.m.columna
    if (px - g.m.cap < MIN_COS_PX) {
      collapsat.value = true
      defineixFraccioLlista(g.fraccio0)
    }
  }

  function filtraClic(e: MouseEvent) {
    if (performance.now() >= ignoraClicFins) return
    e.stopPropagation()
    e.preventDefault()
  }

  // Teclat sobre l'agafador (patró «window splitter» d'ARIA).
  function teclaAgafador(e: KeyboardEvent) {
    const m = mides()
    if (!m) return
    const pas = m.columna * PAS_TECLAT
    const desti: Record<string, number> = {
      ArrowUp: m.actual + pas,
      ArrowDown: m.actual - pas,
      Home: 0,
      End: Infinity,
    }
    const px = desti[e.key]
    if (px === undefined) return
    e.preventDefault()
    if (collapsat.value) {
      if (px <= m.actual) return
      collapsat.value = false
      if (e.key === 'End') fixaAlcada(px, m)
      return
    }
    if (px - m.cap < MIN_COS_PX) collapsat.value = true
    else fixaAlcada(px, m)
  }

  const percentLlista = ref(0)
  let observador: ResizeObserver | null = null

  onMounted(() => {
    if (!seccio.value || !('ResizeObserver' in window)) return
    observador = new ResizeObserver(() => {
      const m = mides()
      if (m) percentLlista.value = Math.round((m.actual / m.columna) * 100)
    })
    observador.observe(seccio.value)
  })

  onBeforeUnmount(() => {
    observador?.disconnect()
    treuEscoltadors()
  })

  return {
    collapsat,
    seccio,
    capcalera,
    arrossegant,
    estilAlcada,
    percentLlista,
    iniciaGest,
    filtraClic,
    teclaAgafador,
  }
}
