// La peça que es gira (mòdul pur, sense canvas ni Leaflet).
//
// Als jocs, el territori que es respon (tocant-lo o escrivint-ne el nom)
// s'aixeca del mapa com la peça d'un trencaclosques, es gira i ensenya el que duu
// escrit al darrere. Aquí hi ha la geometria: un prisma amb el contorn del
// territori, girat en 3D i projectat amb perspectiva; a quina mida i on s'ensenya;
// com s'hi encaixa el nom, i què fa a cada instant. El dibuix és a
// components/mapa/girPeca.ts.
//
// Coordenades en píxels del mapa: x cap a la dreta, y cap avall i z cap a qui
// mira. Els temps, en segons.

import { areaAnell, distanciaVora, puntEtiqueta, simplificaPoligon } from './puntEtiqueta'
import type { Poligon, Punt } from './puntEtiqueta'

type Vector = [number, number, number]

export const limita = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
export const interpola = (a: number, b: number, t: number) => a + (b - a) * t

// ── La peça ────────────────────────────────────────────────────────────────

export interface Peca {
  // Els polígons del territori (exterior i forats), relatius a `centre`, el més
  // gran primer. Exteriors en sentit horari i forats al revés: així, la cara
  // de fora de cada vora és sempre a la mateixa banda.
  peces: Poligon[]
  // On va el nom, i el punt sobre el qual gira.
  centre: Punt
  // Del centre al vèrtex més allunyat.
  radi: number
  area: number
}

// Els trossos més petits que aquesta part del més gran (illots, enclavaments
// diminuts) es queden al mapa.
const TROS_MINIM = 0.01

function areaAmbSigne(anell: Punt[]): number {
  let doble = 0
  for (let i = 0, j = anell.length - 1; i < anell.length; j = i++) {
    doble += anell[j]![0] * anell[i]![1] - anell[i]![0] * anell[j]![1]
  }
  return doble / 2
}

// Peça a partir del contorn del territori (una llista de polígons), o null si
// no té superfície.
export function creaPeca(contorn: Poligon[]): Peca | null {
  const mida = (p: Poligon) => (p[0] ? areaAnell(p[0]) : 0)
  const area = Math.max(0, ...contorn.map(mida))
  if (area === 0) return null
  const trossos = contorn
    .filter((p) => mida(p) >= area * TROS_MINIM)
    .sort((a, b) => mida(b) - mida(a))
  const centre = puntEtiqueta(trossos[0]!)
  const peces = trossos.map((p) =>
    p.map((anell, i) => {
      const relatiu = anell.map(([x, y]): Punt => [x - centre[0], y - centre[1]])
      return areaAmbSigne(relatiu) > 0 === (i === 0) ? relatiu : relatiu.reverse()
    })
  )
  const radi = Math.max(...peces.flatMap((p) => p[0]!.map(([x, y]) => Math.hypot(x, y))))
  return { peces, centre, radi, area }
}

// La mateixa peça amb només els vèrtexs que es noten (tolerància en píxels).
export function simplificaPeca(peca: Peca, tolerancia: number): Peca {
  return { ...peca, peces: peca.peces.map((p) => simplificaPoligon(p, tolerancia)) }
}

// ── Gir i perspectiva ──────────────────────────────────────────────────────

// Eix del gir: al pla del mapa i una mica inclinat (rad), perquè es giri com
// una fitxa i no com una porta.
const INCLINACIO = -0.24
const EIX: Punt = [Math.sin(INCLINACIO), -Math.cos(INCLINACIO)]
// D'on ve la llum: de dalt a l'esquerra, com la del relleu dels mapes.
const LLUM: Vector = [-0.38, -0.55, 0.74]

// On van a parar els eixos x, y i z en girar `angle` radians (Rodrigues).
function rotacio(angle: number): [Vector, Vector, Vector] {
  const [ax, ay] = EIX
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const k = 1 - c
  return [
    [c + ax * ax * k, ax * ay * k, -ay * s],
    [ax * ay * k, c + ay * ay * k, ax * s],
    [ay * s, -ax * s, c],
  ]
}

