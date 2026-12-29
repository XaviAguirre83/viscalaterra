// El PDF setmanal de Torisme Val d'Aran («Activitats deth 21 deseme ath 10 de gèr»): dues
// columnes i, per a cada acte, el títol en majúscules, el dia («18 DESEMBRE / DICIEMBRE») i
// línies com «19:00 h. Plaça dera Glèisa. LES». Per Nadal, el dia va en un cercle al costat
// del títol («24/12», «23 al 26/12»).
//
// Té lector propi perquè el general (index.ts) comprova cada data amb el dia de la setmana,
// que aquest PDF no diu mai. Darrere dels actes hi ha informació permanent (museus, esglésies,
// mercats): no es llegeix.

import { datesProperes, MESOS } from '../dates-catala'
import { normalitza } from '../agenda-comu'
import { horaDe, netejaHores } from '../hores'
import type { PaginaPdf, Tros } from './linies'

export interface ActeTorisme {
  // Tal com surt, en majúscules.
  titol: string
  dataInici: string
  dataFi: string
  // El PDF només diu fins quan.
  iniciDesconegut: boolean
  horaInici: string | null
  horaFi: string | null
  lloc: string | null
  poble: string | null
  pagina: number
}

// On s'acaba la capçalera de la primera pàgina i on comença el peu de totes.
const CAPCALERA = 88
const PEU = 780
// Els títols són més grossos que el text.
const MIDA_TITOL = 10.5

interface Linia {
  y: number
  mida: number
  text: string
}

type Peca =
  | { tipus: 'titol' | 'text'; y: number; mida: number; text: string }
  | { tipus: 'dia'; y: number; dia: string }

// --------------------------------------------------------------------------
// Dies: es passen al català que entén dates-catala.ts.

const EN_CASTELLA =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'
const ENTRE = '(?:-|–|al?|ath?)'

const mesos = MESOS.split(' ')
const mesDe = (nom: string) =>
  mesos.includes(nom) ? nom : (mesos[EN_CASTELLA.split(' ').indexOf(nom)] ?? '')
const NOM_MES = [...mesos, ...EN_CASTELLA.split(' ')].join('|')
const MES = `(?:de )?(${NOM_MES})(?: ?/ ?(?:${NOM_MES}))*(?: (?:del? )?(\\d{4}))?`

// «21- 22 NOVEMBRE / NOVIEMBRE» → «Del 21 al 22 de novembre». També torna el que ve darrere
// del dia a la mateixa línia («8 AGOST / AGOSTO: TREDÒS»).
function diaDe(linia: string): { dia: string; resta: string } | null {
  const net = normalitza(linia).replace(/\s+/g, ' ')
  const de = (dia: string, mes: string, any?: string) =>
    `${dia} de ${mesDe(mes)}${any ? ` de ${any}` : ''}`
  const formes: [RegExp, (m: string[]) => string][] = [
    [
      new RegExp(`^(?:fins|hasta)(?: ?/ ?hasta)?(?: al?| el)? (\\d+) ${MES}`),
      ([, dia = '', mes = '', any]) => `fins ${de(dia, mes, any)}`,
    ],
    [
      new RegExp(`^(?:de(?:l|th)? )?(\\d+) ${MES} ?${ENTRE} ?(\\d+) ${MES}`),
      ([, a = '', mesA = '', , b = '', mesB = '', any]) =>
        `del ${de(a, mesA)} al ${de(b, mesB, any)}`,
    ],
    [
      new RegExp(`^(?:de(?:l|th)? )?(\\d+) ?${ENTRE} ?(\\d+) ${MES}`),
      ([, a = '', b = '', mes = '', any]) => `del ${a} al ${de(b, mes, any)}`,
    ],
    [
      new RegExp(`^(\\d+(?:(?: ?[,/] ?| i | y | e )\\d+)*) ${MES}`),
      ([, dies = '', mes = '', any]) => {
        const llista = dies.match(/\d+/g) ?? []
        const ultim = llista.pop() ?? ''
        return `${llista.length ? `dies ${llista.join(', ')} i ` : ''}${de(ultim, mes, any)}`
      },
    ],
  ]
  for (const [forma, escriu] of formes) {
    const m = forma.exec(net)
    if (!m) continue
    // `normalitza` treu els apòstrofs: el tall es busca al text original, mot a mot.
    const mots = net.slice(0, m[0].length).split(' ').length
    const resta = linia.trim().split(/\s+/).slice(mots).join(' ')
    return { dia: escriu(m), resta: resta.replace(/^[\s:.–-]+/, '') }
  }
  return null
}

