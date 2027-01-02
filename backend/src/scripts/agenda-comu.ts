// Peces comunes de la recollida de l'agenda per comarca: feeds iCal dels
// ajuntaments, noms de poble, i què no és un acte. Els connectors
// d'altres plataformes són a agenda-connectors.ts i els agregadors, a
// agenda-agregadors.ts. Ho lliga tot agenda-recull.ts.

import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores, type Hores } from './hores'
import { fetchAmbReintents } from './xarxa'

export interface EsdevenimentCru extends Hores {
  titol: string
  dataInici: string
  dataFi: string
  municipiCodi: string | null
  lloc: string | null
  font: string
  fontId: string
  fontNom: string
  fontUrl: string
  // La categoria que en diu la font, tal com ve.
  categoria?: string
  // Adreça de la imatge o del PDF, si això és una fitxa que en porta. A la recollida
  // (agenda-recull.ts), els actes són els que hi diu, no la fitxa.
  cartell?: string | null
  // El que diu el text d'una fitxa, per tornar-la a llegir si canvia. Sense, es busca a la seva
  // pàgina (agenda-textos.ts); null és que la font no el dona.
  text?: string | null
  // Si l'acte es repeteix i la font només en dona la propera data: l'últim dia, com a molt.
  repetitFins?: string
}

export interface MunicipiPlone {
  codi: string
  nom: string
  base: string
  // Adreça del feed quan no és la de Plone (p. ex. The Events Calendar).
  ical?: string
  // Hi ha servidors que, al revés, tallen qui diu que és un navegador i no ho és.
  senseNavegador?: boolean
  // El calendari dona les hores en UTC («…Z») i s'han de passar a la d'aquí (Google Calendar).
  horesUtc?: boolean
  // Totes les fitxes tenen la mateixa adreça (Google Calendar): si canvia l'hora o la descripció, s'ha de
  // tornar a llegir.
  ambText?: boolean
}

// Desescapa les entitats HTML dels títols ('&#8211;', '&#039;'…). No hi ha cap
// llibreria d'entitats al backend; n'hi ha prou amb les numèriques i un grapat
// de les nomenades més comunes.
const ENTITATS_NOMENADES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  middot: '·',
  ordm: 'º',
  ordf: 'ª',
  deg: '°',
  euro: '€',
  iexcl: '¡',
  iquest: '¿',
}
// Lletres amb accent («&ograve;», «&Ccedil;»): la lletra més el signe combinat.
const ACCENTS: Record<string, string> = {
  grave: '\u0300',
  acute: '\u0301',
  circ: '\u0302',
  tilde: '\u0303',
  uml: '\u0308',
  cedil: '\u0327',
}
export function decodeEntitats(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (sencer, codi: string) => {
    if (codi[0] === '#') {
      const punt =
        codi[1]?.toLowerCase() === 'x' ? parseInt(codi.slice(2), 16) : parseInt(codi.slice(1), 10)
      return Number.isFinite(punt) ? String.fromCodePoint(punt) : sencer
    }
    const lletra = /^([a-z])(grave|acute|circ|tilde|uml|cedil)$/i.exec(codi)
    if (lletra) {
      return `${lletra[1]}${ACCENTS[(lletra[2] ?? '').toLowerCase()]}`.normalize('NFC')
    }
    return ENTITATS_NOMENADES[codi.toLowerCase()] ?? sencer
  })
}

export function netejaTitol(titol: string): string {
  return decodeEntitats(titol).replace(/\s+/g, ' ').trim()
}

// --------------------------------------------------------------------------
// Mecanisme 1: Plone — feed iCal (RFC 5545 mínim: només els camps que fem
// servir, sense RRULE ni VTIMEZONE).

function desfaFolding(text: string): string[] {
  const linies = text.split(/\r\n|\n|\r/)
  const desfetes: string[] = []
  for (const linia of linies) {
    if ((linia.startsWith(' ') || linia.startsWith('\t')) && desfetes.length > 0) {
      desfetes[desfetes.length - 1] += linia.slice(1)
    } else {
      desfetes.push(linia)
    }
  }
  return desfetes
}

// iCal escapa amb una barra les comes, els punts i coma i els salts de línia.
function textICS(valor: string): string {
  return valor.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')
}

// Algun Plone separa la categoria lletra a lletra («C,i,n,e,m,a»).
function categoriaICS(valor: string): string {
  const net = textICS(valor)
  return netejaTitol(/^.(,.)+$/u.test(net) ? net.replace(/(.),/gu, '$1') : net)
}