const DEL_REVES = rotacio(Math.PI)

// Llum que rep la cara de davant, segons on mira (1 = plana, com el mapa).
const llumDavant = (z: Vector) => (LLUM[0] * z[0] + LLUM[1] * z[1] + LLUM[2] * z[2]) / LLUM[2]

// Un punt de la peça tal com queda vist pel darrere (en pla, sense perspectiva).
function giraPunt([x, y]: Punt, escala = 1): Punt {
  const [ex, ey] = DEL_REVES
  return [(ex[0] * x + ey[0] * y) * escala, (ex[1] * x + ey[1] * y) * escala]
}

export interface EstatPeca {
  // On és el centre de la peça a la pantalla.
  x: number
  y: number
  escala: number
  // Radians: 0, de cara (el mapa); π, del revés (el nom).
  gir: number
  gruix: number
}

export interface Cara {
  anells: Punt[][]
  visible: boolean
  // Del pla de la cara a la pantalla (a, b, c, d, e, f de canvas): a la de
  // davant, des de píxels del mapa relatius al centre; a la del darrere, des
  // de píxels de pantalla, amb el nom dret quan la peça és del tot del revés.
  transformacio: [number, number, number, number, number, number]
  // 1 = il·luminada com el mapa pla; menys, a contrallum.
  llum: number
}

export interface Paret {
  // Els dos de la cara de davant i, seguint el contorn, els dos de la del darrere.
  vertexs: [Punt, Punt, Punt, Punt]
  llum: number
}

export interface PecaProjectada {
  davant: Cara
  darrere: Cara
  // Només les que es veuen, de més lluny a més a prop.
  parets: Paret[]
  // Centre del prisma a la pantalla.
  centre: Punt
}

export function projecta(peca: Peca, estat: EstatPeca): PecaProjectada {
  const { x, y, escala, gir, gruix } = estat
  const [ex, ey, ez] = rotacio(gir)
  const anells = peca.peces.flat()
  // Distància a l'ull: prou lluny perquè la perspectiva es noti sense deformar.
  const ull = Math.max(260, peca.radi * escala * 5)

  const cara = (z0: number) => {
    const desplacament: Vector = [ez[0] * z0, ez[1] * z0, ez[2] * z0]
    const p0 = ull / (ull - desplacament[2])
    return {
      origen: [x + desplacament[0] * p0, y + desplacament[1] * p0] as Punt,
      augment: p0,
      vertexs: anells.map((anell) =>
        anell.map(([a, b]): Vector => {
          const u = a * escala
          const v = b * escala
          const z = ex[2] * u + ey[2] * v + desplacament[2]
          const p = ull / (ull - z)
          return [
            x + (ex[0] * u + ey[0] * v + desplacament[0]) * p,
            y + (ex[1] * u + ey[1] * v + desplacament[1]) * p,
            z,
          ]
        })
      ),
    }
  }
  const davant = cara(gruix / 2)
  const darrere = cara(-gruix / 2)
  const pla = (anell: Vector[]) => anell.map(([px, py]): Punt => [px, py])
  const llumCara = llumDavant(ez)

  const parets: (Paret & { z: number })[] = []
  anells.forEach((anell, n) => {
    const dalt = davant.vertexs[n]!
    const baix = darrere.vertexs[n]!
    for (let i = anell.length - 1, j = 0; j < anell.length; i = j++) {
      const vertexs = [dalt[i]!, dalt[j]!, baix[j]!, baix[i]!]
      const quad = pla(vertexs)
      // Les que miren enrere les tapa la peça mateixa.
      if (areaAmbSigne(quad) >= 0) continue
      const dx = anell[j]![0] - anell[i]![0]
      const dy = anell[j]![1] - anell[i]![1]
      const llarg = Math.hypot(dx, dy) || 1
      // Normal cap enfora (dy, −dx), girada amb la peça.
      const normal = [0, 1, 2].map((k) => (ex[k]! * dy - ey[k]! * dx) / llarg) as Vector
      const incidencia = normal[0] * LLUM[0] + normal[1] * LLUM[1] + normal[2] * LLUM[2]
      parets.push({
        vertexs: quad as Paret['vertexs'],
        llum: 0.62 + 0.5 * Math.max(0, incidencia),
        z: vertexs.reduce((total, v) => total + v[2], 0),
      })
    }
  })
  parets.sort((p, q) => p.z - q.z)

  const anellsDavant = davant.vertexs.map(pla)
  const anellsDarrere = darrere.vertexs.map(pla)
  const f = davant.augment * escala
  // El nom va escrit del revés de la peça: dret quan aquesta ha fet mitja volta.
  const [tx, ty] = rotacio(gir - Math.PI)
  const g = darrere.augment
  return {
    davant: {
      anells: anellsDavant,
      visible: anellsDavant.reduce((total, a) => total + areaAmbSigne(a), 0) > 0,
      transformacio: [ex[0] * f, ex[1] * f, ey[0] * f, ey[1] * f, ...davant.origen],
      llum: limita(llumCara, 0.35, 1.3),
    },
    darrere: {
      anells: anellsDarrere,
      visible: anellsDarrere.reduce((total, a) => total + areaAmbSigne(a), 0) < 0,
      transformacio: [tx[0] * g, tx[1] * g, ty[0] * g, ty[1] * g, ...darrere.origen],
      llum: limita(-llumCara, 0.35, 1.3),
    },
    parets,
    centre: [
      (davant.origen[0] + darrere.origen[0]) / 2,
      (davant.origen[1] + darrere.origen[1]) / 2,
    ],
  }
}

