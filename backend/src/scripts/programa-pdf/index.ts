// Programa d'actes en PDF → actes d'un en un. No hi ha cap IA: es guia pel text (els dies i les
// hores en català) i per la mida, el gruix i la posició de la lletra.
//
// Davant del dubte no en surt res: un acte que no quadra es deixa (`dubtes`) i, si no ha entès
// el programa, no se n'aprofita cap (`motius`). Aquests s'han de transcriure a cartells.ts.

import { senseMajuscules } from '../agenda-comu'
import type { Hores } from '../hores'
import { estil, liniesDePagina, perColumnes } from './linies'
import type { Linia, PaginaPdf, Run } from './linies'
import { baixaPdf } from './pdf'
import {
  capDia,
  capHora,
  comencaAmbOn,
  datesDe,
  enMajuscules,
  esHorariComercial,
  esLloc,
  esPractic,
  net,
  netejaLloc,
  netejaTitol,
  nomDeMes,
  pla,
  senseVores,
  sumaDies,
  titolValid,
} from './text'
import type { Horari } from './text'

export interface ActePrograma extends Hores {
  titol: string
  lloc: string | null
  dataInici: string
  dataFi: string
  pagina: number
}

export interface Lectura {
  actes: ActePrograma[]
  // Per què no s'ha entès el programa. Buit, si s'ha entès.
  motius: string[]
  // Hores i dies que s'han deixat de banda.
  dubtes: string[]
}

interface Recompte {
  dies: number
  ambSetmana: number // dies que porten el de la setmana…
  malDia: number // …i no quadra amb la data
  hores: number
  enRang: number // hores que pengen d'un període, no d'un dia
  fallades: number // hores sense un acte segur
  sencers: number // actes, sense comptar cada data
  llocs: number // actes amb un títol que sembla un lloc
}

// --------------------------------------------------------------------------
// El text: les línies en ordre i què hi destaca.

const DESTACAT = 1.18
const TITOL_GRAN = 1.4

interface Text {
  linies: Linia[]
  mida: number // la del cos del text
  pes: (r: Run) => number
  destaca: (r: Run | undefined) => boolean
  hora: (l: Linia) => Horari | null
}

const GRUIXUDA = /bold|black|heavy|semibold|fett|demi|extrab|ultra/i
function gruix(lletra: string): number {
  if (/black|heavy|ultra|extra ?-?bold/i.test(lletra)) return 8
  if (/semi|demi/i.test(lletra)) return 6
  if (/bold|fett/i.test(lletra)) return 7
  return /light|thin/i.test(lletra) ? 3 : 4
}

class Usos extends Map<string, number> {
  suma(clau: string, n = 1): void {
    this.set(clau, (this.get(clau) ?? 0) + n)
  }
  get mesUsat(): string | undefined {
    return [...this].sort((a, b) => b[1] - a[1])[0]?.[0]
  }
  get total(): number {
    return [...this.values()].reduce((a, b) => a + b, 0)
  }
}

const midaDe = (nomEstil = '') => Number(nomEstil.split(' ').at(-1))
const primer = (l: Linia) => l.runs[0]!
const darrer = (l: Linia) => l.runs.at(-1)!
type On = Pick<Linia, 'pagina' | 'columna'>
const mateixLloc = (a: On, b: On) => a.pagina === b.pagina && a.columna === b.columna

function prepara(pagines: PaginaPdf[]): Text {
  const crues = pagines.map((p, n) => liniesDePagina(p, n + 1))
  const usos = new Usos()
  const estilsHora = new Usos()
  for (const l of crues.flat()) {
    if (capHora(l.text)) estilsHora.suma(estil(primer(l)))
    else if (!capDia(l.text)) for (const r of l.runs) usos.suma(estil(r), r.text.length)
  }
  const cos = usos.mesUsat ?? ''
  const mida = midaDe(cos) || 10
  const pes = (r: Run) =>
    r.mida / mida + (gruix(r.lletra) >= 6 && gruix(r.lletra) > gruix(cos) ? 0.3 : 0)

  // Si les hores van amb una lletra pròpia, una hora amb la del cos és d'una explicació.
  const estilHora = estilsHora.mesUsat ?? ''
  const horesDestacades =
    estilHora !== cos && (estilsHora.get(estilHora) ?? 0) > 0.5 * estilsHora.total
  let obrenBloc = new Set<Linia>()
  const hora = (l: Linia): Horari | null => {
    const h = capHora(l.text)
    if (!h || (horesDestacades && estil(primer(l)) === cos)) return null
    const resta = h.resta.replace(/^[\s·|:,.;>–—-]+/, '')
    const obre =
      !resta ||
      /^[^\p{Ll}]|^(?:i|a|fins)$|^h /u.test(resta) ||
      esLloc(resta) ||
      // «A les 18.30 h als Quatre Cantons», si no és enmig d'un paràgraf.
      (obrenBloc.has(l) && comencaAmbOn(resta))
    return obre ? h : null
  }

  const linies = crues.flatMap((pagina) =>
    perColumnes(pagina, (l) => (capDia(l.text)?.resta === '' ? 'dia' : hora(l) ? 'hora' : null))
  )
  obrenBloc = new Set(
    linies.filter((l, k) => {
      const sobre = linies[k - 1]
      return (
        !sobre ||
        !mateixLloc(sobre, l) ||
        l.y - sobre.y > 1.6 * l.mida ||
        /[.!?:»”)]$/.test(sobre.text) ||
        estil(darrer(sobre)) !== estil(primer(l))
      )
    })
  )
  // Hora i lloc a la mateixa alçada, però separats: són la mateixa línia.
  for (let k = linies.length - 1; k > 0; k--) {
    const l = linies[k - 1]!
    const x = linies[k]!
    if (!mateixLloc(l, x) || Math.abs(x.y - l.y) > 0.3 * l.mida || x.x < l.x1) continue
    const h = estil(primer(x)) === estil(darrer(l)) ? hora(l) : null
    if (!h || senseVores(h.resta) || hora(x) || capDia(x.text)?.resta === '') continue
    l.runs = [...l.runs, { ...primer(x), text: ' | ' }, ...x.runs]
    l.text = `${l.text} | ${x.text}`
    l.x1 = x.x1
    linies.splice(k, 1)
  }
  const destaca = (r: Run | undefined) => !!r && pes(r) >= DESTACAT && /\p{L}{2}/u.test(r.text)
  return { linies, mida, pes, destaca, hora }
}