function parseICS(text: string): Record<string, string>[] {
  const events: Record<string, string>[] = []
  let actual: Record<string, string> | null = null
  for (const linia of desfaFolding(text)) {
    if (linia === 'BEGIN:VEVENT') {
      actual = {}
      continue
    }
    if (linia === 'END:VEVENT') {
      if (actual) events.push(actual)
      actual = null
      continue
    }
    if (!actual) continue
    const idx = linia.indexOf(':')
    if (idx === -1) continue
    const clau = linia.slice(0, idx).split(';')[0]
    if (!clau) continue
    actual[clau] = linia.slice(idx + 1)
  }
  return events
}

// Els valors de data d'iCal són 'YYYYMMDD' o 'YYYYMMDDTHHMMSS' (amb o sense
// paràmetres de zona horària ja retallats per parseICS).
function dataICSaISO(valor: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(valor)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

// «20261231T225900Z» → «20261231T235900». Les que ja són locals es queden igual.
const FORMAT_UTC = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)\d\dZ$/
function utcALocal(valor: string): string {
  const iso = valor.replace(FORMAT_UTC, '$1-$2-$3 $4:$5:00')
  if (iso === valor) return valor
  return `${diaDesDeUtc(iso)}T${horaDesDeUtc(iso)}00`.replace(/[-:]/g, '')
}

// L'últim dia d'una repetició (`RRULE`): el que diu o, si només diu quantes vegades, el més tard que
// pot ser.
const DIES_PERIODE: Record<string, number> = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }
function fiRepeticio(regla: string, dataInici: string): string | undefined {
  const camp = Object.fromEntries(regla.split(';').map((c) => c.split('=')))
  if (camp.UNTIL) return dataICSaISO(camp.UNTIL) ?? undefined
  const dies = (DIES_PERIODE[camp.FREQ] ?? 0) * Number(camp.INTERVAL ?? 1) * (camp.COUNT - 1)
  if (!dies) return undefined
  return new Date(Date.parse(dataInici) + dies * 86_400_000).toISOString().slice(0, 10)
}

// Plone (o el WAF al davant) rebutja amb 403 les peticions sense un
// User-Agent de navegador.
export const UA_NAVEGADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

export async function baixaPlone(m: MunicipiPlone, font: string): Promise<EsdevenimentCru[]> {
  const url = m.ical ?? `${m.base}/actualitat/agenda/@@event_listing_ical?mode=future`
  const headers: Record<string, string> = m.senseNavegador ? {} : { 'User-Agent': UA_NAVEGADOR }
  const res = await fetchAmbReintents(url, 3, { headers })
  if (!res.ok) throw new Error(`Error ${res.status} baixant l'agenda de ${m.nom}`)
  const text = await res.text()
  // Un calendari privat respon 200 amb la pàgina d'inici de sessió: sense això
  // passaria per un calendari buit.
  if (!text.includes('BEGIN:VCALENDAR')) {
    throw new Error(`L'agenda de ${m.nom} no torna un calendari (potser demana iniciar sessió)`)
  }
  const resultats: EsdevenimentCru[] = []
  for (const vevent of parseICS(text)) {
    if (!vevent.UID || !vevent.SUMMARY || !vevent.DTSTART) continue
    if (m.horesUtc) {
      vevent.DTSTART = utcALocal(vevent.DTSTART)
      if (vevent.DTEND) vevent.DTEND = utcALocal(vevent.DTEND)
    }
    const dataInici = dataICSaISO(vevent.DTSTART)
    let dataFi = dataICSaISO(vevent.DTEND ?? vevent.DTSTART) ?? dataInici
    // En un acte de dia sencer, el DTEND d'iCal és l'endemà de l'últim dia.
    if (dataFi && dataInici && /^\d{8}$/.test(vevent.DTEND ?? '') && dataFi > dataInici) {
      dataFi = new Date(Date.parse(dataFi) - 86_400_000).toISOString().slice(0, 10)
    }
    if (!dataInici || !dataFi) continue
    resultats.push({
      titol: netejaTitol(textICS(vevent.SUMMARY)),
      dataInici,
      dataFi: dataFi < dataInici ? dataInici : dataFi,
      ...netejaHores(horaDe(vevent.DTSTART), horaDe(vevent.DTEND), dataFi <= dataInici),
      municipiCodi: m.codi,
      // LOCATION és opcional (hi ha Plone que no en porten cap).
      lloc: vevent.LOCATION ? netejaTitol(textICS(vevent.LOCATION)) : null,
      font,
      fontId: `plone-${vevent.UID}`,
      fontNom: `Ajuntament de ${m.nom}`,
      fontUrl: vevent.URL ?? m.base,
      ...(vevent.RRULE ? { repetitFins: fiRepeticio(vevent.RRULE, dataInici) } : {}),
      ...(m.ambText ? { text: `${vevent.DTSTART} ${textICS(vevent.DESCRIPTION ?? '')}` } : {}),
      ...(vevent.CATEGORIES ? { categoria: categoriaICS(vevent.CATEGORIES) } : {}),
    })
  }
  return resultats
}

