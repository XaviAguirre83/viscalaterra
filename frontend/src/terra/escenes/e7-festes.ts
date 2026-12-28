/**
 * Escena 7 · L'any en festes («Terra que compta l'any… la Flama del Canigó»).
 *
 * Un calendari de taco perd els fulls de festa en festa i s'atura a Tots Sants.
 * Cauen les fulles: hi ha la Castanyera, amb el fogó i les paperines. Cauen
 * volves de neu: davant de la masia, la canalla fa anar el bastó i el Tió caga
 * els regals (i, si es busca bé, no és pas l'únic). I amunt les espurnes: la
 * Flama baixa del cim del Canigó i atia les fogueres de Sant Joan.
 */
import { estel, persona, type Persona } from './figures'
import {
  BLAU,
  COS,
  COS_FOSC,
  NIT,
  OR,
  TERRA_Y,
  TINTA,
  VERD,
  VERMELL,
  atribut,
  atzar,
  barreja,
  cami,
  cercle,
  corba,
  crea,
  degradat,
  entra,
  esclat,
  f1,
  grup,
  limita,
  linia,
  pilot,
  pivot,
  poligonal,
  suau,
  surt,
  traca,
  tram,
  type Escenari,
  type Punt,
} from './nucli'

const FUSTA = '#8a6242'
const FUSTA_FOSCA = '#5f4230'
const FUSTA_CLARA = '#dcb98c'
const PEDRA = '#48515e'
const TELA = '#a9524b'
const CASTANYA = '#7a4427'
const TARONJA = '#e2793a'
const FERRO = '#39424e'
const FOC = [VERMELL, TARONJA, '#f6d879']

/** Fulls del calendari, de dalt a baix de la pila: les festes d'un any. */
const FULLS: [dia: string, mes: string][] = [
  ['6', 'GEN'],
  ['23', 'ABR'],
  ['24', 'JUNY'],
  ['11', 'SET'],
  ['1', 'NOV'],
]

interface Foc {
  /** Redibuixa el foc a l'instant s, amb la força donada (0 = apagat, 1 = ben atiat). */
  crema(s: number, forca: number): void
}

/** Foc amb la base a l'origen de `pare`: tres llengües que es gronxen, i la seva resplendor. */
function foc(pare: Element, alt: number, fase: number): Foc {
  const halo = cercle(pare, 0, -alt * 0.45, alt * 1.9, { fill: 'url(#terra-halo-foc)' })
  const capes = FOC.map((color) => cami(pare, '', { fill: color }))
  const llengues = [
    { dx: -0.2, h: 0.68, w: 0.17, ritme: 7.1 },
    { dx: 0.19, h: 0.76, w: 0.17, ritme: 8.3 },
    { dx: 0, h: 1, w: 0.22, ritme: 6.2 },
  ]
  return {
    crema(s, forca) {
      atribut(halo, 'opacity', (forca * (0.85 + 0.15 * Math.sin(s * 9 + fase))).toFixed(2))
      capes.forEach((capa, i) => {
        // Cada capa és el mateix foc, més petit: vermell, taronja i el cor groc.
        const mida = alt * forca * (1 - i * 0.27)
        let d = ''
        for (const l of llengues) {
          const a = s * l.ritme + fase + l.dx * 9
          const h = mida * l.h * (0.9 + 0.1 * Math.sin(a * 1.7))
          const w = alt * l.w * (0.55 + 0.45 * forca) * (1 - i * 0.24)
          const x = alt * l.dx * (1 - i * 0.2)
          const punta = x + alt * 0.09 * Math.sin(a)
          d +=
            `M${f1(x - w)} 0C${f1(x - w * 1.3)} ${f1(-h * 0.42)} ${f1(punta - w * 0.2)} ${f1(-h * 0.55)} ${f1(punta)} ${f1(-h)}` +
            `C${f1(punta + w * 0.3)} ${f1(-h * 0.6)} ${f1(x + w * 1.4)} ${f1(-h * 0.4)} ${f1(x + w)} 0Z`
        }
        capa.setAttribute('d', forca > 0.02 ? d : '')
      })
    },
  }
}

/** Gorro de llana amb borla, per a la canalla. */
function gorro(p: Persona, color: string): void {
  const r = p.alt * 0.105
  const y = -p.alt + r
  cami(
    p.cos,
    `M${f1(-r * 1.1)} ${f1(y - r * 0.15)}A${f1(r * 1.1)} ${f1(r * 1.2)} 0 0 1 ${f1(r * 1.1)} ${f1(y - r * 0.15)}Z`,
    { fill: color }
  )
  cercle(p.cos, 0, f1(y - r * 1.5), f1(r * 0.42), { fill: TINTA })
}

/** Barretina amb la base centrada a l'origen, de mitja amplada r; la punta cau cap a `costat`. */
function barretina(pare: Element, r: number, costat: 1 | -1): SVGPathElement {
  const x = (v: number) => f1(v * r * costat)
  const y = (v: number) => f1(v * r)
  return cami(
    pare,
    `M${x(-1)} 0Q${x(-0.7)} ${y(-1.8)} ${x(0.8)} ${y(-1.3)}Q${x(2.1)} ${y(-0.8)} ${x(1.9)} ${y(0.6)}Q${x(1.3)} ${y(-0.2)} ${x(1)} 0Z`,
    { fill: VERMELL }
  )
}