// --------------------------------------------------------------------------
// Seccions: tot el que ve darrere d'un dia, fins al dia següent.

interface Seccio {
  dia: string // com surt escrit
  on: Pick<Linia, 'pagina' | 'columna' | 'x' | 'x1' | 'y'>
  principal: boolean // amb la lletra de la majoria de dies
  dates: { dataInici: string; dataFi: string }[]
  rang: boolean
  linies: Linia[]
}

// Un dia partit en unes quantes línies: «Dimecres 30 de / desembre», «dj. / 31.12», «Del 29 de
// novembre / al 23 de desembre». Torna el text sencer i les línies de més que ocupa.
function diaSencer(linies: Linia[], k: number): [text: string, demes: number] {
  const l = linies[k]!
  let text = l.text
  let demes = 0
  for (let j = k + 1; j <= k + 2; j++) {
    const x = linies[j]
    if (!x || !mateixLloc(l, x) || x.y - linies[j - 1]!.y > 2.2 * l.mida) break
    if (!/^\D{0,14}\d{0,2}\D{0,16}$|\bde$/.test(net(text))) break
    const sol = capDia(text)
    const junt = capDia(`${text} ${x.text}`)
    const seguent = capDia(x.text)
    if (!junt || junt.resta || (sol && seguent?.resta === '' && seguent.dia.setmana.length)) break
    const claus = ({ numeros, mesos, setmana }: typeof junt.dia) =>
      [numeros.length, mesos.join(), setmana.length].join('|')
    if (sol?.resta === '' && claus(sol.dia) === claus(junt.dia)) break
    text += ` ${x.text}`
    demes = j - k
  }
  return [text, demes]
}

// El final d'una línia, amb la seva lletra.
function finalDe(runs: Run[], text: string): Run[] {
  let falten = text.replace(/\s/g, '').length
  const resultat: Run[] = []
  for (const r of [...runs].reverse()) {
    if (falten <= 0) break
    let k = r.text.length
    while (k > 0 && falten > 0) if (/\S/.test(r.text[--k]!)) falten--
    resultat.unshift({ ...r, text: r.text.slice(k) })
  }
  return resultat
}