export function normalitza(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const PARTICULES = new Set('a al als amb de del dels el els en i la les o pel pels per'.split(' '))

// «ESGLÉSIA DE SANT LLORENÇ» → «Església de Sant Llorenç». Es queden igual les
// sigles (SSMM) i els números romans del principi (XII).
export function senseMajuscules(text: string, particules = PARTICULES): string {
  if (text !== text.toUpperCase() && !/^\d+\p{Ll}+ [\p{Lu}\P{L}]+$/u.test(text)) return text
  return text.replace(/[\p{L}\p{N}·]+/gu, (mot, posicio: number) => {
    const minuscules = mot.toLowerCase()
    const apostrof = mot.length === 1 && /['’]/.test(text[posicio + 1] ?? '')
    if (posicio > 0 && (apostrof || particules.has(minuscules))) return minuscules
    if (/^[^AEIOUÀÈÉÍÏÒÓÚÜ\d]{2,}$/.test(mot)) return mot
    if (posicio === 0 && /^[IVXLC]+$/.test(mot)) return mot
    return minuscules.charAt(0).toUpperCase() + minuscules.slice(1)
  })
}

// Un nom fet identificador: «Quina del Poliesportiu» → «quina-del-poliesportiu».
export const slug = (s: string) =>
  normalitza(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export function espera(ms: number): Promise<void> {
  return new Promise((resol) => setTimeout(resol, ms))
}

// Una font que no respon queda al log i no atura les altres.
export async function intenta<T>(nom: string, baixa: () => Promise<T>): Promise<T | null> {
  try {
    return await baixa()
  } catch (err) {
    // `fetch` amaga el motiu (certificat, DNS…) a `cause`.
    const { message, cause } = err as Error & { cause?: { code?: string } }
    console.error(`  ✗ ${nom}: ${message}${cause?.code ? ` (${cause.code})` : ''}`)
    return null
  }
}

// --------------------------------------------------------------------------
// Noms de poble que arriben en un camp propi («VENDRELL, EL», «la Selva del
// Camp», «l-aleixar»): es comparen sencers, sense article ni accents.

export function clauPoble(nom: string): string {
  const girat = nom.trim().replace(/^(.*),\s*(l['’]|el|la|els|les)$/i, '$2 $1')
  const senseArticle = girat.replace(/^(?:(?:el|la|els|les|l)[\s-]+|l['’]\s*)/i, '')
  // A les adreces, l'apòstrof és un guió: «l-infant» és «l'Infant».
  return normalitza(senseArticle.replace(/-/g, ' ')).replace(/\b([ld]) /g, '$1')
}

// `pobles`: codi de municipi → noms separats per comes.
export function pobleExacte(pobles: Record<string, string>): (nom: string) => string | null {
  const codis = new Map(
    Object.entries(pobles).flatMap(([codi, noms]) =>
      noms.split(',').map((nom): [string, string] => [clauPoble(nom), codi])
    )
  )
  return (nom) => codis.get(clauPoble(nom)) ?? null
}

// On es fa l'acte: el recinte i, si no és el que dona nom al municipi (el primer de cada llista),
// el poble («Sala Sociau, Gessa»).
export function llocAmbPoble(
  pobles: Record<string, string>
): (recinte: string | null, poble: string | null) => string | null {
  const principals = new Set(Object.values(pobles).map((noms) => clauPoble(noms.split(',')[0]!)))
  return (recinte, poble) => {
    if (!poble || principals.has(clauPoble(poble))) return recinte
    if (!recinte) return poble
    return normalitza(recinte).endsWith(normalitza(poble)) ? recinte : `${recinte}, ${poble}`
  }
}

// Quin poble diu un text lliure («Sala Polivalent, Espui») i de quin municipi és.
export function lectorDePobles(o: {
  // Codi de municipi → noms separats per comes; el primer és el que dona nom al municipi.
  pobles: Record<string, string>
  // Altres maneres de dir un poble, i recintes que només hi ha en un.
  esA?: Record<string, string>
  // Municipis i valls que no són cap poble: no diuen on es fa l'acte.
  noPobles?: string[]
  // Unifica com s'escriuen els noms abans de buscar-los.
  prepara?: (text: string) => string
}) {
  const { pobles: POBLES, esA = {}, noPobles = [], prepara = (text) => text } = o
  const exacte = pobleExacte(POBLES)
  const municipiDe = (poble: string) => exacte(prepara(poble))
  const pla = (text: string) =>
    normalitza(prepara(text).replace(/-/g, ' '))
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  // De més llarg a més curt: «Palau de Noguera» abans que «Noguera». Sense apòstrof, «d'Espui» és
  // «despui».
  const noms = [
    ...Object.values(POBLES).flatMap((llista) => llista.split(',')),
    ...Object.keys(esA),
  ]
    .sort((a, b) => b.length - a.length)
    .map((nom) => ({
      poble: esA[nom] ?? nom,
      patro: new RegExp(` [dl]?${pla(nom)}(?= )`, 'g'),
    }))

  function poblesDins(text: string): Set<string> {
    let resta = ` ${pla(text)} `
    const trobats = new Set<string>()
    for (const { poble, patro } of noms) {
      const abans = resta
      resta = resta.replace(patro, ' ')
      if (resta !== abans) trobats.add(poble)
    }
    return trobats
  }

  return {
    municipiDe,
    // El municipi que diu un text, o null si no en diu cap o en diu més d'un.
    municipiDelText(text: string): string | null {
      const codis = new Set([...poblesDins(text)].map(municipiDe))
      return codis.size === 1 ? [...codis][0]! : null
    },
    // El poble que diu un text. Si també hi surt el municipi («Espui, la Torre de Cabdella»), no
    // compta.
    pobleDe(text: string): string | null {
      const trobats = poblesDins(text)
      for (const nom of noPobles) trobats.delete(nom)
      if (trobats.size > 1)
        for (const llista of Object.values(POBLES)) trobats.delete(llista.split(',')[0]!)
      return trobats.size === 1 ? [...trobats][0]! : null
    },
  }
}

// Un text que comença com un recinte o un espai públic («Local social d'Urtx»).
const RECINTE =
  /^(placa|esglesia|ermita|capella|museu|biblioteca|local|sala|teatre (municipal|casino|principal)|poliesportiu|palau|pista|pavello|casino|rambla|carrer|passeig|parc(?! (de nadal|infantil))|auditori|ajuntament|centre|escola municipal|alberg)\b/
export const esRecinte = (text: string) => RECINTE.test(normalitza(text))

// --------------------------------------------------------------------------
// Què no és un acte: tràmits, serveis i agendes generals (títol sense accents ni
// apòstrofs), i commemoracions de calendari sense lloc.

const NO_ACTE = [
  /^l?agenda\b/,
  /guia de vot/,
  /\bservei de\b/,
  /^inscripcions obertes/,
  /^banca mobil/,
  /^cartellera\b/,
  /^llibret\b/,
  /\bdeixalleria mobil\b/,
  /\broda de premsa\b/,
  // «Avís: …», però no «Avis i nets».
  /^avis(os\b|:)/,
  /^(anunci|anuncio|convocatoria)\b/,
  /\b(vacunacio|subvencio)\b/,
  /^activitats (de |d)?(gener|febrer|marc|abril|maig|juny|juliol|agost|setembre|octubre|novembre|desembre)\b/,
  /^(evento de prueba|evento test)\b/,
  // El sorteig de les botigues, entre qui hi ha comprat: «… de la campanya de Nadal».
  /\b(sorteig|premis)\b.*\bcampanya\b/,
]
const COMMEMORACIO = /^(dia (internacional|mundial|escolar)|aniversari de la mort)/

export function esActe(a: { titol: string; lloc: string | null }): boolean {
  const titol = normalitza(a.titol)
  if (NO_ACTE.some((patro) => patro.test(titol))) return false
  return !(COMMEMORACIO.test(titol) && !a.lloc)
}

// --------------------------------------------------------------------------
// El que es repeteix cada setmana (mercats, quintos) ompliria l'any sencer: només
// se'n desen els propers 90 dies, i cada importació hi afegeix les dates noves. El
// que es repeteix un cop al mes es queda sencer.

const REPETIT = 5
const TERMINI = 90 * 86_400_000

export function limitaRepetits(actes: EsdevenimentCru[], avui: string): EsdevenimentCru[] {
  const dates = new Map<string, number[]>()
  for (const { titol, dataInici } of actes) {
    const clau = normalitza(titol)
    dates.set(clau, [...(dates.get(clau) ?? []), Date.parse(dataInici)])
  }
  for (const d of dates.values()) d.sort((a, b) => a - b)
  // Cinc dates o més en 90 dies, a qualsevol moment de l'any.
  const sovint = (titol: string) =>
    dates
      .get(normalitza(titol))
      ?.some((dia, i, d) => (d[i + REPETIT - 1] ?? Infinity) - dia <= TERMINI)
  const limit = new Date(Date.parse(avui) + TERMINI).toISOString().slice(0, 10)
  return actes.filter((a) => a.dataInici <= limit || !sovint(a.titol))
}
