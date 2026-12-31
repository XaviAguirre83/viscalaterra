import { ref, watch, type Ref } from 'vue'

// En una llista que s'encaixa fila a fila (scroll-snap), les últimes no poden
// pujar fins a dalt: el recorregut s'acaba abans i la de dalt queda tallada.
// Torna els píxels que cal afegir al final perquè la primera fila que no hi
// arriba hi pugui arribar: sempre menys que l'alçada d'una fila.
//
// `inici(i)`: on comença la fila `i`, des de dalt de la llista. `marge`: el que
// ocupa a dalt el títol enganxat. Es mira des del final i només les files que
// calen: la llista en pot tenir milers i mesurar-les totes es nota.
export function farcimentFinal(
  files: number,
  inici: (i: number) => number,
  altLlista: number,
  altFinestra: number,
  marge: number
): number {
  const recorregut = altLlista - altFinestra
  if (recorregut <= 0) return 0 // hi cap tota: no es desplaça
  let falta = 0
  for (let i = files - 1; i >= 0; i--) {
    const passa = inici(i) - marge - recorregut
    if (passa < 0) break // aquesta ja arriba a dalt, i les d'abans també
    falta = passa
  }
  return Math.ceil(falta)
}

// Manté el farciment al dia quan canvien la llista o l'alçada del que se'n veu.
// El marge és el `scroll-padding-top` del CSS: on no n'hi ha (en pantalles
// amples la llista no s'encaixa), no s'afegeix res.
export function useFinalAlineat(selectorFila: string) {
  const finestra = ref<HTMLElement | null>(null)
  const llista = ref<HTMLElement | null>(null)
  const farciment = ref(0)

  function mesura(f: HTMLElement, l: HTMLElement) {
    const marge = parseFloat(getComputedStyle(f).scrollPaddingTop)
    if (Number.isNaN(marge)) {
      farciment.value = 0
      return
    }
    const caixa = l.getBoundingClientRect()
    const files = l.querySelectorAll(selectorFila)
    const inici = (i: number) => files[i]!.getBoundingClientRect().top - caixa.top
    farciment.value = farcimentFinal(files.length, inici, caixa.height, f.clientHeight, marge)
  }

  watch(
    [finestra, llista] as [Ref<HTMLElement | null>, Ref<HTMLElement | null>],
    ([f, l], _abans, enNetejar) => {
      if (!f || !l || !('ResizeObserver' in window)) return
      const observador = new ResizeObserver(() => mesura(f, l))
      observador.observe(f)
      observador.observe(l)
      enNetejar(() => observador.disconnect())
    },
    { flush: 'post' }
  )

  return { finestra, llista, farciment }
}
