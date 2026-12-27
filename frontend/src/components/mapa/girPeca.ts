import type { PathOptions } from 'leaflet'
import {
  ALCADA_LINIA,
  creaPeca,
  DURADA_GIR,
  DURADA_ONA,
  encabeix,
  encaixaNom,
  escalaPeca,
  interpola,
  limita,
  llocPeca,
  momentGir,
  projecta,
  saltet,
  simplificaPeca,
  type Dors,
  type NomEncaixat,
  type Peca,
  type PecaProjectada,
  type Vista,
} from '@/data/peca3d'
import type { Poligon, Punt } from '@/data/puntEtiqueta'
import { creaOnaFinal, type TerritoriMapa } from './onaFinal'
import {
  BUIT,
  creaTros,
  DAURAT,
  RESPLENDOR,
  tona,
  traca,
  VEL,
  type Efecte,
  type Llenc,
  type Tros,
} from './pintura'

// Dibuix de la peça que es gira en respondre; la geometria és a @/data/peca3d. Al
// mateix canvas s'hi pinta l'ona final (./onaFinal).
//
// Es pinta en un <canvas> propi, posat sobre el mapa, que només existeix mentre
// hi ha alguna cosa que es mou: Leaflet no se n'assabenta ni es repinta. La
// cara de dalt de cada peça és el mapa mateix (una còpia de les rajoles de
// sota i, a sobre, l'estil del territori); per això, en aterrar, encaixa amb el
// que hi ha a sota i el canvas es pot treure sense que es noti.
//
// Mentre hi ha una peça enlaire, el canvas també es queda els tocs: al mapa no
// li arriba cap resposta ni cap ressalt. (Els de l'ona final se'ls queda la vista:
// jocs/SaltaOna.vue.)

export interface OpcionsGir extends Dors {
  codi: string
  // En px del contenidor del mapa.
  contorn: Poligon[]
  encert: boolean
  // Aspecte de la cara de dalt en aixecar-se i en aterrar.
  estilAbans: PathOptions
  estilDespres: PathOptions
  // Durada relativa: 1, normal; menys, més ràpid.
  ritme: number
  // Quant s'espera abans d'enlairar-se (s).
  retard?: number
  // Encerts seguits: l'aura i l'ona creixen amb la ratxa.
  ratxa: number
  marges: Vista['marges']
  // Els territoris del voltant, que salten quan la peça encertada aterra.
  veines: { codi: string; contorn: Poligon[]; estil: () => PathOptions }[]
  // La peça és al seu lloc (també si s'ha escurçat l'animació).
  enAterrar: () => void
}

export interface OpcionsOna {
  // Els territoris del mapa complet, i d'on surt l'ona (índex).
  territoris: TerritoriMapa[]
  primer: number
  // L'ona s'ha acabat (també si s'ha saltat).
  enAcabar: () => void
}

export interface GirPeca {
  // Aixeca la peça. Retorna false si no es pot (i llavors no crida enAterrar).
  comenca: (opcions: OpcionsGir) => boolean
  // Si n'hi ha una enlaire, la fa aterrar ara mateix. Retorna si n'hi havia.
  acaba: () => boolean
  // El mateix, si no és un rebot de la resposta (vegeu ANTIREBOT).
  escurca: () => void
  // L'ona final. Retorna false si no es pot (i llavors no crida enAcabar).
  onaFinal: (opcions: OpcionsOna) => boolean
  // La fa acabar abans d'hora.
  saltaOna: () => void
  // El mapa es mou o canvia de mida: ho acaba i ho esborra tot, efectes inclosos.
  atura: () => void
  destrueix: () => void
}