// «24/12», «23 al» + «26/12», «Fins / hasta» + «31/01».
function diaDelCercle(cercle: string): string | null {
  const [, fins, dia1 = '', mes1, dia2, mes2 = ''] =
    /^(fins \/ hasta )?(?:(\d{1,2})(?:\/(\d{1,2}))? ?(?:al|-) ?)?(\d{1,2})\/(\d{1,2})$/i.exec(
      cercle
    ) ?? []
  const de = (dia: string, mes: string) => `${Number(dia)} de ${mesos[Number(mes) - 1]}`
  if (!dia2 || !mesos[Number(mes2) - 1]) return null
  if (dia1) return `del ${de(dia1, mes1 ?? mes2)} al ${de(dia2, mes2)}`
  return `${fins ? 'fins ' : ''}${de(dia2, mes2)}`
}

// --------------------------------------------------------------------------
// Línies

const majuscules = (text: string) => {
  const lletres = text.replace(/[^\p{L}]/gu, '')
  return lletres.length >= 3 && lletres.replace(/[^\p{Lu}]/gu, '').length >= 0.85 * lletres.length
}
const TROS_DE_CERCLE = /^(?:\d{1,2}(?:\/\d{1,2})?(?: ?al| ?-)?|fins ?\/ ?hasta)$/i

// Una ombra és el mateix text escrit dues vegades gairebé al mateix lloc.
function senseOmbres(trossos: Tros[]): Tros[] {
  const nets: Tros[] = []
  for (const t of trossos) {
    const text = t.text.normalize('NFC').replace(/\s+/g, ' ')
    const ombra = nets.some(
      (n) => n.text === text && Math.abs(n.x - t.x) < 3 && Math.abs(n.y - t.y) < 3
    )
    if (!ombra) nets.push({ ...t, text })
  }
  return nets
}

// On es parteixen les dues columnes, que canvia d'una edició a l'altra: al mig del buit més ample
// de la franja central.
function meitat(trossos: Tros[]): number {
  let millor = { x: 297, creuen: Infinity, ample: 0 }
  let inici = 230
  let abans = -1
  for (let x = 230; x <= 351; x++) {
    const creuen = x > 350 ? -1 : trossos.filter((t) => t.x < x && t.x + t.ample > x).length
    if (creuen === abans) continue
    const ample = x - inici
    if (abans >= 0 && (abans < millor.creuen || (abans === millor.creuen && ample > millor.ample)))
      millor = { x: inici + ample / 2, creuen: abans, ample }
    inici = x
    abans = creuen
  }
  return millor.x
}