// El mateix gir vist sense perspectiva, per a les peces de l'ona final: volen
// baixes, no es notaria, i en són moltes alhora.
export interface GirPla {
  // Del pla de la peça a la pantalla (a, b, c, d de canvas).
  matriu: [number, number, number, number]
  // Cap on es veu desplaçada la cara de davant, per cada px que se separa del centre.
  normal: Punt
  // Es veu la cara de davant (el mapa) o la del darrere.
  deCara: boolean
  // Com a `Cara`, la de la cara que es veu.
  llum: number
}

// Justa de cantell, una forma plana no té amplada, i el gruix (la mateixa forma
// repetida) es veuria com uns quants fils: en queda sempre a aquest angle (rad).
const MINIM_CANTELL = 0.08

export function giraPla(gir: number): GirPla {
  const cantell = (Math.floor(gir / Math.PI) + 0.5) * Math.PI
  const falta = MINIM_CANTELL - Math.abs(gir - cantell)
  const [ex, ey, ez] = rotacio(falta > 0 ? gir + (gir < cantell ? -falta : falta) : gir)
  const deCara = ez[2] > 0
  return {
    matriu: [ex[0], ex[1], ey[0], ey[1]],
    normal: [ez[0], ez[1]],
    deCara,
    llum: limita(deCara ? llumDavant(ez) : -llumDavant(ez), 0.35, 1.3),
  }
}

// ── On i a quina mida s'ensenya ────────────────────────────────────────────

// El mapa que es veu i les franges que hi tapa el HUD (px).
export interface Vista {
  amplada: number
  alcada: number
  marges: { dalt: number; baix: number; esquerra: number }
}

// x0, y0, x1, y1
type Caixa = [number, number, number, number]

const MARGE = 14
// Costat (px) del quadrat amb la mateixa àrea que la peça ensenyada: prou gran
// perquè el nom s'hi llegeixi, també als municipis que al mapa són un punt.
const COSTAT_MIN = 108
const COSTAT_MAX = 190
// Les que ja són més grans també s'acosten una mica.
const ESCALA_MIN = 1.15
// La peça s'ensenya una mica més amunt d'on era: el dit no la tapa.
const PUJA_PX = 34