const VERD = '#27a35f'
const VERMELL = '#d8402f'
// El tall del terreny a les parets: una capa d'herba i, a sota, la terra.
const CAPES_PARET = [
  { de: 0, a: 0.34, color: '#8f9a62' },
  { de: 0.34, a: 1, color: '#8b6040' },
]
// Amb «redueix el moviment», el nom surt quiet al seu lloc aquesta estona (s).
const DURADA_QUIETA = 1.1
const DURADA_IMPACTE = 0.75
// Píxels reals per px, com a molt: els mateixos que fa servir Leaflet al mapa.
const MAX_DPR = 2
// I píxels reals del canvas, com a molt (en pantalles grans, menys resolució).
const MAX_PIXELS = 4e6
// El que és difós (l'ombra, l'aura) es pinta en un canvas petit, amb aquests
// píxels reals per px, i s'amplia: no es nota i costa molt menys.
const RESOLUCIO_DIFOS = 0.5
// Antirebot (ms): just després d'enlairar-se o d'aterrar, els tocs (o la tecla de
// retorn) no compten. Són el segon d'un doble toc, o arriben tard per escurçar
// l'animació, i respondrien una pregunta que encara no s'ha vist.
const ANTIREBOT = 300
// L'ona final, en acabar o en saltar-se-la, s'esvaeix en aquesta estona (s) i deixa
// el mapa com el fons dels resultats (.joc-modal-fons): el canvi no es nota.
const DURADA_COMIAT = 0.3
const VEL_RESULTATS = 0.4

// ── Utilitats de pintura ───────────────────────────────────────────────────

// El buit que deixa la peça aixecada, amb una mica d'ombra a dins.
function pintaForat(k: Llenc, { cami }: Tros) {
  k.save()
  k.clip(cami, 'evenodd')
  k.fillStyle = `rgb(${BUIT})`
  k.fill(cami, 'evenodd')
  k.translate(2, 3)
  k.strokeStyle = 'rgba(0, 0, 0, 0.4)'
  k.lineWidth = 7
  k.stroke(cami)
  k.restore()
}

// El símbol i el nom (amb el detall, si en té), centrats a l'origen.
function pintaNom(k: Llenc, nom: NomEncaixat, lletra: string, color: string, encert: boolean) {
  const { linies, cos, alcada, sobresurt } = nom
  const radi = (cos * ALCADA_LINIA) / 2
  const cy = radi - alcada / 2
  const escriu = (com: 'strokeText' | 'fillText') => {
    for (const linia of linies) {
      k.font = `700 ${linia.cos}px ${lletra}`
      k[com](linia.text, 0, linia.y)
    }
  }
  k.save()
  k.textAlign = 'center'
  k.textBaseline = 'middle'
  k.lineJoin = 'round'
  k.lineCap = 'round'
  // Si no hi cap, el contorn del color de la peça el fa llegible fora d'ella.
  if (sobresurt) {
    k.strokeStyle = color
    k.lineWidth = cos * 0.5
    escriu('strokeText')
    k.fillStyle = color
    k.beginPath()
    k.arc(0, cy, radi + cos * 0.2, 0, 7)
    k.fill()
  }
  k.fillStyle = '#fff'
  k.beginPath()
  k.arc(0, cy, radi, 0, 7)
  k.fill()
  k.strokeStyle = color
  k.lineWidth = cos * 0.17
  const d = radi * 0.42
  k.beginPath()
  if (encert) {
    k.moveTo(-d, cy + d * 0.1)
    k.lineTo(-d * 0.2, cy + d * 0.85)
    k.lineTo(d * 1.1, cy - d * 0.75)
  } else {
    k.moveTo(-d, cy - d)
    k.lineTo(d, cy + d)
    k.moveTo(d, cy - d)
    k.lineTo(-d, cy + d)
  }
  k.stroke()
  k.fillStyle = '#fff'
  escriu('fillText')
  k.restore()
}

// ── Peça enlaire ───────────────────────────────────────────────────────────

interface Vol {
  opcions: OpcionsGir
  peca: Peca
  tros: Tros
  nom: NomEncaixat
  // On i a quina escala s'ensenya.
  lloc: Punt
  escala: number
  quieta: boolean
  t: number
  // El que passa al mapa quan aterra.
  efectes: Efecte[]
}

// Com brilla l'aura en un instant: força (0-1) i empenta de la ratxa.
interface MomentAura {
  forca: number
  empenta: number
  t: number
}