function columna(trossos: Tros[]): Peca[] {
  const titols = trossos.filter((t) => t.mida >= MIDA_TITOL && majuscules(t.text))
  // El cercle, d'una o dues línies, és a l'esquerra del títol.
  const cercles = trossos.filter(
    (t) =>
      TROS_DE_CERCLE.test(t.text.trim()) &&
      titols.some((c) => c.x > t.x + 15 && Math.abs(c.y - t.y) <= 12)
  )
  const linies: Linia[] = []
  for (const t of trossos.filter((t) => !cercles.includes(t))) {
    const linia = [...linies].reverse().find((l) => Math.abs(l.y - t.y) <= 2.5)
    if (linia) linia.text += `${linia.text.endsWith(' ') ? '' : ' '}${t.text}`
    else linies.push({ y: t.y, mida: t.mida, text: t.text })
  }
  const peces: Peca[] = []
  for (const l of linies.sort((a, b) => a.y - b.y)) {
    const text = l.text
      .replace(/\s+/g, ' ')
      .replace(/ ([.,:;’'])/g, '$1')
      .trim()
    const esTitol = l.mida >= MIDA_TITOL && majuscules(text)
    const enganxat = /^(\d{1,2}\/\d{1,2}) (?=\p{Lu})/u.exec(text)
    const seus = esTitol
      ? cercles.filter((c) => Math.abs(c.y - l.y) <= 12).sort((a, b) => a.y - b.y)
      : []
    const cercle = enganxat?.[1] ?? seus.map((c) => c.text.trim()).join(' ')
    if (esTitol && cercle) {
      const dia = diaDelCercle(cercle)
      const titol = enganxat ? text.slice(enganxat[0].length) : text
      peces.push({ tipus: 'titol', y: l.y, mida: l.mida, text: titol })
      if (dia) peces.push({ tipus: 'dia', y: l.y, dia })
      continue
    }
    const data = diaDe(text)
    if (data) {
      peces.push({ tipus: 'dia', y: l.y, dia: data.dia })
      if (data.resta) peces.push({ tipus: 'text', y: l.y, mida: l.mida, text: data.resta })
      continue
    }
    peces.push({ tipus: esTitol ? 'titol' : 'text', y: l.y, mida: l.mida, text })
  }
  return peces
}

// --------------------------------------------------------------------------
// El text de sota: hores, llocs i pobles

const ABREVIATURES: [RegExp, string][] = [
  [/\bSt(?:\. ?| )(?=\p{Lu})/gu, 'Sant '],
  [/\bSta(?:\. ?| )(?=\p{Lu})/gu, 'Santa '],
  [/\bPl(?:\. ?| )(?=\p{L})/gu, 'Plaça '],
  [/\bC(?:\/|\.) ?(?=\p{Lu})/gu, 'Carrèr '],
  [/\bAvda?\.? ?(?=\p{Lu})/gu, 'Avenguda '],
]
// Sense accents i amb les mateixes lletres: les posicions valen per al text original.
const pla = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '')
const desfesAbreviatures = (text: string) =>
  ABREVIATURES.reduce((t, [patro, sencer]) => t.replace(patro, sencer), text)

const HORA = String.raw`(\d{1,2})(?:[:.](\d{2}))? ?h?(?:ores?|s)?\.?`
// «19:00 h.», «17:00 a 21:00 h.», «11.00 a 13.00 / 17.30 a 20.00 h.», «A partir de 17:00h.»,
// «1ª Session 18:00h.».
const COMENCA_AMB_HORA = new RegExp(
  String.raw`^[•*·\-\s]*(?:(?:a partir (?:de|des)|de|d['’]|tàs|a les|\d[ªa] sessi[oó]n?):? )?${HORA}` +
    String.raw`(?: ?(?:a|-|–|fins a?) ?${HORA})?(?: ?/ ?${HORA}(?: ?(?:a|-|–) ?${HORA})?)?[\s,.:–-]*`,
  'i'
)

interface Franja {
  horaInici: string | null
  horaFi: string | null
  resta: string
}

function franja(linia: string): Franja | null {
  const m = COMENCA_AMB_HORA.exec(linia)
  // «8 €» o «20 au aniversari» no són cap hora: hi ha d'haver minuts o una «h».
  if (!m || !/\d[:.]\d\d|\d ?h/i.test(m[0])) return null
  const hora = (h?: string, min = '00') => (h ? horaDe(`${h.padStart(2, '0')}:${min}`) : null)
  const inici = hora(m[1], m[2])
  if (!inici) return null
  // Dues franges («11.00 a 13.00 / 17.30 a 20.00»): fins a la fi de la segona. «10:30 h. -
  // 19:30 h.» són dues sessions, i la segona no és la fi de la primera.
  const sessions = /^\D*[\d:.]+ ?h\.? ?[-–]/i.test(m[0])
  const fi = m[5] ? hora(m[7], m[8]) : sessions ? null : hora(m[3], m[4])
  return { ...netejaHores(inici, fi, true), resta: linia.slice(m[0].length) }
}

const RECINTE =
  /^(?:(?:era |eth )?(?:antiga )?(?:gleisa|iglesia|esglesia|placa|plaza|sala|palai|palau|parc|passeig|passeg|paseo|museu|biblioteca|ludoteca|ajuntament|espaci|espai|escola|auberja|albergue|alberg|rocodrom|carpa|polivalenta?|poliesportiu|casteth|castell|casa|casau|ostau|pont|camping|centre|carrer|carrers|refugi|mercat|zona|teatre|cinema|pista|estadi|audiovisuau|archiu|basse|bassa|estacion|jardi|jardins|porxe|lavader|quiosc)\b)/

// El primer tros del text que és un lloc: «Infantil. Zona esportiva / Zona deportiva. BOSSÒST».
function llocDe(text: string, poble: string | null): string | null {
  const trossos = desfesAbreviatures(text)
    .split(/\n(?=\P{Ll})/u)
    .flatMap((t) => t.replace(/\n/g, ' ').split(/\.(?: |$)|, | \/ | - |[•*+]/))
    .map((t) => t.replace(/[“”"]/g, '').trim())
  const lloc = trossos.find((t) => RECINTE.test(normalitza(t)) && t.length <= 60)
  if (!lloc || !poble) return lloc ?? null
  // «Sala Polivalenta de VIELHA»: el poble va en un camp propi. «Plaça de BAQUEIRA 1500» es
  // queda igual: «Plaça» sola no diu on és.
  const [, abans = '', enllac = ''] =
    new RegExp(`^(.+?)((?:,| de| en| a| -)? | d['’])${pla(poble)}(?: 1500)?$`, 'i').exec(
      pla(lloc)
    ) ?? []
  if (!abans) return lloc
  return abans.includes(' ')
    ? lloc.slice(0, abans.length)
    : `${lloc.slice(0, abans.length)}${enllac}${poble}`
}

interface Entrada extends Franja {
  text: string
}

// Les línies de sota d'un dia → una entrada per hora, amb el text que la segueix.
function entrades(linies: string[]): Entrada[] {
  const resultat: Entrada[] = []
  for (const linia of linies) {
    const f = franja(linia)
    if (f) resultat.push({ ...f, text: f.resta })
    else if (resultat.length) resultat.at(-1)!.text += `\n${linia}`
    else resultat.push({ horaInici: null, horaFi: null, resta: '', text: linia })
  }
  return resultat
}

// --------------------------------------------------------------------------

export function llegeixTorisme(
  pagines: PaginaPdf[],
  avui: string,
  // El poble que hi ha al text («… Matacabòs. LES» → «Les»).
  pobleDe: (text: string) => string | null
): { actes: ActeTorisme[]; dubtes: string[] } {
  const actes: ActeTorisme[] = []
  const dubtes: string[] = []

  for (const [i, { trossos }] of pagines.entries()) {
    const permanent = trossos
      .filter((t) => t.mida >= 13 && /^MUS[EÈ]US( |$)/.test(t.text.trim()))
      .map((t) => t.y)
    const tall = Math.min(...permanent) - 12
    const utils = senseOmbres(trossos).filter(
      (t) =>
        t.text.trim() && t.angle === 0 && t.y < Math.min(tall, PEU) && (i > 0 || t.y > CAPCALERA)
    )
    const mig = meitat(utils)
    llegeixColumna(columna(utils.filter((t) => t.x < mig)), i + 1)
    llegeixColumna(columna(utils.filter((t) => t.x >= mig)), i + 1)
    if (permanent.length) break
  }
  // «Glèisa Era Purificacion» sense poble: el d'un altre acte al mateix lloc.
  for (const a of actes.filter((a) => a.lloc && !a.poble)) {
    const pobles = new Set(actes.filter((b) => b.poble && b.lloc === a.lloc).map((b) => b.poble))
    if (pobles.size === 1) a.poble = [...pobles][0]!
  }
  // «HÈIRA D'ARTESANIA, 7 al 9 d'agost» i, a sota, cada dia amb la seva hora: els dies del
  // capçal, sense hora ni lloc, sobren.
  const capcal = (a: ActeTorisme) =>
    !a.horaInici &&
    !a.lloc &&
    actes.some(
      (b) =>
        b.titol === a.titol &&
        b.dataInici >= a.dataInici &&
        b.dataFi <= a.dataFi &&
        (b.horaInici || b.lloc)
    )
  return { actes: actes.filter((a) => !capcal(a)), dubtes }

  function llegeixColumna(peces: Peca[], pagina: number): void {
    let titol = ''
    for (let i = 0; i < peces.length; i++) {
      const peca = peces[i]!
      if (peca.tipus !== 'dia') continue
      titol = titolDe(peces, i) || titol
      const linies: string[] = []
      for (let j = i + 1; j < peces.length; j++) {
        const p = peces[j]!
        // S'acaba al dia següent o al títol que el precedeix.
        if (p.tipus === 'dia' || esTitolDelDiaSeguent(peces, j)) break
        linies.push(p.text)
      }
      desa(titol, peca.dia, linies, pagina)
    }
  }

  function desa(titol: string, dia: string, linies: string[], pagina: number): void {
    const iniciDesconegut = dia.startsWith('fins ')
    const dates = datesProperes(dia.replace(/^fins /, ''), avui)
    if (!titol || !dates.length) {
      dubtes.push(`«${titol || linies[0] || '?'}» (${dia})`)
      return
    }
    const pobleTitol = pobleDe(titol)
    const trobades = entrades(linies)
    // Una hora sense poble és al de la següent que en digui un o, si no n'hi ha cap més, al de
    // l'anterior.
    const pobles = trobades.map((e) => pobleDe(e.text))
    const ambPoble = trobades.map((e, i) => ({
      ...e,
      poble:
        pobles.slice(i).find(Boolean) ??
        pobleTitol ??
        pobles.slice(0, i).reverse().find(Boolean) ??
        null,
    }))
    // Un acte per poble: les altres hores del mateix poble en són parts («19:00 h. Missa»,
    // «20:00 h. Baixada de torxes»).
    const perPoble = new Map<string | null, typeof ambPoble>()
    for (const e of ambPoble) perPoble.set(e.poble, [...(perPoble.get(e.poble) ?? []), e])
    if (!perPoble.size)
      perPoble.set(pobleTitol, [
        { horaInici: null, horaFi: null, resta: '', text: '', poble: pobleTitol },
      ])
    for (const { dataInici, dataFi } of dates) {
      for (const [poble, seves] of perPoble) {
        const primera = seves.find((e) => e.horaInici) ?? seves[0]!
        actes.push({
          titol,
          dataInici: iniciDesconegut ? (avui < dataFi ? avui : dataFi) : dataInici,
          dataFi,
          iniciDesconegut,
          horaInici: primera.horaInici,
          horaFi: seves.length === 1 ? primera.horaFi : null,
          lloc: seves.map((e) => llocDe(e.text, e.poble)).find(Boolean) ?? null,
          poble,
          pagina,
        })
      }
    }
  }

  // Les línies en majúscules que hi ha just abans del dia. El nom del poble sol és el final de
  // l'acte d'abans.
  function titolDe(peces: Peca[], dia: number): string {
    const parts: string[] = []
    let mida = 0
    for (let j = dia - 1; j >= 0 && parts.length < 4; j--) {
      const p = peces[j]!
      if (p.tipus === 'dia') break
      if (mida && Math.abs(p.mida - mida) > 0.7) break
      if (p.tipus === 'text') {
        // Un subtítol en minúscules va entre el títol i el dia, i té la mateixa mida.
        const sobre = peces[j - 1]
        const subtitol =
          p.mida >= 12.5 && !franja(p.text) && sobre?.tipus === 'titol' && sobre.mida === p.mida
        if (!subtitol) break
      } else if (!esNomesPoble(p.text)) {
        parts.unshift(p.text)
      } else break
      mida = p.mida
    }
    return parts.join(' ').trim()
  }

  function esTitolDelDiaSeguent(peces: Peca[], j: number): boolean {
    const p = peces[j]!
    if (p.tipus !== 'titol' || esNomesPoble(p.text)) return false
    for (let k = j + 1; k < peces.length && k <= j + 4; k++) {
      const q = peces[k]!
      if (q.tipus === 'dia') return true
      if (Math.abs(('mida' in q ? q.mida : p.mida) - p.mida) > 0.7) return false
    }
    return false
  }

  function esNomesPoble(text: string): boolean {
    const poble = pobleDe(text)
    return !!poble && normalitza(text.replace(/[.\s]+$/, '')) === normalitza(poble)
  }
}