function espaiLliure({ amplada, alcada, marges }: Vista): Caixa {
  const x0 = marges.esquerra + MARGE
  const y0 = marges.dalt + MARGE
  return [
    x0,
    y0,
    Math.max(x0 + 40, amplada - MARGE),
    Math.max(y0 + 40, alcada - marges.baix - MARGE),
  ]
}

// Caixa de la peça relativa al centre, vista pel davant i pel darrere alhora.
function caixaPeca(peca: Peca): Caixa {
  const caixa: Caixa = [0, 0, 0, 0]
  for (const anell of peca.peces.flat()) {
    for (const punt of anell) {
      for (const [x, y] of [punt, giraPunt(punt)]) {
        caixa[0] = Math.min(caixa[0], x)
        caixa[1] = Math.min(caixa[1], y)
        caixa[2] = Math.max(caixa[2], x)
        caixa[3] = Math.max(caixa[3], y)
      }
    }
  }
  return caixa
}

// Quant creix la peça quan és a dalt (menys d'1 si, tan gran, no hi cabria). Al mòbil,
// si a més del nom ha de dur un detall, una mica més.
export function escalaPeca(peca: Peca, vista: Vista, ambDetall = false): number {
  const [x0, y0, x1, y1] = espaiLliure(vista)
  const [a, b, c, d] = caixaPeca(peca)
  const costat = limita(vista.amplada * (ambDetall ? 0.38 : 0.29), COSTAT_MIN, COSTAT_MAX)
  const cap = Math.min((x1 - x0) / (c - a), (y1 - y0) / (d - b))
  return Math.min(Math.max(costat / Math.sqrt(peca.area), ESCALA_MIN), cap)
}

// Desplaça `centre` el mínim perquè una caixa que hi va centrada quedi dins
// l'espai lliure.
export function encabeix([x, y]: Punt, [a, b, c, d]: Caixa, vista: Vista): Punt {
  const [x0, y0, x1, y1] = espaiLliure(vista)
  const dins = (v: number, min: number, max: number) =>
    min <= max ? limita(v, min, max) : (min + max) / 2
  return [dins(x, x0 - a, x1 - c), dins(y, y0 - b, y1 - d)]
}

// On s'ensenya la peça: a prop d'on era, amb ella i el seu nom sencers.
export function llocPeca(peca: Peca, escala: number, nom: NomEncaixat, vista: Vista): Punt {
  const [a, b, c, d] = caixaPeca(peca)
  const caixa: Caixa = [
    Math.min(a * escala, -nom.amplada / 2),
    Math.min(b * escala, -nom.alcada / 2),
    Math.max(c * escala, nom.amplada / 2),
    Math.max(d * escala, nom.alcada / 2),
  ]
  return encabeix([peca.centre[0], peca.centre[1] - PUJA_PX], caixa, vista)
}

// ── El nom, al dors ────────────────────────────────────────────────────────

// El que la peça duu escrit al darrere.
export interface Dors {
  nom: string
  // A sota i més petit (la comarca d'una capital, per exemple).
  detall?: string
}

export interface NomEncaixat {
  // Cos de lletra del nom (px).
  cos: number
  // El nom i, a sota, el detall. `y`: el mig de la línia, respecte del del conjunt.
  linies: { text: string; cos: number; amplada: number; y: number }[]
  // Mida (px) del conjunt: el símbol ✓ o ✕ i, a sota, les línies.
  amplada: number
  alcada: number
  // No hi cap: el nom sobresurt de la peça (i es pinta amb contorn).
  sobresurt: boolean
}

// Alçades relatives al cos: cada línia (i el símbol, que és rodó), i l'espai que
// ocupa el símbol fins al nom.
export const ALCADA_LINIA = 1.04
const ALCADA_SIMBOL = 1.3
const COS_MIN = 16
const COS_SOBRESURT = 17
// El detall va amb la lletra més petita, però que es llegeixi (px).
const COS_DETALL = 0.62
const COS_DETALL_MIN = 13
// I sencer: partir-lo ha de fer créixer la lletra almenys un 20 %.
const COST_PARTIR_DETALL = 1.2

