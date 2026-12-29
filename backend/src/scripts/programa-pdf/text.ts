// Què diu cada línia d'un programa: si és un dia, una hora, un lloc, un títol o només
// informació pràctica.

import { senseMajuscules } from '../agenda-comu'
import { MESOS as NOMS_MESOS } from '../dates-catala'

const SETMANA = 'diumenge dilluns dimarts dimecres dijous divendres dissabte'.split(' ')
const SETMANA_CURTA = 'dg dl dt dc dj dv ds'.split(' ')
const MESOS = NOMS_MESOS.split(' ')
const DIA_SETMANA = `(?:${SETMANA.join('|')})`

// Minúscules, sense accents i amb un sol espai. A diferència de `normalitza`, no treu cap
// caràcter: el que s'hi troba és al mateix lloc a l'original (`pla`), que es talla per allà.
export const net = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`´]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
export const pla = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim()

// Sense els signes que separen les dades d'un acte («18 h · Lloc | Títol»).
export const senseVores = (s: string) =>
  pla(s)
    .replace(/^[\s·|:,.>–—-]+|[\s·|,>–—-]+$/g, '')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim()

export const nomDeMes = (text: string) => MESOS.indexOf(net(text).replace(/ ?20\d\d$/, '')) + 1

// --------------------------------------------------------------------------
// Dies

export interface Dia {
  numeros: number[]
  setmana: number[]
  mesos: (number | null)[]
  rang: boolean
}

const LLIGAMS = new Set(
  "de d l del al a i el els la dia dies nit matinada vigilia - – — / fins ' , .".split(' ')
)
// El que segueix un número que és una hora: « h», «.30 h», «:15», « a 20 h».
const SEGUEIX_HORA =
  /^(?:[.:]\d\d)?\s?h(?:ores)?\b|^:\d\d|^(?:[.:]\d\d)? ?(?:a|-|–) ?(?:les )?\d{1,2}(?:[.:]\d\d)? ?h\b/

// El dia amb què comença un text («Dissabte 12 de desembre», «dj. 31.12», «Del 27 al 30 de
// desembre») i el que ve darrere. null si no comença amb cap.
export function capDia(text: string): { dia: Dia; resta: string } | null {
  const t = net(text)
  const dia: Dia = { numeros: [], setmana: [], mesos: [], rang: false }
  const { numeros, setmana, mesos } = dia
  let fi = 0
  let mes = 0
  let anterior = ''
  for (const trobat of t.matchAll(/[a-z]+|\d+|\S/g)) {
    const [mot] = trobat
    const acaba = trobat.index + mot.length
    const darrere = t.slice(acaba)
    if (/^\d+$/.test(mot)) {
      const n = Number(mot)
      if (/^20\d\d$/.test(mot) && (mes || numeros.length)) {
        fi = acaba
        continue
      }
      // «31.12» i «31/12»: el segon número és el mes.
      const separa = /^[./]$/.test(anterior) && /[./]/.test(t[trobat.index - 1] ?? '')
      if (numeros.length && separa && mesos.at(-1) === null && n >= 1 && n <= 12) {
        mes = n
        mesos[mesos.length - 1] = n
      } else {
        if (n < 1 || n > 31 || SEGUEIX_HORA.test(darrere)) break
        if (numeros.length && ['al', 'a', 'fins'].includes(anterior)) dia.rang = true
        numeros.push(n)
        mesos.push(null)
      }
      fi = acaba
    } else if (
      SETMANA.includes(mot) ||
      (SETMANA_CURTA.includes(mot) && /^\.|^ ?\d/.test(darrere))
    ) {
      setmana.push(Math.max(SETMANA.indexOf(mot), SETMANA_CURTA.indexOf(mot)))
      fi = acaba
    } else if (MESOS.includes(mot)) {
      mes = MESOS.indexOf(mot) + 1
      fi = acaba
      for (let k = mesos.length - 1; k >= 0 && mesos[k] === null; k--) mesos[k] = mes
    } else if (!LLIGAMS.has(mot)) break
    anterior = mot
  }
  if (!numeros.length || (!setmana.length && !mes)) return null
  return {
    dia,
    resta: pla(text)
      .slice(fi)
      .replace(/^[\s.,)]+/, ''),
  }
}

export const sumaDies = (dia: string, n: number) =>
  new Date(Date.parse(dia) + n * 86_400_000).toISOString().slice(0, 10)

// Les dates d'un dia escrit, dins del període del programa. Si el dia de la setmana no hi
// quadra, cap. `mes` és el de la capçalera on penja, si n'hi ha.
export function datesDe(d: Dia, de: string, fins: string, mes: number | null): string[] {
  const periode: string[] = []
  for (let dia = de; dia <= fins; dia = sumaDies(dia, 1)) periode.push(dia)
  const mesDe = (iso: string) => Number(iso.slice(5, 7))
  const dates = d.numeros.map((n, k) => {
    const setmana = d.setmana.length === d.numeros.length ? d.setmana[k] : undefined
    const possibles = periode.filter(
      (iso) =>
        Number(iso.slice(8)) === n &&
        (!d.mesos[k] || mesDe(iso) === d.mesos[k]) &&
        (setmana === undefined || new Date(iso).getUTCDay() === setmana)
    )
    return possibles.length === 1 ? possibles[0] : possibles.find((iso) => mesDe(iso) === mes)
  })
  return dates.every((x) => x !== undefined) ? dates : []
}

// --------------------------------------------------------------------------
// Hores

interface Franja {
  inici: string | null
  fi: string | null
}
export interface Horari extends Franja {
  resta: string
  // Quan cada dia té la seva: «23h divendres i 11h dissabte».
  perDia?: (Franja & { dies: number[] })[]
}

const HORA = String.raw`\d{1,2}(?:[.:,]\d{2})?`
const HORA_H = String.raw`${HORA}(?: ?h(?:ores|\.)?)?(?![\d%€])`
const FRANJA =
  String.raw`(?:a partir de |des de |de |a |d')?(?:les |la |l')?${HORA_H}` +
  String.raw`(?: ?(?:a|-|–|(?:i )?fins a|(?:i )?fins) ?(?:les |la |l')?${HORA_H})?`
const HORARI = new RegExp(
  String.raw`^(?:horari(?: d'entrada)?:? )?(${FRANJA}(?:(?: ?,| i| \/) ?${FRANJA})*(?: ?\| ?${HORA} ?h\b)*)` +
    String.raw`(?: de la (?:tarda|matinada|nit))?(?=$|[\s.,|·:;>/–—-])`
)
const ACABA_AMB_HORA = new RegExp(String.raw`(?:a|-|–|fins) ?(?:les |la |l')?${HORA_H}\s*$`)
const FRANJA_I_DIES = new RegExp(
  String.raw`(?:^| i | )(${FRANJA}(?: i ${FRANJA})*) ?\|? ?` +
    `(${DIA_SETMANA}(?:(?:, | i | - )${DIA_SETMANA})*)`,
  'g'
)
const MOMENT =
  /^(?:nit|mati|tarda|vespre|migdia|tot el dia)(?= ?[|·])|^(?:durant tot el dia|al mati|a la tarda|al vespre|a la nit)(?= ?,)/

function llegeixHora(text: string): string | null {
  const [h = '', m = '00'] = text.split(/[.:,]/)
  if (Number(h) > 24 || Number(m) > 59) return null
  return `${String(Number(h) % 24).padStart(2, '0')}:${m}`
}

function llegeixFranja(text: string): Franja | null {
  const hores = [...text.matchAll(new RegExp(HORA, 'g'))].map(([h]) => llegeixHora(h))
  if (!hores.length || hores.includes(null)) return null
  const fi = hores.length > 1 && ACABA_AMB_HORA.test(text) ? (hores.at(-1) ?? null) : null
  return { inici: hores[0] ?? null, fi }
}

// L'hora amb què comença un text («18.30 h · Lloc», «De 10 a 14 h», «Tot el dia | …») i el que
// ve darrere. null si no comença amb cap.
export function capHora(text: string): Horari | null {
  const t = net(text)
  const original = pla(text)
  const moment = MOMENT.exec(t)
  if (moment) return { inici: null, fi: null, resta: original.slice(moment[0].length) }

  const parts = [...t.matchAll(FRANJA_I_DIES)]
  if (parts.length > 1 && parts[0]?.index === 0 && /\d ?h/.test(t)) {
    const perDia = parts.flatMap(([, franja = '', dies = '']) => {
      const llegida = llegeixFranja(franja)
      const quins = [...dies.matchAll(new RegExp(DIA_SETMANA, 'g'))]
      return llegida ? [{ ...llegida, dies: quins.map(([d]) => SETMANA.indexOf(d)) }] : []
    })
    const ultima = parts.at(-1)!
    return {
      inici: perDia[0]?.inici ?? null,
      fi: perDia[0]?.fi ?? null,
      perDia,
      resta: original.slice(ultima.index + ultima[0].length),
    }
  }

  const horari = HORARI.exec(t)
  if (!horari || !/\d ?h/.test(horari[0])) return null
  const franja = llegeixFranja(horari[1] ?? '')
  return franja && { ...franja, resta: original.slice(horari[0].length) }
}

// --------------------------------------------------------------------------
// Llocs i títols

const LLOC = new RegExp(
  String.raw`^(?:(?:a|al|als|des de|des del|davant|davant de|davant del|entorn|pels|per|sortida de) )?` +
    String.raw`(?:(?:la|el|les|els) |l')?(?:(?:pl|pg|av|avda|pca|ctra)\. ?(?=[a-z])|c\/|` +
    'placa|pca|carrers?|avinguda|avda|passeig|passatge|rambla|raval|parc|pati|jardins?|teatre|' +
    'auditori|sala|salo|casal|casa|centre|biblioteca|museu|pavello|poliesportiu|esglesia|ermita|' +
    'parroquia|capella|escola|institut|mercat|ajuntament|cinema|local|port|platja|pergola|camp|' +
    'pista|estacio|refugi|residencia|hospital|convent|castell|torre|moli|masia|cal |can |ca l|' +
    'ca la |envelat|carpa|ateneu|espai|palau|circol|recinte|gaudi centre|la palma|diversos|nucli|' +
    String.raw`zona|edifici|oficina|cripta|bosc|cova|font|tok'l)(?:\b|(?<=[ .\/]))`
)
// «Mercat de Nadal» o «Casa dels Reis» no són on es fa res, llevat que ho digui la paraula.
const NO_LLOC = /nadal|nadalenc|reis|infantil|artesan|santa llucia|:|\?|!/
const LLOC_SEGUR = /^(?:placa|carrer|teatre|poliesportiu|pavello|sala)/
export function esLloc(text: string): boolean {
  const t = net(text)
  return LLOC.test(t) && (LLOC_SEGUR.test(t) || !NO_LLOC.test(t))
}

// «a la plaça…», «al Centre…»: el que segueix una hora escrita dins d'una frase.
export const comencaAmbOn = (text: string) =>
  /^(?:a la |a l'|a les |als? |a (?=[a-z])|des d|davant|en |entre |dins |pels? )/.test(net(text))

const PRACTIC =
  /^(?:organitz|ho organitz|col.?labor|a carrec|inscripci|cal inscri|preu|entrada|places|\+ ?info|mes info|informaci|adrecat|activitat (?:gratuita|oberta|infantil per)|durada|lloc:|lloc a concretar|consulteu|venda|\d+ ?€|www|http|tel|#)/
export const esPractic = (text: string) => PRACTIC.test(net(text))

export const esHorariComercial = (text: string) =>
  /horari (?:especial|habitual|comercial|d'obertura)|^horaris?:?$|tambe obrim|obertura comercial/.test(
    net(text)
  )

export const enMajuscules = (text: string) =>
  /\p{Lu}{3}/u.test(text) && !/\p{Ll}{2}/u.test(text.replace(/\bi\b|\bde\b|\bh\b/g, ''))

// «Títol | Org.: AMPA», «Títol, a càrrec de…», «Títol 5 €».
const CUA =
  /\s*(?:[|/>] ?(?=\+|\d|catal|castell|organitz)|\borganitza\b|\bcol·labora\b|,? a càrrec d|\+\d+ anys|\d+(?:,\d+)? ?€).*$/i
const senseCua = (text: string) => senseVores(senseVores(text).replace(CUA, ''))

// El que segueix un lloc i ja és l'explicació de l'acte: «Sala Polivalent. Projecció de…».
const EXPLICACIO =
  / > |[,.] (?=(?:Inauguraci|Projecci|Presentaci|Tert|Xerrada|Visita|Sortida|Concert|Taller|Actuaci|Descobreix)\p{Ll}*)/u

export function netejaLloc(text: string): string | null {
  const [nom = ''] = senseCua(text).split(EXPLICACIO)
  const sol = senseVores(nom).replace(/\.$/, '')
  const lloc = (enMajuscules(sol) ? senseMajuscules(sol) : sol).replace(
    /^(?:a la |a les |a l['’]|al |als |a )(?=\p{L})/iu,
    ''
  )
  const net = lloc.charAt(0).toUpperCase() + lloc.slice(1)
  return /^[\p{Lu}\d“«"]/u.test(net) && !esPractic(net) && net.length <= 90 ? net : null
}

export const netejaTitol = (text: string) =>
  senseCua(text)
    .replace(/^[«“"]([^«»“”"]*)[»”"]\.?$/, '$1')
    .replace(/([^.])\.$/, '$1')

const NOMES_DIES = new RegExp(`^(?:(?:de|els|cada|tots els|i|a|al|,|${DIA_SETMANA}s?) ?)+$`)
const TALLAT =
  /(?:^| )(?:un|una|el|la|els|les|l'|d'|de|del|dels|a|al|als|amb|per|en|i|o|que|teu|teva|seu|seva|nostre|nostra|sant|santa)$/i
const quants = (text: string, signe: RegExp) => text.match(signe)?.length ?? 0

// Un títol és una frase sencera: ni un dia, ni una hora, ni un lloc, ni un tros de paràgraf.
export function titolValid(titol: string): boolean {
  const t = net(titol)
  if (!/^[«“"'‘(¡¿#]*[\p{Lu}\d]/u.test(titol) || !/\p{L}{3}/u.test(titol)) return false
  if (titol.length > 140 || /:$/.test(titol) || TALLAT.test(titol)) return false
  if (quants(titol, /[(«]/g) !== quants(titol, /[)»]/g)) return false
  if (NOMES_DIES.test(t) || new RegExp(`${DIA_SETMANA} \\d`).test(t)) return false
  const dia = capDia(titol)
  if (dia && (!dia.resta || /^(?:de |del |d'|dia |dies |fins )/.test(t))) return false
  if (capHora(titol) || /\d ?h\b/.test(titol)) return false
  if (esPractic(titol) || esHorariComercial(titol)) return false
  const nomDeLloc = enMajuscules(titol) || /^(?:pl\.|c\/|av\.|pg\.)/i.test(titol)
  return !(LLOC.test(t) && nomDeLloc && !NO_LLOC.test(t))
}
