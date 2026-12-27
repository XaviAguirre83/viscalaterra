// L'ona final (mòdul pur, sense canvas ni Leaflet).
//
// En completar una partida, una ona surt de l'última peça encertada i recorre
// el mapa: cada territori salta, fa una volta i ensenya el seu nom. Aquí es
// decideix quan li toca a cadascun i quina estona es veu cada nom, perquè no
// se'n trepitgin mai dos. El dibuix és a components/mapa/onaFinal.ts.
//
// Coordenades en píxels del mapa; els temps, en segons.

import { limita } from './peca3d'
import type { Punt } from './puntEtiqueta'

export interface TerritoriOna {
  // On va el nom, centrat. També és el punt que en marca l'ordre.
  centre: Punt
  // Mida del nom.
  amplada: number
  alcada: number
}

export interface NomOna {
  // De quin territori de la llista és, i on va centrat.
  i: number
  centre: Punt
  // De quan a quan es veu (Infinity: es queda fins al final).
  surt: number
  marxa: number
}

export interface Ona {
  // Quan salta cada territori, en ordre.
  salts: { i: number; t: number }[]
  noms: NomOna[]
  // Quan torna a ser al seu lloc l'últim.
  completa: number
}

interface Mapa {
  amplada: number
  alcada: number
}

// La volta de cada territori i, a mig fer-la, quan en surt el nom.
export const DURADA_VOLTA = 0.75
const SURT_NOM = 0.3
// El primer, el de l'última resposta, ja és al seu lloc: només n'apareix el nom, i
// els altres s'esperen una mica.
const ESPERA_PRIMER = 0.55
// Un nom es queda fins que un altre necessita el seu lloc, però com a mínim això. I
// se'n va una mica abans que surti l'altre.
const MINIM_NOM = 0.55
const RELLEU = 0.1
// Fins a aquesta quantitat surten tots els noms, un per un. Amb més (en deu segons
// no es podrien llegir), només els que troben lloc.
const MAX_TOTS_ELS_NOMS = 80
// Quants territoris es poden avançar a un altre, si el nom d'aquell no hi cap.
const AVANCATS = 12
// Espai (px) entre noms i fins a la vora del mapa.
const MARGE = 3

// Temps entre un territori i el següent. Com més n'hi ha, més de pressa: totes
// les comarques triguen uns 7 segons, i tots els municipis, uns 10.
const compas = (quants: number) => 9 / (quants + 20)

// L'ona surt del territori `primer` cap enfora.
export function planificaOna(territoris: TerritoriOna[], primer: number, mapa: Mapa): Ona {
  const ona: Ona = { salts: [], noms: [], completa: 0 }
  const origen = territoris[primer]?.centre
  if (!origen) return ona
  const lluny = ({ centre: [x, y] }: TerritoriOna) => Math.hypot(x - origen[0], y - origen[1])
  const ordre = territoris
    .map((territori, i) => ({ i, lluny: i === primer ? -1 : lluny(territori) }))
    .sort((a, b) => a.lluny - b.lluny)
    .map(({ i }) => i)

  const llocs = territoris.map((territori) => encaixa(territori, mapa))
  const trepitja = (i: number, j: number) => {
    const [a, b] = [territoris[i]!, territoris[j]!]
    const [[ax, ay], [bx, by]] = [llocs[i]!, llocs[j]!]
    return (
      Math.abs(ax - bx) < (a.amplada + b.amplada) / 2 + MARGE &&
      Math.abs(ay - by) < (a.alcada + b.alcada) / 2 + MARGE
    )
  }
  // Els noms que es veuen ara.
  let visibles: NomOna[] = []
  const surtNom = (i: number, surt: number) => {
    visibles = visibles.filter((v) => {
      if (!trepitja(i, v.i)) return true
      v.marxa = surt - RELLEU
      return false
    })
    const nom = { i, centre: llocs[i]!, surt, marxa: Infinity }
    visibles.push(nom)
    ona.noms.push(nom)
  }

  const pendents = [...ordre]
  const calenTots = territoris.length <= MAX_TOTS_ELS_NOMS
  const pas = compas(territoris.length)
  let t = 0
  while (pendents.length > 0) {
    // El primer que pot ensenyar el nom sense treure'n cap d'acabat de sortir.
    const prouVist = (v: NomOna) => t + SURT_NOM - RELLEU - v.surt >= MINIM_NOM
    const lliure = pendents
      .slice(0, AVANCATS)
      .findIndex((i) => visibles.every((v) => prouVist(v) || !trepitja(i, v.i)))
    if (lliure < 0 && calenTots) {
      t += pas / 4
      continue
    }
    const [i] = pendents.splice(Math.max(0, lliure), 1)
    if (lliure >= 0) surtNom(i!, t + SURT_NOM)
    ona.salts.push({ i: i!, t })
    ona.completa = t + DURADA_VOLTA
    t += ona.salts.length === 1 ? ESPERA_PRIMER : pas
  }

  // Amb el mapa complet, tornen a sortir els noms que hi càpiguen.
  for (const i of ordre) {
    if (!visibles.some((v) => trepitja(i, v.i))) surtNom(i, ona.completa)
  }
  return ona
}

// On va el nom: centrat al territori o, si no hi cap sencer, tan a prop com pugui.
function encaixa({ centre: [x, y], amplada, alcada }: TerritoriOna, mapa: Mapa): Punt {
  const dins = (v: number, mig: number, max: number) =>
    max < 2 * mig ? max / 2 : limita(v, mig, max - mig)
  return [dins(x, amplada / 2 + MARGE, mapa.amplada), dins(y, alcada / 2 + MARGE, mapa.alcada)]
}

// ── Què fa cada territori quan li toca ─────────────────────────────────────

export interface MomentVolta {
  // Quant s'ha aixecat (px) i quant ha crescut.
  alcada: number
  escala: number
  // Radians: una volta sencera.
  gir: number
}

// `avanc`: de 0 (surt) a 1 (ja torna a ser al seu lloc). `mida`: el costat del
// territori (px). Els petits creixen més, en proporció: si no, no es veurien.
export function momentVolta(avanc: number, mida: number): MomentVolta {
  const enlaire = Math.sin(Math.PI * avanc)
  return {
    alcada: enlaire * limita(mida * 0.35, 6, 18),
    escala: 1 + enlaire * limita(16 / mida, 0.12, 0.9),
    gir: 2 * Math.PI * avanc * avanc * (3 - 2 * avanc),
  }
}