function separaPerDies(
  t: Text,
  [de, fins]: [string, string],
  recompte: Recompte,
  dubtes: string[]
): Seccio[] {
  const { linies } = t
  const estilsDia = new Usos()
  for (const [k, l] of linies.entries()) {
    const x = linies[k + 1]
    // El número pot anar sol a sobre del dia de la setmana.
    const numero = /^\d{1,2}$/.test(l.text) && x && mateixLloc(l, x) && x.y - l.y < 2.2 * l.mida
    const dia = capDia(
      numero && estil(primer(x)) === estil(primer(l)) ? `${l.text} ${x.text}` : l.text
    )
    if (dia?.resta === '' && dia.dia.setmana.length) estilsDia.suma(estil(primer(l)))
  }
  const estilDia = estilsDia.mesUsat
  const teEstilDia = (l: Linia) => estil(primer(l)) === estilDia
  const esCapcalera = (l: Linia) =>
    !estilDia ||
    teEstilDia(l) ||
    (t.pes(primer(l)) >= DESTACAT &&
      (l.mida >= 0.75 * midaDe(estilDia) || !!capDia(l.text)?.dia.setmana.length))

  const seccions: Seccio[] = []
  let mes: number | null = null
  for (let k = 0; k < linies.length; k++) {
    const l = linies[k]!
    if (nomDeMes(l.text)) {
      mes = nomDeMes(l.text)
      seccions.at(-1)?.linies.push(l)
      continue
    }
    const [text, demes] = diaSencer(linies, k)
    const cap = capDia(text)
    const obre = (dates: Seccio['dates'], rang: boolean) => {
      const trossos = linies.slice(k, k + 1 + demes)
      const x = Math.min(...trossos.map((c) => c.x))
      const x1 = Math.max(...trossos.map((c) => c.x1))
      const on = { pagina: l.pagina, columna: l.columna, x, x1, y: l.y }
      seccions.push({
        dia: text,
        on,
        principal: !estilDia || teEstilDia(l),
        dates,
        rang,
        linies: [],
      })
      recompte.dies++
      k += demes
    }
    // «Del 27 al 30», amb la lletra dels dies però sense mes: no se'n pot treure res.
    if (
      !cap &&
      teEstilDia(l) &&
      /^(?:del? |(?:els )?dies )?\d+(?:,? (?:al?|i) \d+)+$/.test(net(text))
    ) {
      dubtes.push(`dia sense mes: «${text}» (pàg. ${l.pagina})`)
      obre([], true)
      continue
    }
    // «DISSABTE 28 · 19 h …»: el dia i, a la mateixa línia, l'acte.
    if (cap?.resta && cap.dia.setmana.length && esCapcalera(l)) {
      const acte = { ...l, text: cap.resta }
      if (t.hora(acte) || teEstilDia(l)) {
        linies.splice(k + 1, 0, { ...acte, runs: finalDe(l.runs, cap.resta) })
        cap.resta = ''
      }
    }
    // «12 de desembre» sense dia de la setmana pot ser part d'una frase.
    const enUnaFrase =
      !cap?.dia.setmana.length && /^\d+ \D+$/.test(net(text)) && !demes && l.mida < 1.15 * t.mida
    if (!cap || cap.resta || !esCapcalera(l) || enUnaFrase) {
      seccions.at(-1)?.linies.push(l)
      continue
    }
    const { dia } = cap
    const dates = datesDe(dia, de, fins, mes)
    if (dia.setmana.length) recompte.ambSetmana++
    if (!dates.length) {
      dubtes.push(`el dia no quadra: «${text}» (pàg. ${l.pagina})`)
      if (dia.setmana.length) recompte.malDia++
    }
    const [dataInici = '', dataFi = ''] = [dates[0], dates.at(-1)]
    if (dia.rang && dates.length > 1) {
      obre(dataInici <= dataFi ? [{ dataInici, dataFi }] : [], true)
    } else {
      obre(
        dates.map((d) => ({ dataInici: d, dataFi: d })),
        dia.rang
      )
    }
  }
  // Si gairebé tots porten el dia de la setmana, un que no en porta no és segur.
  if (recompte.ambSetmana >= 0.6 * recompte.dies) {
    for (const s of seccions) if (!s.rang && !capDia(s.dia)?.dia.setmana.length) s.dates = []
  }
  return seccions
}

// Segona comprovació del dia, sense tenir en compte les columnes: el que és escrit just a sobre
// d'una línia. Si no és el de la secció, les columnes estan mal separades.
function diaDeSobre(t: Text, seccions: Seccio[]): (l: Linia) => Seccio | null {
  return (l) => {
    const veines = t.linies
      .filter((x) => x.pagina === l.pagina && Math.abs(x.x - l.x) < 8)
      .map((x) => x.x1)
      .sort((a, b) => a - b)
    const x1 = Math.max(l.x1, veines[Math.floor(veines.length * 0.75)] ?? 0)
    const aSobre = seccions.filter(
      ({ on }) => on.pagina === l.pagina && on.y <= l.y + 2 && on.x < x1 && on.x1 > l.x - 8
    )
    return aSobre.sort((a, b) => b.on.y - a.on.y)[0] ?? null
  }
}

// --------------------------------------------------------------------------
// Títols

interface Titol {
  text: string
  k: number // la línia on comença…
  n: number // …i quantes n'ocupa
  mida: number
}

const uneix = (runs: Run[]) => runs.map((r) => r.text).join('')
// On acaba la lletra destacada d'una línia, a partir d'un tros.
const fiDestacat = (t: Text, l: Linia, des = 0) =>
  l.runs.findIndex((r, k) => k > des && t.pes(r) < 1.1 && /\p{L}/u.test(r.text))
const trenca = (t: Text, l: Linia) =>
  !!t.hora(l) || capDia(l.text)?.resta === '' || esPractic(l.text)