// Un text amb la seva amplada, amb cos 1.
interface Mesurat {
  text: string
  amplada: number
}

// Un article o una preposició no poden acabar una línia («Conca de | Barberà»). Als
// noms oficials, són les paraules curtes en minúscula.
const ENLLAC = /^\p{Ll}{1,4}$/u

// Per a cada nombre de línies possible, el repartiment de paraules que fa la
// línia més llarga tan curta com es pot. `mesura` dona l'amplada d'un text amb
// cos 1.
function reparteix(nom: string, mesura: (text: string) => number): Mesurat[][] {
  const mots = nom.split(' ').map((text): Mesurat => ({ text, amplada: mesura(text) }))
  const espai = mesura(' ')
  const llargada = (linies: Mesurat[]) => Math.max(...linies.map((l) => l.amplada))
  const millors: Mesurat[][] = []
  // Cada bit diu si hi ha salt de línia després d'aquella paraula.
  for (let salts = 0; salts < 1 << (mots.length - 1); salts++) {
    if (mots.some((mot, i) => salts & (1 << i) && ENLLAC.test(mot.text))) continue
    const linies = [{ ...mots[0]! }]
    for (let i = 1; i < mots.length; i++) {
      const [mot, ultima] = [mots[i]!, linies[linies.length - 1]!]
      if (salts & (1 << (i - 1))) linies.push({ ...mot })
      else {
        ultima.text += ` ${mot.text}`
        ultima.amplada += espai + mot.amplada
      }
    }
    const n = linies.length - 1
    if (!millors[n] || llargada(linies) < llargada(millors[n])) millors[n] = linies
  }
  // (Pot no haver-n'hi cap amb aquell nombre de línies.)
  return millors.filter(Boolean)
}

// El nom amb la lletra més gran que cap dins la peça vista pel darrere (amb
// menys línies, si n'hi ha més d'una opció), i el detall a sota.
export function encaixaNom(
  { nom, detall }: Dors,
  peca: Peca,
  escala: number,
  cosMaxim: number,
  mesura: (text: string) => number
): NomEncaixat {
  const dors = simplificaPoligon(
    peca.peces[0]!.map((anell) => anell.map((punt) => giraPunt(punt, escala))),
    1
  )
  const detalls = detall ? reparteix(detall, mesura) : [[]]
  const opcions = reparteix(nom, mesura)
    .flatMap((delNom) => detalls.map((delDetall) => ({ delNom, delDetall })))
    .sort((a, b) => a.delNom.length + a.delDetall.length - b.delNom.length - b.delDetall.length)
  function munta({ delNom, delDetall }: (typeof opcions)[number], cos: number): NomEncaixat {
    const linies: NomEncaixat['linies'] = []
    let alcada = cos * ALCADA_SIMBOL
    const afegeix = (textos: Mesurat[], c: number) => {
      for (const { text, amplada } of textos) {
        linies.push({ text, cos: c, amplada: amplada * c, y: alcada + (c * ALCADA_LINIA) / 2 })
        alcada += c * ALCADA_LINIA
      }
    }
    afegeix(delNom, cos)
    afegeix(delDetall, Math.max(COS_DETALL_MIN, cos * COS_DETALL))
    for (const linia of linies) linia.y -= alcada / 2
    const amplada = Math.max(...linies.map((l) => l.amplada))
    return { cos, linies, amplada, alcada, sobresurt: false }
  }
  // El símbol i cada línia, amb una mica d'aire als costats, han de quedar a dins.
  function hiCap({ cos, linies, alcada }: NomEncaixat): boolean {
    const diametre = cos * ALCADA_LINIA
    const simbol = { cos, amplada: diametre, y: (diametre - alcada) / 2 }
    return [simbol, ...linies].every((fila) => {
      const mitja = (fila.cos * ALCADA_LINIA) / 2
      for (let i = -4; i <= 4; i++) {
        const x = (i / 4) * (fila.amplada / 2 + 6)
        if (distanciaVora(x, fila.y - mitja, dors) <= 0) return false
        if (distanciaVora(x, fila.y + mitja, dors) <= 0) return false
      }
      return true
    })
  }
  let millor: NomEncaixat | null = null
  let nota = 0
  for (const o of opcions) {
    const pes = COST_PARTIR_DETALL ** -o.delDetall.length
    // (Quan en troba una que hi cap, `nota` ja descarta les més petites.)
    for (let cos = cosMaxim; cos >= COS_MIN && cos * pes > nota; cos--) {
      const encaixat = munta(o, cos)
      if (hiCap(encaixat)) {
        millor = encaixat
        nota = cos * pes
      }
    }
  }
  if (millor) return millor
  return opcions
    .map((o) => ({ ...munta(o, COS_SOBRESURT), sobresurt: true }))
    .reduce((a, b) =>
      Math.max(b.amplada, b.alcada * 1.5) < Math.max(a.amplada, a.alcada * 1.5) ? b : a
    )
}