export function creaGirPeca(contenidor: HTMLElement): GirPeca {
  let canvas: HTMLCanvasElement | null = null
  let g: Llenc | null = null
  // Còpia de les rajoles (i el color de darrere): la textura de les peces.
  let fons: Llenc | null = null
  let colorFons = ''
  // Les que el mapa ja té carregades (en viu), i quantes n'hi havia en copiar-les.
  const carregades = contenidor.getElementsByClassName('leaflet-tile-loaded')
  let copiades = 0
  // El canvas petit (vegeu RESOLUCIO_DIFOS).
  let difos: Llenc | null = null
  let amplada = 0
  let alcada = 0
  let dpr = 1
  let lletra = 'sans-serif'

  // Canvas de més, per a l'ona final.
  let extres: HTMLCanvasElement[] = []

  let vol: Vol | null = null
  let ona: { efecte: Efecte; fi: number; enAcabar: () => void } | null = null
  let efectes: Efecte[] = []
  let fotograma = 0
  let anterior = 0
  // Fins quan no compten els tocs (vegeu ANTIREBOT).
  let sordFins = 0

  // ── Canvas ───────────────────────────────────────────────────────────────

  // Dona a un canvas la mida del mapa; s'hi pinta en píxels CSS.
  function prepara(c: HTMLCanvasElement, resolucio = dpr): Llenc | null {
    c.width = Math.ceil(amplada * resolucio)
    c.height = Math.ceil(alcada * resolucio)
    const k = c.getContext('2d')
    k?.scale(resolucio, resolucio)
    return k
  }

  function munta(): boolean {
    amplada = contenidor.clientWidth
    alcada = contenidor.clientHeight
    const maxim = Math.sqrt(MAX_PIXELS / Math.max(1, amplada * alcada))
    dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, MAX_DPR, maxim))
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvas.className = 'gir-peca'
      // El resultat ja s'anuncia per text (aria-live) a la vista del joc.
      canvas.setAttribute('aria-hidden', 'true')
      canvas.addEventListener('click', enClic)
      // Un doble clic faria zoom.
      canvas.addEventListener('dblclick', (e) => e.stopPropagation())
    }
    g = prepara(canvas)
    fons = prepara(fons?.canvas ?? document.createElement('canvas'))
    difos = prepara(difos?.canvas ?? document.createElement('canvas'), RESOLUCIO_DIFOS)
    if (!g || !fons || !difos) {
      desmunta()
      return false
    }
    copiaRajoles(fons)
    // La tipografia dels titulars del web.
    lletra = getComputedStyle(contenidor).getPropertyValue('--font-display').trim() || lletra
    return true
  }

  function nouLlenc(resolucio?: number): Llenc | null {
    const c = document.createElement('canvas')
    extres.push(c)
    return prepara(c, resolucio)
  }

  function desmunta() {
    cancelAnimationFrame(fotograma)
    fotograma = 0
    efectes = []
    canvas?.remove()
    // El Safari de l'iPhone triga a alliberar la memòria d'un canvas que ja no es
    // fa servir (i en té un límit); a mida zero, l'allibera de seguida.
    for (const c of [canvas, fons?.canvas, difos?.canvas, ...extres]) if (c) c.width = c.height = 0
    canvas = fons = g = difos = null
    extres = []
  }

  // Les rajoles tal com es veuen ara, sense els territoris (que cada peça es
  // pinta al damunt). El canvas queda «brut» (són imatges d'un altre domini),
  // però només s'hi copia: mai se'n llegeixen els píxels.
  function copiaRajoles(k: Llenc) {
    k.clearRect(0, 0, amplada, alcada)
    copiades = carregades.length
    colorFons = getComputedStyle(contenidor).backgroundColor
    const origen = contenidor.getBoundingClientRect()
    // Vores a píxel sencer: si no, es veurien escletxes entre rajoles.
    const px = (v: number) => Math.round(v * dpr) / dpr
    contenidor.querySelectorAll<HTMLElement>('.leaflet-tile-pane .leaflet-layer').forEach((c) => {
      k.globalAlpha = Number(c.style.opacity || 1)
      c.querySelectorAll<HTMLImageElement>('img.leaflet-tile-loaded').forEach((rajola) => {
        if (!rajola.naturalWidth) return
        const r = rajola.getBoundingClientRect()
        const x = px(r.left - origen.left)
        const y = px(r.top - origen.top)
        k.drawImage(rajola, x, y, px(r.right - origen.left) - x, px(r.bottom - origen.top) - y)
      })
    })
  }

  // ── Dibuix ───────────────────────────────────────────────────────────────

  // El tros de fons que hi ha sota una caixa, en coordenades del mapa. (Del que
  // queda fora de la vista no n'hi ha còpia: hi va només el color.)
  function pintaFons(k: Llenc, [x, y, w, h]: Tros['caixa']) {
    k.fillStyle = colorFons
    k.fillRect(x, y, w, h)
    const x0 = Math.max(0, x)
    const y0 = Math.max(0, y)
    const w0 = Math.min(amplada, x + w) - x0
    const h0 = Math.min(alcada, y + h) - y0
    if (!fons || w0 <= 0 || h0 <= 0) return
    k.drawImage(fons.canvas, x0 * dpr, y0 * dpr, w0 * dpr, h0 * dpr, x0, y0, w0, h0)
  }

  function farceix(k: Llenc, estil: PathOptions, cami?: Path2D) {
    if (!estil.fillOpacity) return
    k.globalAlpha = estil.fillOpacity
    k.fillStyle = estil.fillColor ?? estil.color ?? '#fff'
    if (cami) k.fill(cami, 'evenodd')
    else k.fill('evenodd')
    k.globalAlpha = 1
  }

  // Un territori al seu lloc, igual que al mapa, aixecat `h` px (amb `gruix` px
  // de terra a sota).
  function pintaTros(k: Llenc, { cami, caixa }: Tros, estil: PathOptions, h = 0, gruix = 0) {
    k.save()
    k.lineJoin = 'round'
    k.translate(0, -h)
    if (gruix > 0) {
      k.save()
      k.translate(0, gruix)
      k.fillStyle = '#6d4c34'
      k.fill(cami, 'evenodd')
      k.restore()
    }
    k.save()
    k.clip(cami, 'evenodd')
    pintaFons(k, caixa)
    farceix(k, estil, cami)
    k.restore()
    k.globalAlpha = estil.opacity ?? 1
    k.strokeStyle = estil.color ?? '#555'
    k.lineWidth = estil.weight ?? 1.5
    k.stroke(cami)
    k.restore()
  }

  // El contorn que es veu de la peça projectada (de canto, la cara menys amagada).
  const silueta = (p: PecaProjectada) => (p.davant.visible ? p.davant : p.darrere).anells

  // Pinta alguna cosa difosa, que des de `centre` arriba com a molt fins a `abast`.
  function pintaDifos(k: Llenc, [cx, cy]: Punt, abast: number, pinta: (d: Llenc) => void) {
    if (!difos) return
    const x = Math.max(0, cx - abast)
    const y = Math.max(0, cy - abast)
    const w = Math.min(amplada, cx + abast) - x
    const h = Math.min(alcada, cy + abast) - y
    if (w <= 0 || h <= 0) return
    const r = RESOLUCIO_DIFOS
    difos.clearRect(0, 0, amplada, alcada)
    pinta(difos)
    k.drawImage(difos.canvas, x * r, y * r, w * r, h * r, x, y, w, h)
  }

  // Ombra sobre el mapa, més lluny i més suau com més amunt és la peça. Es pinta
  // la peça fora de la vista i només se'n veu l'ombra.
  function pintaOmbra(k: Llenc, p: PecaProjectada, altura: number) {
    const fora = amplada * 3
    k.save()
    k.shadowColor = `rgba(8, 14, 22, ${interpola(0.5, 0.36, limita(altura / 40))})`
    k.shadowBlur = (4 + altura * 0.5) * RESOLUCIO_DIFOS
    k.shadowOffsetX = (fora + altura * 0.35) * RESOLUCIO_DIFOS
    k.shadowOffsetY = altura * 0.75 * RESOLUCIO_DIFOS
    k.translate(-fora, 0)
    k.fillStyle = '#000'
    k.beginPath()
    traca(k, silueta(p))
    k.fill('evenodd')
    k.restore()
  }

  function pintaAura(k: Llenc, p: PecaProjectada, radi: number, m: MomentAura) {
    const { forca, empenta: e, t } = m
    k.save()
    // Raigs que giren a poc a poc.
    k.save()
    k.translate(...p.centre)
    k.rotate(t * 0.5)
    const degradat = k.createRadialGradient(0, 0, radi * 0.2, 0, 0, radi)
    degradat.addColorStop(0, `rgba(${RESPLENDOR}, ${0.6 * forca})`)
    degradat.addColorStop(0.55, `rgba(${RESPLENDOR}, ${0.24 * forca})`)
    degradat.addColorStop(1, `rgba(${RESPLENDOR}, 0)`)
    k.fillStyle = degradat
    k.beginPath()
    for (let i = 0; i < 14; i++) {
      const angle = (i * Math.PI) / 7
      const obertura = i % 2 ? 0.05 : 0.11
      k.moveTo(0, 0)
      k.lineTo(Math.cos(angle - obertura) * radi, Math.sin(angle - obertura) * radi)
      k.lineTo(Math.cos(angle + obertura) * radi, Math.sin(angle + obertura) * radi)
      k.closePath()
    }
    k.fill()
    k.restore()
    // Resplendor que segueix el contorn (molts traços fins, cada cop més amples).
    k.lineJoin = 'round'
    k.beginPath()
    traca(k, silueta(p))
    k.strokeStyle = `rgba(${RESPLENDOR}, ${0.08 * forca})`
    for (let i = 1; i <= 18; i++) {
      k.lineWidth = (4 + i * 1.6 + i * i * 0.1) * e
      k.stroke()
    }
    k.restore()
  }

  function pintaParets(k: Llenc, p: PecaProjectada) {
    k.lineJoin = 'round'
    k.lineWidth = 0.8
    for (const { vertexs, llum } of p.parets) {
      const [a, b, c, d] = vertexs
      const entre = (u: Punt, v: Punt, t: number): Punt => [
        interpola(u[0], v[0], t),
        interpola(u[1], v[1], t),
      ]
      for (const capa of CAPES_PARET) {
        k.fillStyle = k.strokeStyle = tona(capa.color, llum)
        k.beginPath()
        traca(k, [
          [entre(a, d, capa.de), entre(b, c, capa.de), entre(b, c, capa.a), entre(a, d, capa.a)],
        ])
        k.fill()
        k.stroke()
      }
    }
  }

  function pintaCara(k: Llenc, v: Vol, p: PecaProjectada, estil: PathOptions, reflex: number) {
    const { davant, darrere } = p
    if (!davant.visible && !darrere.visible) return
    const cara = davant.visible ? davant : darrere
    const color = v.opcions.encert ? VERD : VERMELL
    k.save()
    k.lineJoin = 'round'
    k.beginPath()
    traca(k, cara.anells)
    if (davant.visible) {
      k.save()
      k.clip('evenodd')
      k.transform(...davant.transformacio)
      k.translate(-v.peca.centre[0], -v.peca.centre[1])
      pintaFons(k, v.tros.caixa)
      k.restore()
      farceix(k, estil)
    } else {
      k.fillStyle = color
      k.fill('evenodd')
      k.save()
      k.clip('evenodd')
      k.lineWidth = 7
      k.strokeStyle = 'rgba(255, 255, 255, 0.3)'
      k.stroke()
      if (reflex > 0 && reflex < 1) {
        const radi = Math.max(v.tros.caixa[2], v.tros.caixa[3]) * v.escala
        const x = p.centre[0] + interpola(-1.2, 1.2, reflex) * radi
        const brillantor = k.createLinearGradient(x - radi * 0.25, 0, x + radi * 0.25, radi * 0.18)
        brillantor.addColorStop(0, 'rgba(255, 255, 255, 0)')
        brillantor.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)')
        brillantor.addColorStop(1, 'rgba(255, 255, 255, 0)')
        k.fillStyle = brillantor
        k.fillRect(0, 0, amplada, alcada)
      }
      k.restore()
    }
    // Llum segons com queda inclinada la cara. (El `clip` no toca el camí actual.)
    if (cara.llum !== 1) {
      k.fillStyle =
        cara.llum < 1
          ? `rgba(12, 20, 32, ${(1 - cara.llum) * 0.85})`
          : `rgba(255, 255, 255, ${(cara.llum - 1) * 0.9})`
      k.fill('evenodd')
    }
    k.strokeStyle = davant.visible ? (estil.color ?? '#555') : tona(color, 0.72)
    k.lineWidth = davant.visible ? (estil.weight ?? 1.5) : 2
    k.stroke()
    if (!davant.visible) {
      k.transform(...darrere.transformacio)
      pintaNom(k, v.nom, lletra, color, v.opcions.encert)
    }
    k.restore()
  }

  function pintaVol(k: Llenc, v: Vol) {
    const { encert, estilAbans, estilDespres, ratxa } = v.opcions
    if (v.quieta) {
      pintaQuieta(k, v)
      return
    }
    const m = momentGir(v.t, encert)
    const e = m.enlaire
    const [x0, y0] = v.peca.centre
    const escala = interpola(1, v.escala, e)
    const p = projecta(v.peca, {
      x: interpola(x0, v.lloc[0], e) + m.sacseig,
      y: interpola(y0, v.lloc[1], e) + Math.sin(v.t * 3.2) * 2 * e,
      escala,
      gir: m.gir,
      gruix: interpola(3, 11, e),
    })
    pintaForat(k, v.tros)
    k.fillStyle = `rgba(${VEL}, ${0.52 * limita(e * 1.2)})`
    k.fillRect(0, 0, amplada, alcada)
    const radi = v.peca.radi * escala
    const aura = { forca: m.aura, empenta: empenta(ratxa), t: v.t }
    const radiAura = (radi * 0.85 + 55) * (0.6 + 0.4 * m.aura) * aura.empenta
    pintaDifos(k, p.centre, Math.max(radiAura, radi + 75), (d) => {
      pintaOmbra(d, p, e * 42)
      if (m.aura > 0) pintaAura(d, p, radiAura, aura)
    })
    if (m.aura > 0) {
      k.beginPath()
      traca(k, silueta(p))
      k.lineJoin = 'round'
      k.strokeStyle = `rgba(255, 248, 224, ${0.95 * m.aura})`
      k.lineWidth = 5
      k.stroke()
    }
    pintaParets(k, p)
    pintaCara(k, v, p, m.gir < Math.PI ? estilAbans : estilDespres, m.reflex)
  }

  // Sense moviment: el territori pintat i el seu nom, al seu lloc.
  function pintaQuieta(k: Llenc, v: Vol) {
    const color = v.opcions.encert ? VERD : VERMELL
    k.save()
    k.lineJoin = 'round'
    k.globalAlpha = 0.92
    k.fillStyle = color
    k.fill(v.tros.cami, 'evenodd')
    k.globalAlpha = 1
    k.strokeStyle = tona(color, 0.72)
    k.lineWidth = 2
    k.stroke(v.tros.cami)
    k.translate(...v.lloc)
    pintaNom(k, v.nom, lletra, color, v.opcions.encert)
    k.restore()
  }

  // ── Efectes en aterrar ───────────────────────────────────────────────────

  const empenta = (ratxa: number) => 1 + Math.min(ratxa, 6) * 0.07

  // La peça encertada s'assenta: anell daurat, centelleig i espurnes.
  function creaImpacte(peca: Peca, tros: Tros, { estilDespres, ratxa, ritme }: OpcionsGir): Efecte {
    const forca = empenta(ratxa)
    const [cx, cy] = peca.centre
    const contorn = peca.peces[0]![0]!
    const espurnes = Array.from({ length: 18 }, (_, i) => {
      const [x, y] = contorn[Math.floor((i / 18) * contorn.length)]!
      const angle = Math.atan2(y, x) + Math.random() - 0.5
      const vx = Math.cos(angle) * (60 + Math.random() * 130)
      const vy = Math.sin(angle) * (60 + Math.random() * 130) - 50
      return { x: cx + x, y: cy + y, vx, vy, mida: 2.5 + Math.random() * 3.5 }
    })
    return {
      t: 0,
      durada: DURADA_IMPACTE,
      ritme,
      pinta(k, t) {
        const a = t / DURADA_IMPACTE
        pintaDifos(k, peca.centre, peca.radi + 34 * forca, (d) => {
          d.lineJoin = 'round'
          d.strokeStyle = `rgba(${DAURAT}, ${0.2 * (1 - a) ** 1.5})`
          for (let i = 1; i <= 10; i++) {
            d.lineWidth = 3 + i * 6.4 * (1 - (1 - a) ** 3) * forca
            d.stroke(tros.cami)
          }
        })
        pintaTros(k, tros, estilDespres)
        k.fillStyle = `rgba(255, 250, 232, ${0.85 * (1 - limita(a * 1.6)) ** 2})`
        k.fill(tros.cami, 'evenodd')
        k.fillStyle = `rgb(${DAURAT})`
        for (const e of espurnes) {
          const x = e.x + e.vx * t
          const y = e.y + e.vy * t + 190 * t * t
          const m = e.mida * (1 - a) * forca
          k.beginPath()
          traca(k, [
            [
              [x, y - m * 1.5],
              [x + m, y],
              [x, y + m * 1.5],
              [x - m, y],
            ],
          ])
          k.fill()
        }
      },
    }
  }

  // Les veïnes salten una rere l'altra, com una ona que s'allunya de la peça.
  function creaOna([cx, cy]: Punt, opcions: OpcionsGir): Efecte {
    const veines = opcions.veines.map(({ codi, contorn, estil }) => {
      const tros = creaTros(contorn)
      const [x, y, w, h] = tros.caixa
      const distancia = Math.hypot(x + w / 2 - cx, y + h / 2 - cy)
      return { codi, estil, tros, distancia, mida: Math.sqrt(w * h), baix: y + h }
    })
    const lluny = Math.max(1, ...veines.map((o) => o.distancia))
    const mitjana = veines.reduce((total, o) => total + o.mida, 0) / (veines.length || 1)
    const salt = Math.min(17, 0.36 * mitjana) * empenta(opcions.ratxa)
    // De dalt a baix: la de davant tapa la de darrere.
    veines.sort((a, b) => a.baix - b.baix)
    return {
      t: 0,
      durada: DURADA_ONA,
      ritme: opcions.ritme,
      pinta(k, t) {
        const salten = veines
          .map((o) => ({ ...o, h: salt * saltet(t, o.distancia / lluny) }))
          // Un saltet de menys d'un píxel no es veu. La que ja torna a volar, tampoc.
          .filter((o) => o.h > 0.75 && o.codi !== vol?.opcions.codi)
        k.fillStyle = `rgba(${BUIT}, 0.75)`
        salten.forEach((o) => k.fill(o.tros.cami, 'evenodd'))
        salten.forEach((o) => pintaTros(k, o.tros, o.estil(), o.h, Math.min(3, salt * 0.25)))
      },
    }
  }

  function pintaOna(k: Llenc, { pinta, t }: Efecte, fi: number) {
    pinta(k, t)
    const comiat = 1 - (fi - t) / DURADA_COMIAT
    if (comiat <= 0) return
    k.save()
    k.globalCompositeOperation = 'destination-in'
    k.fillStyle = `rgba(0, 0, 0, ${1 - comiat})`
    k.fillRect(0, 0, amplada, alcada)
    k.globalCompositeOperation = 'source-over'
    k.fillStyle = `rgba(${VEL}, ${VEL_RESULTATS * comiat})`
    k.fillRect(0, 0, amplada, alcada)
    k.restore()
  }

  // La peça quieta al seu lloc uns fotogrames, mentre Leaflet repinta el mapa.
  function creaRepos(tros: Tros, { estilDespres }: OpcionsGir): Efecte {
    return { t: 0, durada: 0.05, ritme: 1, pinta: (k) => pintaTros(k, tros, estilDespres) }
  }

  // ── Temps ────────────────────────────────────────────────────────────────

  // Deixa la peça al seu lloc i avisa. Retorna false si no n'hi havia cap enlaire.
  function aterra(): boolean {
    if (!vol) return false
    const { opcions, efectes: nous } = vol
    vol = null
    efectes.push(...nous)
    sordFins = performance.now() + ANTIREBOT
    opcions.enAterrar()
    return true
  }

  function acabaOna() {
    const enAcabar = ona?.enAcabar
    ona = null
    enAcabar?.()
  }

  function pas(ara: number) {
    // Es demana abans de pintar: si un fotograma falla, la peça aterra igualment
    // (si no, la partida es quedaria esperant-la).
    fotograma = requestAnimationFrame(pas)
    // Un fotograma lent (o la pestanya amagada) no fa saltar l'animació.
    const dt = limita((ara - anterior) / 1000, 0, 0.06)
    anterior = ara
    efectes = efectes.filter((e) => (e.t += dt / e.ritme) < e.durada)
    if (vol) {
      vol.t += vol.quieta ? dt : dt / vol.opcions.ritme
      if (vol.t >= (vol.quieta ? DURADA_QUIETA : DURADA_GIR)) aterra()
    }
    if (ona && (ona.efecte.t += dt) >= ona.fi) acabaOna()
    const ambTocs = vol !== null || ara < sordFins
    if (!g || !canvas || (!ambTocs && !ona && efectes.length === 0)) {
      desmunta()
      return
    }
    canvas.style.pointerEvents = ambTocs ? 'auto' : 'none'
    // Si el mapa s'acabava de moure (en triar una opció de la pista, per exemple),
    // encara n'arriben.
    if (fons && carregades.length !== copiades) copiaRajoles(fons)
    g.clearRect(0, 0, amplada, alcada)
    if (ona) pintaOna(g, ona.efecte, ona.fi)
    for (const e of efectes) e.pinta(g, e.t)
    if (vol) pintaVol(g, vol)
  }

  // ── Accions ──────────────────────────────────────────────────────────────

  function comenca(opcions: OpcionsGir): boolean {
    aterra()
    const sencera = creaPeca(opcions.contorn)
    if (!sencera || !munta() || !g || !canvas) return false
    const vista: Vista = { amplada, alcada, marges: opcions.marges }
    const quieta = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const escala = quieta ? 1 : escalaPeca(sencera, vista, !!opcions.detall)
    // Prou vèrtexs perquè, ampliat, el contorn no es vegi tallat.
    const peca = simplificaPeca(sencera, 0.7 / escala)
    const tros = creaTros(sencera.peces, sencera.centre)

    g.font = `700 100px ${lletra}`
    const mesura = (text: string) => g!.measureText(text).width / 100
    const nom = encaixaNom(opcions, peca, escala, amplada > 600 ? 40 : 34, mesura)
    // Quieta no es gira, i el lloc del nom està calculat per al dors: pot sortir
    // una mica de la peça.
    if (quieta) nom.sobresurt = true
    const [mx, my] = [nom.amplada / 2, nom.alcada / 2]

    vol = {
      opcions,
      peca,
      tros,
      nom,
      lloc: quieta
        ? encabeix(peca.centre, [-mx, -my, mx, my], vista)
        : llocPeca(peca, escala, nom, vista),
      escala,
      quieta,
      t: -(opcions.retard ?? 0) / opcions.ritme,
      // Es preparen ara: en aterrar, el mapa i la vista ja tenen prou feina.
      efectes:
        opcions.encert && !quieta
          ? [creaOna(peca.centre, opcions), creaImpacte(peca, tros, opcions)]
          : [creaRepos(tros, opcions)],
    }
    sordFins = performance.now() + ANTIREBOT
    // Fins aquí, si alguna cosa falla, no queda res sobre el mapa.
    posaEnMarxa(canvas)
    return true
  }

  function onaFinal({ territoris, primer, enAcabar }: OpcionsOna): boolean {
    aterra()
    if (!munta() || !canvas) return false
    const efecte = creaOnaFinal(territoris, primer, {
      amplada,
      alcada,
      lletra,
      nouLlenc,
      pintaTros,
    })
    if (!efecte) {
      desmunta()
      return false
    }
    ona = { efecte, fi: efecte.durada, enAcabar }
    posaEnMarxa(canvas)
    return true
  }

  function saltaOna() {
    if (ona) ona.fi = Math.min(ona.fi, ona.efecte.t + DURADA_COMIAT)
  }

  function posaEnMarxa(c: HTMLCanvasElement) {
    contenidor.append(c)
    c.style.pointerEvents = 'auto'
    anterior = performance.now()
    cancelAnimationFrame(fotograma)
    fotograma = requestAnimationFrame(pas)
  }

  function escurca() {
    if (performance.now() >= sordFins) aterra()
  }

  // Tocar el mapa amb una peça enlaire només escurça l'animació: no respon res.
  function enClic(e: Event) {
    e.stopPropagation()
    escurca()
  }

  function atura() {
    aterra()
    acabaOna()
    desmunta()
  }

  function destrueix() {
    vol = ona = null
    desmunta()
  }

  return { comenca, acaba: aterra, escurca, onaFinal, saltaOna, atura, destrueix }
}