// El títol que comença en una línia: les seguides amb la mateixa lletra destacada.
function titolA(t: Text, linies: Linia[], k: number, fi: number): Titol | null {
  const l = linies[k]
  if (!l || k >= fi || !t.destaca(l.runs[0]) || trenca(t, l)) return null
  const { mida } = primer(l)
  const trossos: string[] = []
  let cua = ''
  for (const [j, x] of linies.slice(k, fi).entries()) {
    const sobre = linies[k + j - 1]
    if (j && sobre) {
      const segueix =
        mateixLloc(l, x) &&
        x.y - sobre.y <= 1.9 * mida &&
        Math.abs(primer(x).mida - mida) <= 0.6 &&
        t.destaca(primer(x))
      if (!segueix || t.hora(x) || esPractic(x.text)) break
      // Una altra lletra i majúscula: un subtítol.
      const anterior = trossos.at(-1)!.trim()
      const subtitol =
        primer(x).lletra !== darrer(sobre).lletra &&
        !/[:.,;!?–-]$/.test(anterior) &&
        /^[«“"¿¡]?\p{Lu}/u.test(primer(x).text)
      if (subtitol) trossos[trossos.length - 1] = `${anterior}:`
    } else if (j) break
    const tall = fiDestacat(t, x)
    trossos.push(uneix(tall < 0 ? x.runs : x.runs.slice(0, tall)))
    if (tall >= 0) {
      cua = uneix(x.runs.slice(tall))
      break
    }
  }
  const n = trossos.length
  let text = trossos.join(' ')
  // «Visita guiada:» i, sense destacar, el que falta.
  if (/:\s*$/.test(text)) {
    for (let j = k + n; j < Math.min(fi, k + n + 3); j++) {
      const x = linies[j]!
      if (/[.!?][»”"’']?\s*$/.test(cua) || cua.length >= 90) break
      if (!mateixLloc(l, x) || trenca(t, x) || x.y - linies[j - 1]!.y > 2.2 * x.mida) break
      cua += ` ${x.text}`
    }
    const [frase = ''] = pla(cua).split(/(?<=\p{L}{2}[»”"’']?)\.\s/u)
    if (/^[«“"'‘¿¡]?[\p{Lu}\d]/u.test(frase)) text = `${text.trim()} ${frase}`
  }
  return { text, k, n, mida }
}

// Com és el programa: on hi ha el títol respecte de l'hora.
interface Forma {
  titol:
    | 'gran' // a sobre, amb lletra més gran
    | 'sobre' // a sobre: títol, explicació i, al final, hora i lloc
    | 'frase' // el que destaca és el lloc, i darrere una frase que comença pel títol
    | 'sota' // a la mateixa línia o a sota
  estilSobre?: string
  estilSota?: string
}

function formaDe(t: Text, seccions: Seccio[]): Forma {
  const esGran = (x: Linia) => t.destaca(x.runs[0]) && primer(x).mida >= TITOL_GRAN * t.mida
  const gran = (x: Titol | null) => !!x && x.mida >= TITOL_GRAN * t.mida
  const estilsSobre = new Usos()
  const estilsSota = new Usos()
  let blocs = 0
  let llocDestacat = 0
  let granAbans = 0
  let granDespres = 0
  let senseTitolSobre = 0
  for (const { linies } of seccions) {
    const primera = linies.findIndex((l) => t.hora(l))
    if (primera < 0) continue
    let sobre: Titol | null = null
    for (let j = 0; j < primera && !sobre; j++) {
      const x = titolA(t, linies, j, primera)
      if (x && !esLloc(x.text)) sobre = x
    }
    if (sobre) estilsSobre.suma(estil(primer(linies[sobre.k]!)))
    else senseTitolSobre++

    for (const [k, l] of linies.entries()) {
      if (!t.hora(l)) continue
      const x = linies[k + 1]
      if (x && !t.hora(x)) {
        blocs++
        if (t.destaca(x.runs[0]) && enMajuscules(primer(x).text) && esLloc(x.text)) llocDestacat++
      }
      const sota = titolA(t, linies, k + 1, linies.length)
      if (gran(sota) && !esLloc(sota!.text)) granDespres++
      else if (!gran(sota) && linies.slice(Math.max(0, k - 8), k).some(esGran)) granAbans++
      for (let j = k + 1; j <= k + 4 && linies[j] && !t.hora(linies[j]!); j++) {
        const titol = titolA(t, linies, j, linies.length)
        if (!titol || esLloc(titol.text)) continue
        estilsSota.suma(estil(primer(linies[j]!)))
        break
      }
    }
  }
  const estils = { estilSobre: estilsSobre.mesUsat, estilSota: estilsSota.mesUsat }
  if (blocs > 4 && llocDestacat / blocs > 0.35) return { titol: 'frase', ...estils }
  if (granAbans > 2 * granDespres && granAbans > 5 && granAbans > 0.4 * blocs) {
    return { titol: 'gran', ...estils }
  }
  const ambTitolSobre = estilsSobre.total
  if (ambTitolSobre > 3 && ambTitolSobre > 3 * senseTitolSobre) return { titol: 'sobre', ...estils }
  return { titol: 'sota', ...estils }
}

// --------------------------------------------------------------------------
// Actes: el títol i el lloc de cada hora.

interface Previ {
  k: number
  deSobre: boolean
}
interface Bloc {
  linies: Linia[] // les de la secció
  k: number // on és l'hora
  fi: number // on comença l'hora següent
  resta: string // el que segueix l'hora a la mateixa línia
  anterior: number | null // on és l'hora anterior
  previ: Previ | null // d'on ha sortit el títol de l'hora anterior, si n'hi ha hagut
  usats: Map<number, string> // títols que ja tenen hora
}
interface Trobat {
  titol: string
  lloc: string
  deSobre?: number // la línia del títol, quan és a sobre de l'hora
}

function titolGran(t: Text, b: Bloc): Trobat {
  const { linies, k } = b
  const esGran = (j: number) => primer(linies[j]!).mida >= TITOL_GRAN * t.mida
  let j = k - 1
  while (j >= 0 && !esGran(j)) j--
  while (j > 0 && esGran(j - 1) && linies[j - 1]!.y < linies[j]!.y) j--
  const titol = j >= 0 ? titolA(t, linies, j, k) : null
  if (!titol || b.usats.has(titol.k)) return { titol: '', lloc: '' }
  b.usats.set(titol.k, titol.text)
  const sota = linies.slice(titol.k + titol.n, k).reverse()
  const lloc = sota.find((x) => esLloc(x.text))
  return { titol: titol.text, lloc: b.resta || (lloc?.text ?? '') }
}

function titolSobre(t: Text, b: Bloc, estilSobre?: string): Trobat {
  const { linies, k, previ } = b
  for (let j = b.anterior === null ? 0 : b.anterior + 1; j < k; j++) {
    const titol = estil(primer(linies[j]!)) === estilSobre ? titolA(t, linies, j, k) : null
    if (!titol) continue
    b.usats.set(titol.k, titol.text)
    return { titol: titol.text, lloc: b.resta, deSobre: titol.k }
  }
  // Una altra hora del mateix acte.
  if (previ) return { titol: b.usats.get(previ.k) ?? '', lloc: b.resta, deSobre: previ.k }
  return { titol: '', lloc: b.resta }
}

// «PLAÇA BALUARD, representació dels…»: el lloc en majúscules i, darrere, una frase que comença
// pel títol.
function titolEnFrase({ linies, k, fi, resta }: Bloc): Trobat {
  const sota = linies.slice(k + 1, Math.min(fi, k + 7)).filter((x) => mateixLloc(x, linies[k]!))
  const bloc = pla([resta, ...sota.map((x) => x.text)].join(' '))
  const ambSigne =
    /^((?:[\p{Lu}\d'’·.\-– ]|\bi\b|\bde\b)*\p{Lu}{2,}[\p{Lu}\d'’·\-– ]*)[,.:]\s*(.+)$/u.exec(bloc)
  const senseSigne =
    /^((?:[\p{Lu}'’·.-]+(?:\s[-–]\s|\s(?=[\p{Lu}'’·.-]+\s)|\s|$))+)(?=\p{Lu}?\p{Ll}|[«“"])(.+)$/u.exec(
      bloc
    )
  const clar =
    senseSigne?.[1] && esLloc(senseSigne[1]) && !/MARXANTS|ANTIQUARIS/.test(senseSigne[1])
  const [, lloc = '', frase = ''] = ambSigne ?? (clar ? senseSigne : null) ?? []
  const amb = lloc && !/!$/.test(lloc)
  let titol = (amb ? frase : bloc).split(
    /(?<=\p{L}{2}[»”"]?)\.\s|, a càrrec|, amb | a càrrec | \* |(?<=[!?]) |, i /u
  )[0]!
  for (const tall of [' amb ', ', ']) if (titol.length > 70) titol = titol.split(tall)[0]!
  return { titol: titol.charAt(0).toUpperCase() + titol.slice(1), lloc: amb ? lloc : '' }
}

// Hora, lloc i títol a la mateixa línia: el títol és el tros que destaca, a partir del `des`.
function titolALaLinia(t: Text, b: Bloc, des: number): Trobat {
  const { linies, k, fi } = b
  const l = linies[k]!
  const sota = k + 1 < fi ? linies[k + 1] : undefined
  const tall = fiDestacat(t, l, des)
  let titol = uneix(l.runs.slice(des, tall < 0 ? undefined : tall))
  const lloc = senseVores(capHora(uneix(l.runs.slice(0, des)))?.resta ?? '')
  const segueix = titolA(t, linies, k + 1, fi)
  const incomplet =
    /:$/.test(senseVores(titol)) ||
    (tall < 0 && !/[.!?]\s*$/.test(titol) && !!sota && estil(primer(sota)) === estil(darrer(l)))
  if (segueix && incomplet) titol += ` ${segueix.text}`
  return { titol, lloc: lloc || (sota && esLloc(sota.text) ? sota.text : '') }
}

// El títol a sota de l'hora i, a la línia de l'hora o a sota del títol, el lloc.
function titolSota(t: Text, b: Bloc, estilSota?: string): Trobat {
  const { linies, k, fi, resta } = b
  const l = linies[k]!
  // «Plaça de la Vila, CONCERT DE NADAL»
  const [, abans = '', majuscules = ''] =
    /^([^,]{4,60}), ((?:[\p{Lu}\d«“"'’·,:!¡+-]+ ?){2,})(?=[.,;]|$| \p{Lu}?\p{Ll})/u.exec(resta) ??
    []
  if (!enMajuscules(abans) && enMajuscules(majuscules)) return { titol: majuscules, lloc: abans }

  let lloc = resta
  let titol: Titol | null = null
  for (let j = k + 1; j < Math.min(fi, k + 6) && !titol; j++) {
    const x = linies[j]!
    if (esPractic(x.text) || x.y - l.y > 5 * l.mida || x.columna !== l.columna) break
    // El nom del lloc segueix a sota: «El Pati i carrers de / la Cort».
    const sobre = linies[j - 1]!.text
    const cua =
      !!resta &&
      estil(primer(x)) === estil(darrer(l)) &&
      !/[.:]$/.test(sobre) &&
      !!titolA(t, linies, j + 1, fi)
    const mateixaLletra = !t.hora(x) && estil(primer(x)) !== estilSota && lloc.length < 60
    const senseDestacar = !t.destaca(x.runs[0]) && sobre.length > 8 && x.text.length < 45
    if (cua && (mateixaLletra || senseDestacar)) {
      lloc += ` ${x.text}`
      continue
    }
    const aqui = titolA(t, linies, j, fi)
    const despres =
      aqui && estil(primer(x)) !== estilSota ? titolA(t, linies, aqui.k + aqui.n, fi) : null
    if (aqui && despres && estil(primer(linies[despres.k]!)) === estilSota) {
      titol = despres
      if (!lloc && esLloc(aqui.text)) lloc = aqui.text
    } else if (aqui && !(enMajuscules(aqui.text) && esLloc(aqui.text))) titol = aqui
    else if (!lloc) lloc = x.text
    else if (enMajuscules(x.text) && enMajuscules(resta)) lloc += ` ${x.text}`
  }
  if (titol) {
    b.usats.set(titol.k, titol.text)
    const [x, y] = linies.slice(titol.k + titol.n, fi)
    if (!lloc && x && mateixLloc(x, l) && esLloc(x.text) && x.text.length < 60) {
      const segueix =
        y &&
        mateixLloc(x, y) &&
        estil(primer(y)) === estil(darrer(x)) &&
        GRUIXUDA.test(primer(y).lletra) &&
        /^\p{Ll}/u.test(y.text)
      lloc = segueix ? `${x.text} ${y.text}` : x.text
    }
    return { titol: titol.text, lloc }
  }
  return resta && !esLloc(resta) ? titolSenseDestacar(b) : titolJaVist(t, b, lloc)
}

// «18 h · Contes de Nadal», tot amb la mateixa lletra.
function titolSenseDestacar({ linies, k, fi, resta }: Bloc): Trobat {
  const l = linies[k]!
  let titol = resta
  for (let j = k + 1; j < Math.min(fi, k + 4) && !/[.!?]$/.test(titol); j++) {
    const x = linies[j]!
    if (!mateixLloc(x, l) || estil(primer(x)) !== estil(darrer(l))) break
    if (x.y - linies[j - 1]!.y > 1.45 * darrer(l).mida || esLloc(x.text) || esPractic(x.text)) break
    titol += ` ${x.text}`
  }
  const sota = k + 1 < fi ? linies[k + 1]! : null
  return {
    titol: titol.split(/(?<=\p{L}{3}[»”"]?)\.\s/u)[0]!,
    lloc: sota && esLloc(sota.text) ? sota.text : '',
  }
}

// Sense títol a sota val el de sobre, si no és de l'hora anterior: «Ja arriba l'Home dels
// Nassos!» i, a sota, dues hores.
function titolJaVist(t: Text, b: Bloc, lloc: string): Trobat {
  const { linies, k, usats, previ, anterior } = b
  let i = k - 1
  if (i < 0) return { titol: '', lloc }
  const seguides = (a: Linia, x: Linia) =>
    t.destaca(a.runs[0]) &&
    t.destaca(x.runs[0]) &&
    Math.abs(primer(a).mida - primer(x).mida) < 0.6 &&
    !t.hora(a)
  while (i > 0 && seguides(linies[i - 1]!, linies[i]!)) i--
  const titol = titolA(t, linies, i, k)
  if (!titol) return { titol: '', lloc }
  const lliure =
    anterior === null ||
    (titol.k > anterior ? !!previ && !usats.has(titol.k) : !!previ?.deSobre && previ.k === titol.k)
  if (!lliure) return { titol: '', lloc }
  usats.set(titol.k, titol.text)
  const sota = titol.k + titol.n < k ? linies[titol.k + titol.n]!.text : ''
  return { titol: titol.text, lloc: lloc || sota, deSobre: titol.k }
}

function troba(t: Text, b: Bloc, forma: Forma, horari: Horari): Trobat {
  if (forma.titol === 'gran') return titolGran(t, b)
  if (forma.titol === 'sobre') return titolSobre(t, b, forma.estilSobre)
  if (forma.titol === 'frase') return titolEnFrase(b)
  const l = b.linies[b.k]!
  const llargHora = l.text.length - horari.resta.length - 3
  const des = l.runs.findIndex(
    (r, k) => t.destaca(r) && uneix(l.runs.slice(0, k)).trim().length >= llargHora
  )
  return des > 0 ? titolALaLinia(t, b, des) : titolSota(t, b, forma.estilSota)
}

interface HoraDelDia {
  de: number // la primera línia que ocupa…
  k: number // …i l'última
  horari: Horari
}

// L'horari pot seguir a la línia de sota: «10.30 h a 13.30 h i de 16.30 h / a 19.30 h».
function horesDe(t: Text, linies: Linia[]): HoraDelDia[] {
  const hores: HoraDelDia[] = []
  for (let k = 0; k < linies.length; k++) {
    const l = linies[k]!
    const horari = t.hora(l)
    if (!horari) continue
    const x = linies[k + 1]
    const resta = senseVores(horari.resta)
    const penja =
      /^(?:i|a|fins|i fins)$/.test(resta) ||
      (!resta && /^(?:i|a|fins|-|–) ?(?:de |d'|a )?(?:les |la |l')?\d/.test(net(x?.text ?? '')))
    const junt =
      x && penja && mateixLloc(l, x) && x.y - l.y < 1.7 * l.mida
        ? capHora(`${l.text} ${x.text}`)
        : null
    const de = k
    if (junt) k++
    hores.push({ de, k, horari: junt ?? horari })
  }
  return hores
}

// Cada data d'un acte, amb la seva hora. La matinada d'un programa ja és de l'endemà.
function sessions(s: Seccio, hores: HoraDelDia[], q: number): (Seccio['dates'][number] & Hores)[] {
  const { horari } = hores[q]!
  const deDia = (x: HoraDelDia) => (x.horari.inici ?? '') >= '06:00'
  const obreElDia =
    !hores.slice(0, q).some(deDia) &&
    (hores.slice(q + 1).some(deDia) || s.dates.some((d) => d.dataInici.endsWith('-01-01')))
  const endema = horari.inici && horari.inici < '06:00' && !obreElDia ? 1 : 0
  return s.dates.flatMap(({ dataInici, dataFi }) => {
    const setmana = new Date(dataInici).getUTCDay()
    const franja = horari.perDia ? horari.perDia.find(({ dies }) => dies.includes(setmana)) : horari
    if (!franja) return []
    return [
      {
        dataInici: sumaDies(dataInici, endema),
        dataFi: sumaDies(dataFi, endema),
        horaInici: franja.inici,
        horaFi: franja.fi,
      },
    ]
  })
}

const nomDe = (titol: string) =>
  enMajuscules(titol) && titol.length > 12 ? senseMajuscules(titol) : titol

// Un dia sense cap hora: l'acte és el títol que ve tot seguit. Si tampoc no se sap on és, no
// serveix de gaire i es deixa.
function acteDelDia(t: Text, { dia, linies, dates }: Seccio, dubtes: string[]): ActePrograma[] {
  const trobat = titolA(t, linies, 0, Math.min(linies.length, 6))
  if (!trobat) return []
  const [cap = '', cua = ''] = trobat.text.split(' | ')
  // «Cursa de Sant Silvestre a les 10 h»
  const on = net(cap).search(/ (?:de |d'|a les )\d{1,2}(?:[.:]\d\d)?(?: ?h| a )/)
  const horari = on > 0 ? capHora(pla(cap).slice(on + 1)) : null
  const titol = netejaTitol(horari ? pla(cap).slice(0, on) : cap)
  if (!titolValid(titol) || esLloc(titol)) return []
  const lloc = [cua, linies[trobat.k + trobat.n]?.text ?? ''].find(esLloc)
  if (!lloc && !horari) {
    dubtes.push(`ni hora ni lloc: «${titol}» (${dia}, pàg. ${linies[0]!.pagina})`)
    return []
  }
  return dates.map((d) => ({
    ...d,
    titol: nomDe(titol),
    lloc: lloc ? netejaLloc(lloc) : null,
    horaInici: horari?.inici ?? null,
    horaFi: horari?.fi ?? null,
    pagina: linies[0]!.pagina,
  }))
}

// --------------------------------------------------------------------------

// `de` i `fins`: el període del programa. Hi ha d'haver un sol dia per a cada «dissabte 12».
export function llegeixPrograma(pagines: PaginaPdf[], de: string, fins: string): Lectura {
  const actes: ActePrograma[] = []
  const dubtes: string[] = []
  const r: Recompte = {
    dies: 0,
    ambSetmana: 0,
    malDia: 0,
    hores: 0,
    enRang: 0,
    fallades: 0,
    sencers: 0,
    llocs: 0,
  }
  const t = prepara(pagines)
  const seccions = separaPerDies(t, [de, fins], r, dubtes)
  const forma = formaDe(t, seccions)
  const sobreDe = diaDeSobre(t, seccions)
  const pagsAmbDia = new Set(seccions.map((s) => s.on.pagina))
  const desa = (nous: ActePrograma[]) => {
    if (!nous.length) return
    r.sencers++
    if (esLloc(nous[0]!.titol)) r.llocs++
    actes.push(...nous)
  }

  for (const s of seccions) {
    const { linies } = s
    const hores = horesDe(t, linies)
    if (!hores.length) desa(acteDelDia(t, s, dubtes))
    const usats = new Map<number, string>()
    let previ: Previ | null = null
    for (const [q, { k, horari }] of hores.entries()) {
      const l = linies[k]!
      const fi = hores[q + 1]?.de ?? linies.length
      const bloc: Bloc = {
        linies,
        k,
        fi,
        usats,
        previ,
        resta: senseVores(horari.resta),
        anterior: hores[q - 1]?.k ?? null,
      }
      previ = null
      // «Horari especial de Nadal:» i, a sota, les hores que obre una botiga.
      const sobre2 = hores[q - 1]?.k === k - 1 ? [] : [linies[k - 1], linies[k - 2]]
      const comercial = [l, ...sobre2].some(
        (x) => x && x.columna === l.columna && esHorariComercial(x.text)
      )
      const teText =
        !!bloc.resta ||
        linies
          .slice(k + 1, fi)
          .some((x) => mateixLloc(x, l) && x.y - l.y < 5 * l.mida && /\p{L}{3}/u.test(x.text))
      if (comercial || !teText || !pagsAmbDia.has(l.pagina)) continue
      r.hores++
      if (s.rang) r.enRang++

      const trobat = troba(t, bloc, forma, horari)
      const titol = netejaTitol(trobat.titol)
      // Un dia pot seguir a la columna o la pàgina següent, però no el d'un requadre a part, que
      // va amb una altra lletra: allà ja és un altre dia.
      const sobre = sobreDe(l)
      const altreDia = sobre ? sobre !== s : !mateixLloc(l, s.on) && !s.principal
      if (altreDia) {
        r.fallades++
        const on = sobre ? `a sobre hi té «${sobre.dia}»` : 'és en una altra columna'
        dubtes.push(
          `dia dubtós: «${titol.slice(0, 60)}» surt amb «${s.dia}» i ${on} (pàg. ${l.pagina})`
        )
        continue
      }
      // Dues línies a la mateixa alçada i columna: les columnes s'han barrejat.
      const barreja = linies.slice(k, Math.min(fi, k + 4)).some((x, j, seguides) => {
        const a = seguides[j - 1]
        return (
          !!a && mateixLloc(x, l) && x.y - l.y < 6 * l.mida && Math.abs(x.y - a.y) < 0.3 * x.mida
        )
      })
      if (barreja || !titolValid(titol)) {
        r.fallades++
        dubtes.push(
          `${barreja ? 'columnes barrejades' : 'sense títol clar'}: «${l.text.slice(0, 60)}» → «${titol.slice(0, 50)}» (${s.dia}, pàg. ${l.pagina})`
        )
        continue
      }
      const quan = sessions(s, hores, q)
      // Una sola hora no pot ser la de cada dia de tot un mes: el període era d'una altra cosa
      // (fins quan dura una exposició).
      if (quan.some((x) => x.horaInici && !x.horaFi && x.dataFi > sumaDies(x.dataInici, 7))) {
        r.fallades++
        dubtes.push(`una hora per a tot un període: «${titol}» (${s.dia}, pàg. ${l.pagina})`)
        continue
      }
      previ = { k: trobat.deSobre ?? k, deSobre: trobat.deSobre !== undefined }
      const lloc = netejaLloc(trobat.lloc)
      desa(
        quan.map((sessio) => ({
          ...sessio,
          titol: nomDe(titol),
          lloc,
          pagina: l.pagina,
        }))
      )
    }
  }
  return { actes, dubtes, motius: motiusDe(t, seccions, r, de.slice(0, 4), fins.slice(0, 4)) }
}

// Si no s'ha entès el programa, no se n'aprofita res.
function motiusDe(
  t: Text,
  seccions: Seccio[],
  r: Recompte,
  anyInici: string,
  anyFi: string
): string[] {
  if (!t.linies.length) return ['és una imatge, no té text']
  const motius: string[] = []
  if (r.dies < 3 || r.sencers < 3) motius.push(`només hi trobo ${r.dies} dies i ${r.sencers} actes`)
  if (r.dies && r.ambSetmana < 0.6 * r.dies) {
    // Sense el dia de la setmana, la data només és segura si porten el mes, es diu l'any i van
    // en ordre.
    const ambMes = seccions.filter((s) => capDia(s.dia)?.dia.mesos.every(Boolean)).length
    const inicis = seccions.flatMap((s) => (s.rang ? [] : (s.dates[0]?.dataInici ?? [])))
    const enrere = inicis.filter((dia, k) => k > 0 && dia < inicis[k - 1]!).length
    const diuAny = t.linies.some((l) => new RegExp(`\\b(?:${anyInici}|${anyFi})\\b`).test(l.text))
    if (ambMes < 0.9 * r.dies || !diuAny || enrere > 0.05 * inicis.length)
      motius.push(`gairebé cap dia porta el dia de la setmana (${r.ambSetmana} de ${r.dies})`)
  }
  if (r.malDia > Math.max(2, 0.15 * r.ambSetmana))
    motius.push(`${r.malDia} de ${r.ambSetmana} dies de la setmana no quadren`)
  if (r.fallades > Math.max(2, 0.2 * r.hores))
    motius.push(`${r.fallades} de ${r.hores} hores sense un títol clar`)
  if (r.enRang > 0.3 * r.hores)
    motius.push(`${r.enRang} de ${r.hores} hores pengen d'un període, no d'un dia`)
  if (r.llocs > 0.2 * r.sencers) motius.push(`${r.llocs} de ${r.sencers} títols semblen llocs`)
  return motius
}

// Els actes d'un programa que és en un PDF, o null si no s'ha pogut baixar o no s'ha entès.
// `inici` i `fi` són els que en diu qui l'enllaça, i no sempre hi cap tot.
export async function actesDelPdf(
  url: string,
  nom: string,
  inici: string,
  fi: string
): Promise<ActePrograma[] | null> {
  try {
    const { actes, dubtes, motius } = llegeixPrograma(
      await baixaPdf(url),
      sumaDies(inici, -7),
      sumaDies(fi, 35)
    )
    if (motius.length) throw new Error(`no s'entén (${motius.join('; ')})`)
    console.log(`  · programa de «${nom}»: ${actes.length} actes`)
    for (const dubte of dubtes) console.log(`    ? ${dubte}`)
    return actes
  } catch (err) {
    console.error(`  ✗ programa de «${nom}», per transcriure: ${(err as Error).message} · ${url}`)
    return null
  }
}