// ── Què fa a cada instant ──────────────────────────────────────────────────

const PUJA = 0.56
const MOSTRA = 0.85
const BAIXA = 0.36
export const DURADA_GIR = PUJA + MOSTRA + BAIXA

export interface MomentGir {
  // 0 = al seu lloc del mapa; 1 = a dalt, on s'ensenya.
  enlaire: number
  // De 0 (de cara) a 2π (de cara un altre cop), passant per π (el nom).
  gir: number
  // Desplaçament lateral (px): si s'ha fallat, la peça «diu que no».
  sacseig: number
  // Avanç (0-1) del reflex que travessa el dors si s'ha encertat.
  reflex: number
  // Força (0-1) de l'aura si s'ha encertat.
  aura: number
}

const surt = (t: number) => 1 - (1 - t) ** 3
const surtAmbRebot = (t: number, k: number) => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2
const suau = (t: number) => t * t * (3 - 2 * t)

export function momentGir(t: number, encert: boolean): MomentGir {
  const moment: MomentGir = { enlaire: 0, gir: 0, sacseig: 0, reflex: 0, aura: 0 }
  if (t < PUJA) {
    const a = limita(t / PUJA)
    moment.enlaire = surt(a)
    moment.gir = Math.PI * surtAmbRebot(limita((a - 0.1) / 0.9) ** 1.5, 0.9)
    if (encert) moment.aura = limita(surtAmbRebot(limita((a - 0.6) / 0.4), 2))
    return moment
  }
  if (t < PUJA + MOSTRA) {
    const u = t - PUJA
    const a = u / MOSTRA
    moment.enlaire = 1
    moment.gir = Math.PI + 0.05 * Math.sin(a * Math.PI)
    if (encert) {
      moment.aura = 1
      moment.reflex = limita((u - 0.05) / 0.55)
    } else {
      const no = Math.exp(-3.4 * u) * Math.sin(23 * u) * (1 - a ** 3)
      moment.gir += 0.75 * no
      moment.sacseig = 9 * no
    }
    return moment
  }
  const a = limita((t - PUJA - MOSTRA) / BAIXA)
  moment.enlaire = 1 - a ** 2.4
  moment.gir = Math.PI + Math.PI * suau(limita(a / 0.86))
  if (encert) moment.aura = moment.enlaire
  return moment
}

// L'encert fa saltar les veïnes com una ona. Alçada (0-1) del saltet d'una
// veïna a distància `d` (0 = al costat, 1 = la més allunyada que salta) `t`
// segons després d'aterrar.
const RETARD_ONA = 0.75
const SALT = 0.3
const REBOT = 0.18
export const DURADA_ONA = RETARD_ONA + SALT + REBOT

export function saltet(t: number, d: number): number {
  const u = t - d * RETARD_ONA
  if (u <= 0 || u >= SALT + REBOT) return 0
  const forca = Math.exp(-2.6 * d)
  if (u < SALT) return forca * Math.sin((u / SALT) * Math.PI)
  return 0.22 * forca * Math.sin(((u - SALT) / REBOT) * Math.PI)
}
