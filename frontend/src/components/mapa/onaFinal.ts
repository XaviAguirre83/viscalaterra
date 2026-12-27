import type { PathOptions } from 'leaflet'
import { DURADA_VOLTA, momentVolta, planificaOna } from '@/data/onaFinal'
import { giraPla, interpola, limita } from '@/data/peca3d'
import type { Poligon, Punt } from '@/data/puntEtiqueta'
import {
  BUIT,
  creaTros,
  DAURAT,
  RESPLENDOR,
  VEL,
  type Efecte,
  type Llenc,
  type Tros,
} from './pintura'

// Dibuix de l'ona final; l'ordre i els temps són a @/data/onaFinal.
//
// El mapa s'apaga i una ona, que surt de l'última peça encertada, el torna a
// encendre: cada territori salta, fa una volta (amb el dors daurat) i ensenya el
// seu nom. Quan tots són al seu lloc, el mapa complet resplendeix.

export interface TerritoriMapa {
  nom: string
  // Segona línia, si n'hi ha (la capital, a Comarques i capitals).
  detall?: string
  // On va el nom, en px del contenidor del mapa.
  centre: Punt
  // Es demanen quan li toca: tots de cop, amb centenars de municipis, encallarien
  // el mapa.
  contorn: () => Poligon[]
  estil: () => PathOptions
}

// El que hi posa el canvas que hi ha sobre el mapa (./girPeca).
export interface Estris {
  amplada: number
  alcada: number
  // Tipografia dels noms.
  lletra: string
  // Un altre canvas de la mida del mapa (amb menys resolució, si es demana).
  nouLlenc: (resolucio?: number) => Llenc | null
  // Un territori igual que al mapa.
  pintaTros: (k: Llenc, tros: Tros, estil: PathOptions) => void
}

// Segons que triga a apagar-se el mapa, i que es deixa veure quan ja és complet (la
// resplendor s'acaba una mica abans).
const APAGA = 0.4
const DURADA_COMPLET = 1.9
const DURADA_HALO = 1.6
// Un territori que torna al seu lloc fa un centelleig.
const DURADA_CENTELLEIG = 0.35
// Un nom surt amb un rebot, daurat una estona (és el que toca llegir), i s'esvaeix
// quan un altre li pren el lloc.
const DURADA_ENTRADA = 0.22
const DURADA_DAURAT = 0.45
const DURADA_SORTIDA = 0.18
// La resplendor és difosa: amb aquests píxels reals per px n'hi ha prou.
const RESOLUCIO_HALO = 0.5
const DORS = '#f2b818'
const TERRA = '#6d4c34'

