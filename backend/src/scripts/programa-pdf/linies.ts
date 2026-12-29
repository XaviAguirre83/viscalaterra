// Trossos de text d'una pàgina → línies senceres, cadascuna a la seva columna i en l'ordre en
// què es llegeixen.

export interface Tros {
  text: string
  x: number
  y: number // des de dalt
  ample: number
  mida: number
  angle: number
  lletra: string // el nom, que diu si és negreta
  espai: boolean // el tros anterior acabava amb un espai o un salt de línia
}

export interface PaginaPdf {
  trossos: Tros[]
}

// Un tros de línia amb la mateixa lletra.
export interface Run {
  text: string
  mida: number
  lletra: string
}

export interface Linia {
  pagina: number
  columna: number
  x: number
  x1: number
  y: number
  mida: number
  runs: Run[]
  text: string
}

export const estil = (r: { mida: number; lletra: string }) =>
  `${r.lletra} ${Math.round(r.mida * 2) / 2}`

// La línia que continua un tros: a la mateixa alçada i tocant-lo. Un salt gran ja és una altra
// columna.
function liniaDe(t: Tros, linies: Linia[]): Linia | null {
  let millor: Linia | null = null
  for (const l of linies.slice(-59)) {
    if (Math.abs(l.y - t.y) > 0.35 * Math.max(l.mida, t.mida)) continue
    const ultim = l.runs.at(-1)!
    const mida = (ultim.lletra === t.lletra ? Math.max : Math.min)(ultim.mida, t.mida)
    const salt = t.x - l.x1
    if (salt <= -0.5 * t.mida || salt >= 0.6 * mida + 1) continue
    if (!millor || l.x1 >= millor.x1) millor = l
  }
  return millor
}

export function liniesDePagina({ trossos }: PaginaPdf, pagina: number): Linia[] {
  // Una ombra és el mateix text escrit dues vegades gairebé al mateix lloc.
  const vistos = new Set<string>()
  const nets = trossos
    .map((t) => ({ ...t, text: t.text.normalize('NFC') }))
    .filter((t) => {
      const clau = `${t.text}|${Math.round(t.x / 3)}|${Math.round(t.y / 3)}`
      if (t.angle !== 0 || vistos.has(clau)) return false
      vistos.add(clau)
      return true
    })
    .sort((a, b) => a.y - b.y || a.x - b.x)

  const linies: Linia[] = []
  for (const t of nets) {
    const { text, x, y, mida, lletra } = t
    const linia = liniaDe(t, linies)
    if (!linia) {
      const runs = [{ text, mida, lletra }]
      linies.push({ pagina, columna: 0, x, x1: x + t.ample, y, mida, runs, text: '' })
      continue
    }
    const ultim = linia.runs.at(-1)!
    const separat = x - linia.x1 > 0.12 * mida || t.espai
    const espai = separat && !/\s$/.test(ultim.text) && !/^\s/.test(text) ? ' ' : ''
    if (estil(ultim) === estil(t)) ultim.text += espai + text
    else linia.runs.push({ text: espai + text, mida, lletra })
    linia.x1 = Math.max(linia.x1, x + t.ample)
    linia.mida = Math.max(linia.mida, mida)
  }
  for (const l of linies) {
    l.text = l.runs
      .map((r) => r.text)
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
  }
  return linies.filter((l) => l.text)
}

// --------------------------------------------------------------------------
// Columnes. Comencen on comencen (o tenen el centre, si el text va centrat) els dies i les
// hores; la resta de línies van a la columna on cauen.

interface Grup {
  de: number
  a: number
  dies: number
  hores: number
}

const quantil = (valors: number[], q: number) => {
  const ordenats = [...valors].sort((a, b) => a - b)
  return ordenats[Math.min(ordenats.length - 1, Math.floor(ordenats.length * q))] ?? 0
}

const centre = (l: Linia) => (l.x + l.x1) / 2
const comencament = (l: Linia) => l.x

// Com més línies comparteixen la mateixa posició, més alt.
function coincidencies(linies: Linia[], posicio: (l: Linia) => number): number {
  let suma = 0
  let seguides = 0
  let anterior = -Infinity
  for (const v of linies.map(posicio).sort((a, b) => a - b)) {
    if (v - anterior > 1) {
      suma += seguides ** 2
      seguides = 0
    }
    seguides++
    anterior = v
  }
  return suma + seguides ** 2
}