export function escenaFestes(e: Escenari): void {
  const { tl, guio } = e
  const q = guio.quan
  const rnd = atzar(1224)

  const tEntra = guio.frase('festes').entra
  const tFestes = q('festes')
  const tCastanyera = q('castanyera')
  const tVisita = q('visita')
  const tTio = q('tió')
  const tPal = q('pal')
  const tRegal = q('regal')
  const tFogueres = q('fogueres')
  const tJoan = q('joan')
  const tAtiades = q('atiades')
  const tFlama = q('flama')
  const tCanigo = q('canigó')
  const tHivern = guio.frase('tió').entra
  const tEstiu = guio.frase('fogueres').entra
  const tFi = guio.frase('taula').entra

  const xCalendari = e.on(tFestes, -70)
  const xCastanyera = e.on(tCastanyera, 12)
  const xTio = e.on(tPal, 40)

  const halo = crea('radialGradient', { id: 'terra-halo-foc' }, e.defs)
  crea('stop', { offset: 0, 'stop-color': TARONJA, 'stop-opacity': 0.5 }, halo)
  crea('stop', { offset: 0.5, 'stop-color': TARONJA, 'stop-opacity': 0.14 }, halo)
  crea('stop', { offset: 1, 'stop-color': TARONJA, 'stop-opacity': 0 }, halo)

  // ══ Tardor ══════════════════════════════════════════════════════════════
  const tardor = grup(e.mon)
  surt(tl, tardor, tHivern - 0.1, 0.9)

  // ── El calendari: els fulls volen, i en queda el de Tots Sants ──────────
  const calendari = pivot(
    grup(grup(tardor, { transform: `translate(${f1(xCalendari)} ${TERRA_Y})` })),
    0,
    0
  )
  cami(calendari, 'M-23 0L-19 -56H19L23 0Z', { fill: FUSTA_FOSCA })
  cami(calendari, 'M-19 -56H19L19.7 -47H-19.7Z', { fill: TELA })
  // La pila es dibuixa de baix a dalt: l'últim full és el primer que vola.
  const fulls = [...FULLS].reverse().map(([dia, mes]) => {
    const full = pivot(grup(calendari), 0, -48)
    crea('rect', { x: -16, y: -48, width: 32, height: 43, rx: 1, fill: '#e9e4d8' }, full)
    crea('rect', { x: -16, y: -48, width: 32, height: 11, rx: 1, fill: '#cf4c40' }, full)
    const lletra = {
      'text-anchor': 'middle',
      'font-family': "'Outfit Variable', system-ui, sans-serif",
      'font-weight': 700,
    }
    crea('text', { ...lletra, y: -39.6, 'font-size': 8.5, fill: TINTA }, full).textContent = mes
    crea('text', { ...lletra, y: -13, 'font-size': 25, fill: '#b8392e' }, full).textContent = dia
    return full
  })
  fulls.reverse()
  linia(calendari, -10, -51.5, 10, -51.5, {
    stroke: TINTA,
    'stroke-opacity': 0.6,
    'stroke-width': 1.4,
    'stroke-linecap': 'round',
  })
  tl.fromTo(
    calendari,
    { scaleY: 0, autoAlpha: 0 },
    { scaleY: 1, autoAlpha: 1, duration: 0.6, ease: 'back.out(1.5)' },
    tEntra - 0.3
  )
  const tFulls = q('compta') - 0.1
  const cadaFull = (tFestes - tFulls) / (fulls.length - 2)
  fulls.slice(0, -1).forEach((full, i) => {
    // S'arrenca per baix i el vent se l'enduu.
    const t = tFulls + i * cadaFull
    tl.to(full, { rotation: -16, y: -3, duration: 0.18, ease: 'power1.in' }, t)
    tl.to(
      full,
      { rotation: 130 + 50 * i, x: 150 + 34 * i, y: -34 + 16 * i, duration: 1.5, ease: 'sine.out' },
      t + 0.18
    )
    tl.to(full, { autoAlpha: 0, duration: 0.6, ease: 'power1.in' }, t + 1)
  })

  // ── La Castanyera: la parada, el fogó i la canalla que hi fa cua ────────
  const lloc = grup(tardor, { transform: `translate(${f1(xCastanyera)} ${TERRA_Y})` })
  const parada = pivot(grup(lloc), 0, 0)
  linia(parada, -44, 0, -44, -50, { stroke: FUSTA, 'stroke-width': 2 })
  linia(parada, 12, 0, 12, -50, { stroke: FUSTA, 'stroke-width': 2 })
  crea('rect', { x: -42, y: -48, width: 52, height: 48, fill: '#2a323d' }, parada)
  // Vela de ratlles, amb la vora d'ones.
  for (let i = 0; i < 8; i++) {
    const [x0, x1] = [-48 + i * 8, -40 + i * 8]
    const [d0, d1] = [-44 + i * 7, -37 + i * 7]
    cami(parada, `M${d0} -59H${d1}L${x1} -47A4 3.6 0 0 1 ${x0} -47Z`, {
      fill: i % 2 ? '#d8d3c7' : TELA,
    })
  }
  // Taulell: moniatos i una safata de panellets.
  crea('rect', { x: -45, y: -17, width: 26, height: 17, fill: FUSTA }, parada)
  crea('rect', { x: -47, y: -19, width: 30, height: 2.6, fill: FUSTA_CLARA }, parada)
  for (const [x, y] of [
    [-42, -20.6],
    [-37.4, -20.4],
    [-39.8, -23],
  ])
    crea('ellipse', { cx: x!, cy: y!, rx: 3, ry: 1.7, fill: '#b0613f' }, parada)
  for (let i = 0; i < 4; i++) cercle(parada, -30.4 + i * 3.2, -20.4, 1.6, { fill: OR })
  tl.fromTo(
    parada,
    { scaleY: 0.2, autoAlpha: 0 },
    { scaleY: 1, autoAlpha: 1, duration: 0.55, ease: 'back.out(1.5)' },
    tCastanyera - 0.75
  )

  const davantParada = grup(lloc)
  entra(tl, davantParada, tCastanyera - 0.4, 0.45)
  const iaia = persona(davantParada, -10, 0, {
    alt: 39,
    roba: 'tunica',
    toRoba: '#59476b',
    camisa: '#59476b',
  })
  // Davantal, mocador d'espatlles i mocador de cap lligat sota la barba.
  cami(iaia.cos, 'M-3.6 -17H3.6L5 -3H-5Z', { fill: '#d8d3c7' })
  cami(iaia.cos, 'M-6.4 -30.4Q0 -33.4 6.4 -30.4L7 -23.6L0 -17.4L-7 -23.6Z', { fill: TELA })
  cami(iaia.cos, 'M-5.2 -32.6Q-6.2 -41.4 0 -41.6Q6.2 -41.4 5.2 -32.6L0 -29.4Z', { fill: OR })
  cercle(iaia.cos, 0.7, -35, 3.3, { fill: '#cdb9a2' })
  cami(iaia.cos, 'M-2.2 -37Q0.8 -39.4 3.6 -36.8Q0.8 -37.6 -2.2 -37Z', { fill: TINTA })
  cami(iaia.cos, 'M-0.4 -30.6L-3.2 -27L0 -28.4L3.2 -27Z', { fill: OR })

  // El fogó: el bidó foradat, la brasa i la paella.
  const fogo = grup(davantParada, { transform: 'translate(16 0)' })
  const brasa = cercle(fogo, 0, -14, 34, { fill: 'url(#terra-halo-foc)' })
  cami(fogo, 'M-9 0L-10 -19H10L9 0Z', { fill: FERRO, stroke: COS_FOSC, 'stroke-width': 0.8 })
  const forats: SVGElement[] = [-5.4, 0, 5.4].map((x) =>
    cercle(fogo, x, -12.6, 1.4, { fill: TARONJA })
  )
  forats.push(cami(fogo, 'M-4.4 -1V-6A4.4 3 0 0 1 4.4 -6V-1Z', { fill: TARONJA }))
  cami(fogo, 'M-13.4 -22.6H13.4L11 -19H-11Z', { fill: '#5b6470' })
  for (let i = 0; i < 7; i++)
    crea('ellipse', { cx: -9 + i * 3, cy: -23.4 - (i % 2), rx: 2, ry: 1.6, fill: CASTANYA }, fogo)
  // Castanyes que salten a la paella, i el fum.
  const salten = Array.from({ length: 4 }, (_, i) => {
    const g = grup(fogo)
    cami(g, 'M-2.2 1Q-2.4 -1.4 0 -2.4Q2.4 -1.4 2.2 1Q0 2.4 -2.2 1Z', { fill: '#9a5a34' })
    linia(g, -1, -0.4, 1, 0.3, { stroke: FUSTA_CLARA, 'stroke-width': 0.8 })
    return { g, x: -7 + i * 4.6, fase: rnd(), alt: 9 + rnd() * 7, periode: 0.7 + rnd() * 0.5 }
  })
  const fum = Array.from({ length: 3 }, (_, i) => ({
    el: cami(fogo, '', {
      fill: 'none',
      stroke: TINTA,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
    }),
    x: -5 + i * 5,
    fase: i / 3,
  }))

  // Un marrec amb bufanda, que se'n va amb la seva paperina.
  const marrec = persona(davantParada, 47, 0, { alt: 26, camisa: '#5d8ebd', to: COS })
  gorro(marrec, VERD)
  cami(marrec.cos, 'M-3 -20.8H3L2.6 -18.6H-1L-2.4 -13.4L-4.2 -14L-3 -18.6Z', { fill: VERMELL })
  const paperina = pivot(grup(grup(marrec.cos, { transform: 'translate(-8.6 -17)' })), 0, 4)
  for (const x of [-1.8, 1.8, 0]) cercle(paperina, x, x ? -3.4 : -4.8, 1.7, { fill: CASTANYA })
  cami(paperina, 'M-4 -3H4L0.4 7Z', { fill: TINTA })
  cami(paperina, 'M-2.4 -1H2.2M-1.7 1H1.5', { stroke: COS_FOSC, 'stroke-width': 0.5 })
  tl.fromTo(
    paperina,
    { scale: 0, autoAlpha: 0 },
    { scale: 1, autoAlpha: 1, duration: 0.4, ease: 'back.out(2.4)' },
    tVisita
  )
  const tTorra = tCastanyera - 0.5
  pilot(tl, tTorra, tHivern + 1.4 - tTorra, (_p, s) => {
    // Remena la paella; el marrec allarga els braços quan li donen la paperina.
    const rem = Math.sin(s * 5.2)
    iaia.posa({ bracE: 28, avantE: 42 + 5 * rem, bracD: 40, avantD: 44 + 9 * rem, inclina: 2 })
    const pren = suau(tram(tTorra + s, tVisita - 0.5, tVisita))
    marrec.posa({
      bracE: barreja(-8, -42, pren),
      avantE: barreja(0, -46, pren),
      bracD: barreja(8, -20, pren),
      avantD: barreja(0, -62, pren),
      salt: pren * 1.6 * Math.abs(Math.sin(s * 5)),
    })
    const viu = 0.75 + 0.25 * Math.sin(s * 8) * Math.sin(s * 3.1)
    atribut(brasa, 'opacity', viu.toFixed(2))
    for (const forat of forats) atribut(forat, 'fill-opacity', (0.55 + 0.45 * viu).toFixed(2))
    for (const c of salten) {
      const p = (s / c.periode + c.fase) % 1
      const y = -24 - c.alt * 4 * p * (1 - p)
      atribut(c.g, 'transform', `translate(${f1(c.x)} ${f1(y)}) rotate(${Math.round(p * 360)})`)
    }
    for (const f of fum) {
      const p = (s * 0.42 + f.fase) % 1
      const y = -27 - 26 * p
      const o = 2.6 * Math.sin(s * 2.4 + f.fase * 6)
      f.el.setAttribute(
        'd',
        `M${f1(f.x)} ${f1(y)}q${f1(3 + o)} -4 0 -8q${f1(-3 - o)} -4 ${f1(o)} -8`
      )
      atribut(f.el, 'stroke-opacity', (0.32 * Math.sin(Math.PI * p)).toFixed(2))
    }
  })

  // ── Fulles que cauen, del calendari a la parada ─────────────────────────
  const fullaraca = grup(tardor)
  const COLORS_FULLA = [TARONJA, OR, '#b5483e', '#c08a4a']
  const fulles = Array.from({ length: 26 }, (_, i) => ({
    el: cami(fullaraca, 'M0 -3.4Q3.4 -1.4 0 3.4Q-3.4 -1.4 0 -3.4M0 3.2V4.8', {
      fill: COLORS_FULLA[i % COLORS_FULLA.length],
      stroke: COLORS_FULLA[i % COLORS_FULLA.length],
      'stroke-width': 0.5,
    }),
    x: barreja(xCalendari - 170, xCastanyera + 230, (i + rnd()) / 26),
    fase: rnd(),
    velocitat: 0.2 + rnd() * 0.12,
    gir: 60 + rnd() * 120,
  }))
  const tFulles = tEntra - 0.4
  entra(tl, fullaraca, tFulles, 0.8, 0.9)
  pilot(tl, tFulles, tHivern + 1.4 - tFulles, (_p, s) => {
    for (const f of fulles) {
      const p = (s * f.velocitat + f.fase) % 1
      const x = f.x + 11 * Math.sin(p * 9 + f.fase * 6) + 34 * p
      atribut(
        f.el,
        'transform',
        `translate(${f1(x)} ${f1(-6 + 92 * p)}) rotate(${Math.round(f.gir * Math.sin(p * 7))})`
      )
    }
  })

  // ══ Hivern ══════════════════════════════════════════════════════════════
  const hivern = grup(e.mon)
  entra(tl, hivern, tHivern - 0.2, 0.6)
  surt(tl, hivern, tEstiu + 0.2, 0.7)

  // ── La masia, nevada i amb llum a les finestres ─────────────────────────
  const masia = grup(hivern, { transform: `translate(${f1(xTio + 26)} ${TERRA_Y})` })
  const pedra = { fill: PEDRA, stroke: TINTA, 'stroke-opacity': 0.25, 'stroke-width': 0.7 }
  crea('rect', { x: 24, y: -64, width: 8, height: 16, ...pedra }, masia)
  cami(masia, 'M-50 0V-38L0 -58L50 -38V0Z', pedra)
  cami(masia, 'M-56 -35.4L0 -58.6L56 -35.4L55 -39.6L1 -63Q0 -63.6 -1 -63L-55 -39.6Z', {
    fill: '#dfe3e6',
    stroke: '#dfe3e6',
    'stroke-width': 1.4,
    'stroke-linejoin': 'round',
  })
  cami(masia, 'M23 -64.6Q28 -69 33 -64.6Z', { fill: '#dfe3e6' })
  // Portal adovellat, finestres i un rellotge de sol.
  cami(masia, 'M-8 0V-13A8 8 0 0 1 8 -13V0Z', { fill: '#6a7380' })
  cami(masia, 'M-5.6 0V-13A5.6 5.6 0 0 1 5.6 -13V0Z', { fill: NIT })
  for (const [x, y] of [
    [-34, -31],
    [-3, -44],
    [28, -31],
    [30, -15],
  ])
    crea('rect', { x: x!, y: y!, width: 6, height: 8, fill: OR, 'fill-opacity': 0.8 }, masia)
  // Neu a terra i un avet nevat, a l'altra banda de la casa.
  cami(
    hivern,
    corba([
      [xTio - 150, TERRA_Y + 1],
      [xTio - 96, TERRA_Y - 2],
      [xTio - 20, TERRA_Y - 1],
      [xTio + 60, TERRA_Y - 2.4],
      [xTio + 130, TERRA_Y - 1.6],
      [xTio + 190, TERRA_Y + 1],
    ]) + 'Z',
    { fill: '#c9d0d6' }
  )
  const avet = grup(hivern, { transform: `translate(${f1(xTio + 128)} ${TERRA_Y})` })
  cami(avet, 'M-1.6 0V-7H1.6V0Z', { fill: FUSTA_FOSCA })
  cami(avet, 'M0 -44L8 -29H4.6L12 -17H7L15 -5H-15L-7 -17H-12L-4.6 -29H-8Z', { fill: '#4a6b53' })
  cami(avet, 'M0 -45L5.6 -34Q0 -37 -5.6 -34ZM-7 -20Q-2 -25 3 -21Q8 -23 10 -20L4.6 -29H-4.6Z', {
    fill: '#dfe3e6',
  })

  // ── El caganer: ajupit entre la masia i l'avet, com si ningú no el veiés ─
  const caganer = grup(hivern, {
    transform: `translate(${f1(xTio + 98)} ${TERRA_Y - 1}) scale(1.15)`,
  })
  cami(caganer, 'M5.2 0Q5 -1.7 6.6 -1.9Q6.2 -3.5 7.9 -3.9Q9.2 -3 8.7 -1.9Q10.4 -1.6 10 0Z', {
    fill: FUSTA,
  })
  cami(caganer, 'M-4.4 0H-0.8L-0.6 -4.2L4.6 -3.4Q6.4 -6.4 3 -8L-3.8 -6Z', { fill: '#262d38' })
  cami(caganer, 'M-2.4 -6.6L4 -7L3.4 -13.6Q0.6 -15 -1.4 -13.2Z', { fill: TINTA })
  linia(caganer, -2, -7.2, 4, -7.4, { stroke: VERMELL, 'stroke-width': 1.5 })
  cami(caganer, 'M0.6 -12L-2.8 -9L-4 -6.6', {
    fill: 'none',
    stroke: TINTA,
    'stroke-width': 1.8,
    'stroke-linecap': 'round',
  })
  cercle(caganer, 0, -16.2, 2.5, { fill: '#d6c7b3' })
  barretina(grup(caganer, { transform: 'translate(0.1 -17)' }), 2.5, 1)

  // ── El Tió i la canalla ─────────────────────────────────────────────────
  const racoTio = grup(hivern, { transform: `translate(${f1(xTio)} ${TERRA_Y})` })
  const gran = persona(racoTio, -1, -2, { alt: 34, camisa: '#5d8ebd' })
  gorro(gran, VERMELL)
  const soca = pivot(grup(racoTio), 0, 0)
  // Les potes del davant; la soca, ajaguda enrere.
  cami(soca, 'M-24 -14L-28 0M-17 -13L-14 0', {
    stroke: FUSTA_FOSCA,
    'stroke-width': 2.6,
    'stroke-linecap': 'round',
  })
  const tronc = grup(soca, { transform: 'translate(0 -15.5) rotate(9.5)' })
  cami(tronc, 'M-27 -10H27A6.4 10 0 0 1 27 10H-27Z', { fill: FUSTA })
  cami(tronc, 'M-18 -6H-8M-20 5.6H-9M-15 0.4H-7', {
    stroke: FUSTA_FOSCA,
    'stroke-width': 1.1,
    'stroke-linecap': 'round',
  })
  // La manta, de quadres i amb serrell.
  cami(tronc, 'M-5 -11.4Q12 -14 30 -11.2Q36 -1 33.4 11Q14 14.4 -7.4 11.4Q-4.4 0 -5 -11.4Z', {
    fill: TELA,
  })
  cami(tronc, 'M3 -12.2Q4 0 1.6 12.4M13 -12.6Q14 0 12.2 12.8M23 -12.2Q25 0 23.4 12.2', {
    fill: 'none',
    stroke: '#d9a29a',
    'stroke-width': 1.1,
  })
  cami(tronc, 'M-4.6 -5Q14 -7.6 33.6 -4.8M-5.4 4.6Q14 7.4 34.4 4.4', {
    fill: 'none',
    stroke: '#7c332e',
    'stroke-width': 1.2,
  })
  // La cara: ulls, galtes, nas de branquilló i el somriure de cada any.
  const cara = grup(tronc, { transform: 'translate(-27 0) rotate(-9.5)' })
  crea('ellipse', { rx: 8.6, ry: 10.4, fill: FUSTA_CLARA, stroke: FUSTA_FOSCA }, cara)
  for (const x of [-3.2, 2.8]) {
    crea('ellipse', { cx: x, cy: -2.6, rx: 1.9, ry: 2.3, fill: '#ffffff' }, cara)
    cercle(cara, x - 0.3, -2.2, 1.1, { fill: NIT })
  }
  for (const x of [-5.2, 5]) cercle(cara, x, 2, 1.5, { fill: '#e08a72' })
  linia(cara, -0.4, 0.4, -1.6, 1.8, {
    stroke: FUSTA,
    'stroke-width': 1.8,
    'stroke-linecap': 'round',
  })
  cami(cara, 'M-4 3.6Q-0.2 8.4 3.8 3.6Q-0.2 5.4 -4 3.6Z', { fill: '#8e2f28' })
  barretina(grup(cara, { transform: 'translate(0.4 -7.6) rotate(5)' }), 7.2, 1)

  const petita = persona(racoTio, 50, 0, { alt: 28, camisa: OR })
  gorro(petita, VERD)
  const menut = persona(racoTio, -54, 0, { alt: 21, camisa: '#b5748f' })
  gorro(menut, BLAU)
  const basto = { stroke: '#c9a36b', 'stroke-width': 1.9, 'stroke-linecap': 'round' }
  linia(gran.maD, 0, -1.5, 0, 14, basto)
  linia(petita.maE, 0, -1.5, 0, 14, basto)

  // Els cops: amb «pal…» i un parell més mentre el vers s'aguanta.
  const espera = (tRegal - tPal) / 4
  const cops = [
    { t: tPal, qui: petita, x: 24, y: -23 },
    { t: tPal + espera, qui: gran, x: 22, y: -23 },
    { t: tPal + espera * 2, qui: petita, x: 24, y: -23 },
  ]
  /** 0 = bastó enlaire, 1 = bastó avall, per a qui toqui picar a l'instant t. */
  const colpeja = (qui: Persona, t: number) => {
    let avall = 0
    for (const cop of cops) {
      if (cop.qui !== qui) continue
      const baixa = limita((t - cop.t + 0.13) / 0.13) ** 2
      avall = Math.max(avall, baixa * (1 - suau(tram(t, cop.t + 0.08, cop.t + 0.4))))
    }
    return avall
  }
  cops.forEach(({ t, x, y }) => {
    e.sacseja(t, 1.1)
    const espurna = pivot(
      estel(grup(racoTio, { transform: `translate(${x} ${y})` }), 9, '#f6d879'),
      0,
      0
    )
    esclat(
      tl,
      espurna,
      t - 0.02,
      { scale: 0.3, rotation: 0, autoAlpha: 1 },
      { scale: 1.5, rotation: 50, autoAlpha: 0, duration: 0.42, ease: 'power2.out' }
    )
  })
  const tCanalla = tHivern - 0.45
  pilot(tl, tCanalla, tEstiu + 0.9 - tCanalla, (_p, s) => {
    const t = tCanalla + s
    const alca = suau(tram(t, tTio, tPal - 0.3))
    const festa = suau(tram(t, tRegal - 0.05, tRegal + 0.25))
    const bot = (fase: number) => festa * 5 * Math.abs(Math.sin(s * 7 + fase))
    const copGran = colpeja(gran, t)
    const copPetita = colpeja(petita, t)
    gran.posa({
      bracD: barreja(barreja(30, 158, alca), 78, copGran),
      avantD: barreja(barreja(0, 18, alca), 0, copGran),
      bracE: barreja(-14, -150, festa),
      inclina: 5 * copGran,
      salt: bot(0),
    })
    petita.posa({
      bracE: barreja(barreja(-30, -156, alca), -92, copPetita),
      avantE: barreja(barreja(0, -20, alca), 0, copPetita),
      bracD: barreja(14, 150, festa),
      inclina: -6 * copPetita,
      salt: bot(1.1),
    })
    // El menut pica de mans i, quan surten els regals, salta.
    const mans = 10 * Math.sin(s * 9)
    menut.posa({
      bracE: barreja(40, -150, festa),
      avantE: barreja(40 + mans, 0, festa),
      bracD: barreja(58, 150, festa),
      avantD: barreja(20 - mans, 0, festa),
      salt: bot(2.2),
    })
    // A cada cop la soca s'aixafa una mica; abans dels regals, fa força.
    let aixafa = 0
    for (const cop of cops) {
      const dt = t - cop.t
      if (dt > 0) aixafa += 0.14 * Math.exp(-dt * 8) * Math.cos(dt * 26)
    }
    const forca = suau(tram(t, tRegal - 0.5, tRegal - 0.08)) * (1 - tram(t, tRegal, tRegal + 0.12))
    aixafa += forca * (0.1 + 0.03 * Math.sin(t * 60))
    atribut(soca, 'transform', `scale(${(1 + aixafa * 0.5).toFixed(3)} ${(1 - aixafa).toFixed(3)})`)
  })

  // ── «El nostre regal»: surten de sota la manta ──────────────────────────
  const esclatRegal = pivot(cercle(racoTio, 34, -12, 24, { fill: 'url(#terra-halo-foc)' }), 34, -12)
  esclat(
    tl,
    esclatRegal,
    tRegal - 0.1,
    { scale: 0.3, autoAlpha: 1 },
    { scale: 2.4, autoAlpha: 0, duration: 1, ease: 'power2.out' }
  )
  const regals = [
    { x: 36, alt: 30, mida: 9, paper: VERMELL, llac: TINTA },
    { x: 64, alt: 40, mida: 8, paper: BLAU, llac: OR },
    { x: 14, alt: 36, mida: 8, paper: VERD, llac: VERMELL },
    { x: 76, alt: 28, mida: 7, paper: OR, llac: VERMELL },
    { x: -6, alt: 44, mida: 7, paper: TINTA, llac: VERMELL },
    { x: 25, alt: 24, mida: 6, paper: '#b5748f', llac: TINTA },
  ].map((r, i) => {
    const g = grup(racoTio, { visibility: 'hidden' })
    const m = r.mida
    crea(
      'rect',
      { x: -m / 2, y: f1(-m * 0.85), width: m, height: f1(m * 0.85), rx: 0.6, fill: r.paper },
      g
    )
    cami(
      g,
      `M0 0V${f1(-m * 0.85)}M${f1(-m / 2)} ${f1(-m * 0.42)}H${f1(m / 2)}M0 ${f1(-m * 0.85)}q-3.4 -3.4 -3 -0.4zq3.4 -3.4 3 -0.4z`,
      { fill: 'none', stroke: r.llac, 'stroke-width': 1.1, 'stroke-linejoin': 'round' }
    )
    return { ...r, g, t: tRegal - 0.08 + i * 0.09, vol: 0.62 + rnd() * 0.16 }
  })
  const tRegals = tRegal - 0.1
  pilot(tl, tRegals, tEstiu + 0.9 - tRegals, (_p, s) => {
    for (const r of regals) {
      const p = limita((tRegals + s - r.t) / r.vol)
      atribut(r.g, 'visibility', p > 0 ? 'visible' : 'hidden')
      if (p <= 0) continue
      const y = -9 * (1 - p) - r.alt * 4 * p * (1 - p) + 2
      atribut(
        r.g,
        'transform',
        `translate(${f1(barreja(33, r.x, p))} ${f1(y)}) rotate(${Math.round(360 * (p - 1))}) scale(${(0.5 + 0.5 * p).toFixed(2)})`
      )
    }
  })

  // ── Neva ────────────────────────────────────────────────────────────────
  const neu = grup(hivern)
  const volves = Array.from({ length: 44 }, (_, i) => ({
    el: cercle(neu, 0, 0, f1(0.7 + rnd() * 0.8), { fill: TINTA, 'fill-opacity': 0.8 }),
    x: barreja(xTio - 200, xTio + 260, (i + rnd()) / 44),
    fase: rnd(),
    velocitat: 0.16 + rnd() * 0.1,
  }))
  pilot(tl, tCanalla, tEstiu + 0.9 - tCanalla, (_p, s) => {
    for (const v of volves) {
      const p = (s * v.velocitat + v.fase) % 1
      atribut(
        v.el,
        'transform',
        `translate(${f1(v.x + 7 * Math.sin(p * 11 + v.fase * 6))} ${f1(-8 + 96 * p)})`
      )
    }
  })

  // ══ Estiu ═══════════════════════════════════════════════════════════════
  const estiu = grup(e.mon)
  entra(tl, estiu, tEstiu - 0.4, 0.6)
  surt(tl, estiu, tFi - 0.1, 0.8)

  // ── El Canigó: el massís, la creu del cim i la Flama ────────────────────
  const canigo = grup(estiu, {
    transform: `translate(${f1(e.on(tFlama, -150))} ${TERRA_Y})`,
  })
  const carena: Punt[] = [
    [-290, 0],
    [-236, -9],
    [-206, -19],
    [-176, -22],
    [-142, -35],
    [-112, -38],
    [-84, -51],
    [-62, -52],
    [-38, -61],
    [-22, -63],
    [0, -74],
    [13, -63],
    [27, -61],
    [48, -48],
    [72, -46],
    [98, -33],
    [134, -28],
    [168, -15],
    [212, -10],
    [262, 0],
  ]
  degradat(e.defs, 'terra-canigo', '#8b97a8', 0.62, 0.1, -74, 0)
  cami(canigo, poligonal(carena, true), {
    fill: 'url(#terra-canigo)',
    stroke: TINTA,
    'stroke-opacity': 0.25,
    'stroke-width': 0.8,
    'stroke-linejoin': 'round',
  })
  // Crestes que baixen del cim i congestes que encara no s'han fos.
  cami(canigo, 'M0 -74L-7 -58L-3 -46L-15 -28M27 -61L22 -46L34 -30M-62 -52L-58 -38L-72 -22', {
    fill: 'none',
    stroke: TINTA,
    'stroke-opacity': 0.16,
    'stroke-width': 0.8,
  })
  cami(canigo, 'M-2 -68L-9 -57L-6 -55L-2 -61ZM-36 -58L-44 -50L-39 -49ZM18 -58L15 -49L20 -52Z', {
    fill: TINTA,
    'fill-opacity': 0.5,
  })
  const contorn = cami(canigo, poligonal(carena.slice(3, -3)), {
    fill: 'none',
    stroke: OR,
    'stroke-width': 1.3,
    'stroke-linejoin': 'round',
    'stroke-opacity': 0.75,
  })
  traca(tl, contorn, tCanigo - 0.35, 0.9)
  cami(canigo, 'M-5 -73V-81M-7.6 -78.6H-2.4', { stroke: COS, 'stroke-width': 1 })
  const llarCim = grup(canigo, { transform: 'translate(1 -73.4)' })
  const flamaCim = foc(llarCim, 13, 0)

  // La Flama baixa del cim, de torxa en torxa, pels dos vessants.
  const camins: Punt[][] = [
    [
      [1, -74],
      [16, -57],
      [6, -46],
      [40, -36],
      [30, -24],
      [86, -14],
      [150, 0],
    ],
    [
      [1, -74],
      [-14, -56],
      [-4, -44],
      [-42, -34],
      [-34, -20],
      [-80, -11],
      [-120, 0],
    ],
  ]
  const tBaixa = tEstiu + 0.35
  const baixada = tAtiades - tBaixa
  const torxes: { el: SVGCircleElement; punts: Punt[]; retard: number }[] = []
  for (const punts of camins) {
    const rastre = cami(canigo, poligonal(punts), {
      fill: 'none',
      stroke: OR,
      'stroke-opacity': 0.35,
      'stroke-width': 0.9,
      'stroke-linejoin': 'round',
    })
    traca(tl, rastre, tBaixa, baixada, 'none')
    surt(tl, rastre, tFlama, 1.2)
    for (let i = 0; i < 4; i++)
      torxes.push({ el: cercle(canigo, 0, 0, 1.9, { fill: '#f6d879' }), punts, retard: i * 0.3 })
  }

  // ── Les fogueres: enceses al pla i, amb «atiades», flama amunt ──────────
  const pla = grup(estiu)
  const xFocGran = e.on(tAtiades, 62)
  const fogueres = [
    { dx: -372, alt: 15 },
    { dx: -262, alt: 21 },
    { dx: -46, alt: 17 },
    { dx: 62, alt: 40 },
    { dx: 182, alt: 16 },
    { dx: 268, alt: 21 },
    { dx: 372, alt: 17 },
  ].map(({ dx, alt }, i) => {
    // La del salt (la tercera) no s'acosta més a la gran encara que la pantalla
    // sigui estreta: el saltador ha de poder aterrar abans d'arribar a la colla.
    const x = i === 2 ? Math.min(e.on(tAtiades, dx), xFocGran - 94) : e.on(tAtiades, dx)
    const g = grup(pla, { transform: `translate(${f1(x)} ${TERRA_Y})` })
    const f = foc(g, alt, i * 1.7)
    // La pira: troncs encreuats.
    const w = alt * 0.42
    cami(
      g,
      `M${f1(-w)} 0L${f1(w * 0.7)} ${f1(-w * 0.62)}M${f1(w)} 0L${f1(-w * 0.7)} ${f1(-w * 0.62)}M${f1(-w * 0.9)} -0.8H${f1(w * 0.9)}`,
      { stroke: FUSTA_FOSCA, 'stroke-width': f1(1.4 + alt * 0.045), 'stroke-linecap': 'round' }
    )
    return {
      ...f,
      x,
      alt,
      tEncesa: tFogueres - 0.25 + Math.abs(dx + 40) * 0.0011,
      tAtia: tAtiades - 0.1 + Math.abs(dx + 60) * 0.0016,
    }
  })
  const focGran = fogueres[3]!

  // Espurnes: en pugen de la foguera gran i de les dues del costat.
  const espurnes = Array.from({ length: 34 }, (_, i) => {
    const f = i % 3 ? focGran : fogueres[i % 2 ? 2 : 5]!
    return {
      el: cercle(pla, 0, 0, f1(0.6 + rnd() * 0.7), { fill: i % 2 ? OR : TARONJA }),
      f,
      dx: (rnd() - 0.5) * f.alt * 0.5,
      fase: rnd(),
      velocitat: 0.45 + rnd() * 0.35,
      alt: f.alt * (0.9 + rnd() * 0.7),
    }
  })

  // La colla: ballen al voltant del foc gran, i n'hi ha un que salta la petita.
  const colla = [-37, -26, 27, 38].map((dx, i) =>
    persona(pla, focGran.x + dx, TERRA_Y, {
      alt: 25 + (i % 2) * 3,
      to: i % 2 ? COS : COS_FOSC,
      camisa: ['#5d8ebd', '#d8d3c7', '#b5483e', '#6f9c74'][i],
      roba: i % 2 ? 'faldilla' : 'pantalons',
      toRoba: '#b5748f',
    })
  )
  const saltador = persona(pla, 0, TERRA_Y, { alt: 25, camisa: TINTA, faixa: VERMELL })
  const xSalt = fogueres[2]!.x

  const tFoc = tEstiu - 0.4
  pilot(tl, tFoc, tFi + 0.7 - tFoc, (_p, s) => {
    const t = tFoc + s
    // El cim: petita des del principi, i crescuda quan se l'anomena.
    flamaCim.crema(s, 0.62 + 0.55 * suau(tram(t, tFlama - 0.2, tFlama + 0.25)))
    for (const f of fogueres) {
      const encesa = suau(tram(t, f.tEncesa, f.tEncesa + 0.4))
      // Atiar: un cop de flama que passa de llarg i s'assenta.
      const dt = t - f.tAtia
      const atia = dt > 0 ? 1 - Math.exp(-dt * 7) * Math.cos(dt * 9) : 0
      f.crema(s, 0.36 * encesa + 0.64 * atia)
    }
    for (const torxa of torxes) {
      const p = tram(t, tBaixa + torxa.retard, tBaixa + torxa.retard + baixada)
      atribut(torxa.el, 'visibility', p > 0 && p < 1 ? 'visible' : 'hidden')
      if (p <= 0 || p >= 1) continue
      const u = p * (torxa.punts.length - 1)
      const i = Math.min(Math.floor(u), torxa.punts.length - 2)
      const [a, b] = [torxa.punts[i]!, torxa.punts[i + 1]!]
      atribut(torxa.el, 'cx', f1(barreja(a[0], b[0], u - i)).toString())
      atribut(torxa.el, 'cy', f1(barreja(a[1], b[1], u - i)).toString())
    }
    for (const sp of espurnes) {
      const p = (s * sp.velocitat + sp.fase) % 1
      const viva = t > sp.f.tAtia ? Math.sin(Math.PI * p) : 0
      atribut(sp.el, 'fill-opacity', (0.9 * viva).toFixed(2))
      if (viva <= 0) continue
      const x = sp.f.x + sp.dx + 5 * Math.sin(p * 8 + sp.fase * 6)
      atribut(sp.el, 'transform', `translate(${f1(x)} ${f1(TERRA_Y - 6 - sp.alt * 1.25 * p)})`)
    }
    // Ballen amb els braços enlaire.
    const anim = 0.35 + 0.65 * suau(tram(t, tAtiades - 0.1, tAtiades + 0.4))
    colla.forEach((p, i) => {
      const a = s * 6 + i * 1.4
      const obert = 96 + 52 * anim
      p.posa({
        bracE: -obert + 12 * Math.sin(a),
        bracD: obert + 12 * Math.sin(a),
        camaE: -8 - 9 * Math.sin(a),
        camaD: 8 - 9 * Math.sin(a),
        inclina: 5 * anim * Math.sin(a),
        salt: 4.5 * anim * Math.abs(Math.sin(a)),
      })
    })
    // Agafa embranzida, i amb «Flama» salta la foguera.
    const cursa = tram(t, tJoan - 0.1, tFlama + 0.7)
    const vol = tram(t, tFlama - 0.35, tFlama + 0.35)
    const enlaire = vol > 0 && vol < 1
    const corre = cursa > 0 && cursa < 1 && !enlaire
    const x = xSalt + barreja(-78, 32, cursa)
    atribut(saltador.g, 'transform', `translate(${f1(x)} ${TERRA_Y})`)
    const pas = corre ? 30 * Math.sin(s * 13) : 0
    saltador.posa({
      camaE: enlaire ? -52 : -pas - 5,
      camaD: enlaire ? 58 : pas + 5,
      bracE: enlaire ? -128 : pas * 0.8 - 8,
      bracD: enlaire ? 122 : -pas * 0.8 + 8,
      inclina: corre || enlaire ? 7 : 0,
      salt: 20 * 4 * vol * (1 - vol),
    })
  })
}