// null si el navegador no dona prou canvas.
export function creaOnaFinal(
  territoris: TerritoriMapa[],
  primer: number,
  estris: Estris
): Efecte | null {
  const { amplada, alcada, lletra, nouLlenc, pintaTros } = estris
  // El vel, amb un forat a cada territori que ja s'ha encès, i la silueta de tots
  // plegats, per a la resplendor.
  const vel = nouLlenc()
  const silueta = nouLlenc(RESOLUCIO_HALO)
  if (!vel || !silueta) return null
  vel.fillStyle = `rgba(${VEL}, 0.7)`
  vel.fillRect(0, 0, amplada, alcada)
  // A partir d'ara, omplir-hi alguna cosa l'esborra (del tot: amb color opac).
  vel.globalCompositeOperation = 'destination-out'
  vel.fillStyle = '#000'
  silueta.fillStyle = `rgb(${RESPLENDOR})`

  const cos = amplada > 600 ? 17 : 15
  const cosDetall = cos * 0.8
  const fontNom = `700 ${cos}px ${lletra}`
  const fontDetall = `600 ${cosDetall}px ${lletra}`
  const mesura = (text: string, font: string) => {
    vel.font = font
    return vel.measureText(text).width
  }
  const { salts, noms, completa } = planificaOna(
    territoris.map(({ nom, detall, centre }) => ({
      centre,
      amplada: Math.max(mesura(nom, fontNom), detall ? mesura(detall, fontDetall) : 0) + 6,
      alcada: cos * 1.2 + (detall ? cosDetall * 1.15 : 0),
    })),
    primer,
    { amplada, alcada }
  )

  const trossos: (Tros & { estil: PathOptions })[] = []
  const tros = (i: number) => {
    const { contorn, estil } = territoris[i]!
    return (trossos[i] ??= { ...creaTros(contorn()), estil: estil() })
  }
  function encen(i: number) {
    vel!.fill(tros(i).cami, 'evenodd')
    silueta!.fill(tros(i).cami, 'evenodd')
  }
  // El primer ja és al seu lloc.
  if (salts[0]) encen(salts[0].i)
  // Quants n'hi ha que ja han acabat.
  let fets = 1

  // Resplendor al voltant del mapa complet; es prepara un sol cop.
  let halo: Llenc | null = null
  function pintaHalo(k: Llenc, forca: number) {
    if (!halo) {
      halo = nouLlenc(RESOLUCIO_HALO)
      if (!halo) return
      halo.shadowColor = `rgb(${RESPLENDOR})`
      for (const radi of [10, 30, 60]) {
        halo.shadowBlur = radi * RESOLUCIO_HALO
        halo.drawImage(silueta!.canvas, 0, 0, amplada, alcada)
      }
      halo.shadowColor = 'transparent'
      halo.globalCompositeOperation = 'destination-out'
      halo.drawImage(silueta!.canvas, 0, 0, amplada, alcada)
    }
    k.globalAlpha = forca
    k.drawImage(halo.canvas, 0, 0, amplada, alcada)
    k.globalAlpha = 1
  }

  function pintaVolta(k: Llenc, i: number, avanc: number) {
    const { cami, caixa, estil } = tros(i)
    const [x, y] = [caixa[0] + caixa[2] / 2, caixa[1] + caixa[3] / 2]
    const mida = Math.sqrt(caixa[2] * caixa[3])
    const { alcada: h, escala, gir } = momentVolta(avanc, mida)
    const { matriu, normal, deCara, llum } = giraPla(gir)
    const [a, b, c, d] = matriu.map((v) => v * escala) as typeof matriu
    // Pinta-hi alguna cosa amb la peça girada, desplaçada (dx, dy).
    const girat = (dx: number, dy: number, pinta: () => void) => {
      k.save()
      k.transform(a, b, c, d, x + dx, y + dy)
      k.translate(-x, -y)
      pinta()
      k.restore()
    }
    k.fillStyle = 'rgba(8, 14, 22, 0.35)'
    girat(h * 0.35, h * 0.6, () => k.fill(cami, 'evenodd'))
    // El gruix: la mateixa forma, des de la cara amagada fins a la que es veu.
    const mig = ((deCara ? 1 : -1) * limita(mida * 0.1, 1.5, 5)) / 2
    k.fillStyle = TERRA
    for (const z of [-mig, -mig / 3, mig / 3]) {
      girat(normal[0] * z, normal[1] * z - h, () => k.fill(cami, 'evenodd'))
    }
    girat(normal[0] * mig, normal[1] * mig - h, () => {
      if (deCara) pintaTros(k, tros(i), estil)
      else {
        k.fillStyle = DORS
        k.fill(cami, 'evenodd')
      }
      k.fillStyle =
        llum < 1 ? `rgba(12, 20, 32, ${(1 - llum) * 0.7})` : `rgba(255, 255, 255, ${llum - 1})`
      k.fill(cami, 'evenodd')
    })
  }

  function pintaNom(k: Llenc, i: number, [x, y]: Punt, escala: number) {
    const { nom, detall } = territoris[i]!
    k.save()
    k.translate(x, y)
    k.scale(escala, escala)
    const linia = (text: string, font: string, dy: number) => {
      k.font = font
      k.strokeText(text, 0, dy)
      k.fillText(text, 0, dy)
    }
    linia(nom, fontNom, detall ? -cosDetall * 0.55 : 0)
    if (detall) linia(detall, fontDetall, cos * 0.6)
    k.restore()
  }

  return {
    t: 0,
    durada: completa + DURADA_COMPLET,
    ritme: 1,
    pinta(k, t) {
      while (fets < salts.length && t >= salts[fets]!.t + DURADA_VOLTA) encen(salts[fets++]!.i)
      k.save()
      k.globalAlpha = limita(t / APAGA)
      k.drawImage(vel.canvas, 0, 0, amplada, alcada)
      k.globalAlpha = 1
      const brilla = (t - completa) / DURADA_HALO
      if (brilla > 0 && brilla < 1) pintaHalo(k, Math.sin(Math.PI * brilla))

      // Els que acaben d'aterrar, amb el seu centelleig.
      for (let j = fets - 1; j > 0; j--) {
        const a = (t - salts[j]!.t - DURADA_VOLTA) / DURADA_CENTELLEIG
        if (a >= 1) break
        k.fillStyle = `rgba(255, 250, 232, ${0.6 * (1 - a) ** 2})`
        k.fill(tros(salts[j]!.i).cami, 'evenodd')
      }

      const volen = []
      for (let j = fets; j < salts.length && salts[j]!.t < t; j++) {
        volen.push({ i: salts[j]!.i, avanc: (t - salts[j]!.t) / DURADA_VOLTA })
      }
      k.fillStyle = `rgba(${BUIT}, 0.85)`
      for (const { i } of volen) k.fill(tros(i).cami, 'evenodd')
      // Els de més amunt, al damunt.
      volen.sort((a, b) => Math.abs(b.avanc - 0.5) - Math.abs(a.avanc - 0.5))
      for (const { i, avanc } of volen) pintaVolta(k, i, avanc)

      k.textAlign = 'center'
      k.textBaseline = 'middle'
      k.lineJoin = 'round'
      k.lineWidth = cos * 0.3
      k.strokeStyle = `rgba(${VEL}, 0.9)`
      for (const { i, centre, surt, marxa } of noms) {
        if (t < surt || t > marxa + DURADA_SORTIDA) continue
        const entra = limita((t - surt) / DURADA_ENTRADA)
        const ambRebot = 1 + 2.2 * (entra - 1) ** 3 + 1.2 * (entra - 1) ** 2
        k.globalAlpha = Math.min(limita(entra * 2), 1 - limita((t - marxa) / DURADA_SORTIDA))
        k.fillStyle = t < surt + DURADA_DAURAT ? `rgb(${DAURAT})` : '#fff'
        pintaNom(k, i, centre, interpola(0.5, 1, ambRebot))
      }
      k.restore()
    },
  }
}