export function perColumnes(
  linies: Linia[],
  tipusDe: (l: Linia) => 'dia' | 'hora' | null
): Linia[] {
  const perAlcada = (a: Linia, b: Linia) => a.y - b.y || a.x - b.x
  const ancores = linies.flatMap((l) => {
    const tipus = tipusDe(l)
    return tipus ? [{ l, tipus }] : []
  })
  if (!ancores.length) return linies.sort(perAlcada)

  const marge = Math.max(
    12,
    1.6 *
      quantil(
        ancores.map((a) => a.l.mida),
        0.25
      )
  )
  const centrat = coincidencies(linies, centre) > coincidencies(linies, comencament)
  const posicio = centrat ? centre : comencament

  let grups: Grup[] = []
  for (const { l, tipus } of [...ancores].sort((a, b) => posicio(a.l) - posicio(b.l))) {
    const v = posicio(l)
    let grup = grups.at(-1)
    if (!grup || v - grup.a > marge) {
      grup = { de: v, a: v, dies: 0, hores: 0 }
      grups.push(grup)
    }
    grup.a = v
    if (tipus === 'dia') grup.dies++
    else grup.hores++
  }
  const seves = (g: Grup) => linies.filter((l) => posicio(l) > g.de - 6 && posicio(l) < g.a + 6)
  // Una hora sola no fa columna, si no hi ha res més que comenci al mateix lloc.
  const ambCos = grups.filter((g) => g.dies || g.hores > 1 || seves(g).length > 3)
  if (ambCos.length) grups = ambCos

  // El tros de pàgina que ocupa una columna, sense comptar els rètols de banda a banda.
  const cauDins = (dia: Grup, g: Grup) => {
    const x = quantil(seves(g).map(comencament), 0.25)
    const x1 = quantil(
      seves(g).map((l) => l.x1),
      0.75
    )
    return dia.a >= x - 2 && dia.de <= x1
  }
  // Uns dies sense hores a sota són el rètol, més endins o més enfora, de la columna d'hores
  // on cauen o de la que tenen a la dreta.
  const columnes: Grup[] = []
  for (const [k, g] of grups.entries()) {
    if (g.dies && !g.hores) {
      if (grups.some((altre) => altre !== g && altre.hores && cauDins(g, altre))) continue
      if (!centrat) {
        const dreta = Math.max(
          ...ancores
            .filter(({ l, tipus }) => tipus === 'dia' && l.x >= g.de && l.x <= g.a)
            .map(({ l }) => l.x1)
        )
        const seguent = grups[k + 1]
        if (seguent?.hores && !seguent.dies && seguent.de - dreta < 60) {
          seguent.de = g.de
          continue
        }
        // Una columna sense hores pot començar abans que el seu rètol, que va centrat.
        const anterior = columnes.at(-1)
        if (anterior) {
          const fi = quantil(
            seves(anterior).map((l) => l.x1),
            0.9
          )
          const lliures = linies.filter((l) => l.x > Math.max(fi, anterior.a + marge))
          g.de = Math.min(g.de, ...lliures.map(comencament))
        }
      }
    }
    columnes.push(g)
  }
  if (!columnes.length) columnes.push(...grups)

  for (const l of linies) {
    if (centrat) {
      const lluny = columnes.map((c) => Math.max(0, c.de - centre(l), centre(l) - c.a))
      l.columna = lluny.indexOf(Math.min(...lluny))
    } else {
      const comencades = columnes.filter((c) => c.de - marge / 2 <= l.x)
      l.columna = Math.max(0, comencades.length - 1)
    }
  }
  if (!centrat) separaSenseAncores(linies, tipusDe)
  return linies.sort((a, b) => a.columna - b.columna || perAlcada(a, b))
}

// Una columna sense cap dia ni hora cau dins de la que té a l'esquerra. Se'n separa si comença
// més enllà d'on acaben les línies d'aquesta, i passa a ser una columna més (les altres queden
// amb un número parell).
function separaSenseAncores(linies: Linia[], tipusDe: (l: Linia) => unknown): void {
  for (const l of linies) l.columna *= 2
  for (const columna of new Set(linies.map((l) => l.columna))) {
    const seves = linies.filter((l) => l.columna === columna)
    const x = quantil(seves.filter(tipusDe).map(comencament), 0.5)
    const cos = seves.filter((l) => Math.abs(l.x - x) < 12)
    // Una taula amb les hores a l'esquerra i el text a la dreta sí que és una sola columna.
    const senseAncora = cos.filter((l) => !tipusDe(l)).length
    if (senseAncora < 5 || senseAncora < 0.5 * cos.length) continue
    const fi = Math.max(...cos.map((l) => l.x1))
    const fora = seves.filter((l) => l.x > fi)
    if (fora.length > 3) for (const l of fora) l.columna++
  }
}
