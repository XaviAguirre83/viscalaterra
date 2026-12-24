// Importa l'agenda del Pallars Jussà cap a la taula `esdeveniments`: la comarcal,
// les dels ajuntaments i la de la Generalitat. Fonts i troballes: document
// «Fonts d’agenda».
//
//  - Comarcal (pallarsjussa.info, WordPress + EventON, l'enllaça el Consell
//    Comarcal): el calendari (la crida AJAX de la pàgina, amb el seu `nonce`) dona
//    totes les dates d'avui endavant, repeticions incloses; la REST
//    (`wp/v2/ajde_events`), el text i la categoria de lloc. Les dates es llegeixen
//    del marcatge de cada targeta: els camps numèrics del calendari van en hora
//    local o en UTC segons si la data és una repetició. Hi ha targetes sense
//    lloc: el nom surt a la pàgina de la categoria.
//  - 12 ajuntaments amb Plone: el mateix feed iCal que al Pallars Sobirà. A Gavet
//    de la Conca i Sant Esteve de la Sarga demana iniciar sessió.
//  - la Pobla de Segur: REST de The Events Calendar (el seu iCal només porta els
//    6 propers actes).
//  - la Torre de Cabdella: la pàgina d'agenda de l'ajuntament, que ensenya els 5
//    propers actes (a la REST no hi són fins que han passat).
//  - Generalitat (Agenda Cultural de Catalunya, dades obertes): pocs actes, però
//    alguns no surten enlloc més.
//
// Els actes repetits entre fonts es contrasten i mana la que dona la informació
// més completa (vegeu agenda-comu.ts). Un acte comarcal amb diverses dates és una
// fila per data, i les dates noves n'hereten la classificació.
//
// Ús:  npm run importa-agenda-pallars-jussa

import type { PoolClient } from 'pg'
import {
  baixaPlone,
  decodeEntitats,
  desaContrastatEntre,
  netejaTitol,
  normalitza,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import { horaDe, netejaHores } from './hores'
import { avisaPendents, type PendentClassificar } from './notifica-telegram'
import { pool } from '../db'
import { fetchAmbReintents } from './xarxa'

const FONT_MUNICIPAL = 'agenda-pallars-jussa'
const FONT_COMARCAL = 'agenda-pallars-jussa-comarcal'
const FONT_GENERALITAT = 'agenda-pallars-jussa-generalitat'
const FONTS = [FONT_MUNICIPAL, FONT_COMARCAL, FONT_GENERALITAT]
const COMARCAL = 'https://pallarsjussa.info'
const POBLA = 'https://www.lapobladesegur.cat'
const TORRE = 'https://www.torredecapdella.org'
const GENERALITAT = 'https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json'

function plone(codi: string, nom: string, base: string): MunicipiPlone {
  return { codi, nom, base }
}

const MUNICIPIS_ICAL: MunicipiPlone[] = [
  plone('250019', 'Abella de la Conca', 'https://abellaconca.ddl.net'),
  plone('259046', 'Castell de Mur', 'https://www.castellmur.cat'),
  plone('251615', 'Conca de Dalt', 'https://www.concadalt.cat'),
  plone('250984', 'Gavet de la Conca', 'https://gavet.cat'),
  plone('251155', 'Isona i Conca Dellà', 'https://www.isonaiconcadella.cat'),
  plone('251288', 'Llimiana', 'https://www.llimiana.cat'),
  plone('251902', 'Salàs de Pallars', 'https://www.salas.cat'),
  plone('251961', 'Sant Esteve de la Sarga', 'https://www.santesteve.cat'),
  plone('252017', 'Sarroca de Bellera', 'https://sarrocabellera.ddl.net'),
  plone('252022', 'Senterada', 'https://www.senterada.cat'),
  plone('252154', 'Talarn', 'https://www.talarn.cat'),
  plone('252347', 'Tremp', 'https://www.ajuntamentdetremp.cat'),
]

// Pobles (Idescat 2025) i uns quants equipaments que surten sense nom de poble.
// No hi són els noms massa genèrics («Mur», «la Rua», «Castellnou»).
const POBLES: Record<string, string> = {
  '250019': 'Abella de la Conca,Bóixols,Carreu',
  '259046':
    'Castell de Mur,Guàrdia de Noguera,Guàrdia,Cellers,Vilamolat de Mur,Meüll,Collmorter,Santa Llúcia de Mur,Puigmaçana',
  '251615':
    'Conca de Dalt,Aramunt,Pessonada,Sant Martí de Canals,Rivert,Erinyà,Pont de Claverol,Serradell,Sossís,Toralla,Hortoneda,Claverol,Torallola',
  '250984':
    'Gavet de la Conca,Gavet,Sant Salvador de Toló,Sant Serni,Aransís,Sant Miquel de la Vall,Fontsagrada,Sant Martí de Barcedana,Sant Cristòfol de la Vall,Mata-solana,Toló,Perolet,Merea',
  '251155':
    "Isona,Conca Dellà,Figuerola d'Orcau,Conques,Sant Romà d'Abella,Biscarri,Basturs,Benavent de la Conca,Orcau,Siall,Llordà,Covet,Gramenet,Montadó,Ermita de la Posa",
  '251713': 'la Pobla de Segur,Pobla de Segur,Sant Joan de Vinyafrescal,Puimanyons,Montsor',
  '252271':
    'Torre de Cabdella,Torre de Capdella,Vall Fosca,Pobleta de Bellveí,Plana de Mont-ros,Espui,Mont-ros,Central de Capdella,Guiró,Aguiró,Pobellà,Cabdella,Capdella,Paüls de Flamisell,Obeix,Astell,Molinos,Beranui,Antist,Aiguabella,Castell-estaó,Envall,Estavill',
  '251288': 'Llimiana',
  '251902': 'Salàs de Pallars,Salàs,Sensui',
  '251961':
    "Sant Esteve de la Sarga,Alzina,Moror,Alsamora,Estorm,Castellnou de Montsec,Beniure,la Clua,Mont-rebei,Torre d'Amargós",
  '252017':
    "Sarroca de Bellera,les Esglésies,Sentís,Buira,Erdo,Xerallo,Manyanet,Vilella,Castellnou d'Avellanos,Avellanos,Benés,el Mesull,la Mola d'Amunt,Vilancòs,Santa Coloma d'Erdo,la Bastida de Bellera",
  '252022': 'Senterada,Reguard,Cérvoles,Lluçà,Naens,Puigcerver,Burguet,Cadolla,Larén',
  '252154': 'Talarn,Central Fecsa-Nerets',
  '252347':
    "Tremp,Vilamitjana,Palau de Noguera,Suterranya,Aulàs,Puigcercós,Espluga de Serra,Castissent,Gurp,Eroles,Santa Engràcia,Torre de Tamúrcia,Pont d'Orrit,Sapeira,Masos de Tamúrcia,Fígols de Tremp,Claret,Espills,Torogó,Tendrui,Sant Adrià de Tendrui,Escarlà,Tercui,el Castellet,Casterner de les Olles,Puigverd,Claramunt,Epicentre,la Lira,Valldeflors,Adoberies",
}

// Els guions compten com a espais (les categories de lloc són «salas-de-pallars»).
const pla = (text: string) => normalitza(text.replace(/-/g, ' '))

// Del nom més llarg al més curt, perquè «Santa Llúcia de Mur» o «Palau de
// Noguera» guanyin als noms que porten a dins.
const NOMS = Object.entries(POBLES)
  .flatMap(([codi, noms]) => noms.split(',').map((nom) => ({ codi, nom: pla(nom) })))
  .sort((a, b) => b.nom.length - a.nom.length)

// Municipi que surt al text, o null si no n'hi ha cap o n'hi ha més d'un.
function municipiDe(text: string): string | null {
  let resta = ` ${pla(text).replace(/[^a-z0-9]+/g, ' ')} `
  const codis = new Set<string>()
  for (const { codi, nom } of NOMS) {
    // «d?»: les categories enganxen l'article («antigues-escoles-despui»).
    const patro = new RegExp(` d?${nom.replace(/[^a-z0-9]+/g, ' ')}(?= )`, 'g')
    if (!patro.test(resta)) continue
    codis.add(codi)
    resta = resta.replace(patro, ' ')
  }
  return codis.size === 1 ? [...codis].join() : null
}

async function baixaText(url: string, init?: RequestInit): Promise<string> {
  const res = await fetchAmbReintents(url, 3, init)
  if (!res.ok) throw new Error(`Error ${res.status} baixant ${url}`)
  return res.text()
}

// --------------------------------------------------------------------------
// Comarcal (EventON)

interface ActeCalendari {
  event_id: number
  ri?: number | string
  event_title: string
  month_long?: boolean
  year_long?: boolean
  event_pmv?: Record<string, string[]>
}

interface FitxaComarcal {
  id: number
  link: string
  content: { rendered: string }
  class_list: string[]
}

// EventON escriu les dates sense zeros ('2027-1-3T18:00+1:00').
function parteix(valor: string | null): { data: string; hora: string | null } | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{1,2}):(\d{2}))?/.exec(valor ?? '')
  if (!m) return null
  const [, any = '', mes = '', dia = '', h, min] = m
  return {
    data: `${any}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`,
    hora: h && min ? horaDe(`${h.padStart(2, '0')}:${min}`) : null,
  }
}

// Un valor del marcatge d'una targeta del calendari.
function atribut(targeta: string, patro: RegExp): string | null {
  const valor = patro.exec(targeta)?.[1]
  return valor ? netejaTitol(valor) : null
}

// Totes les dates d'avui endavant: la llista i la targeta («id_repetició») de cadascuna.
async function baixaCalendari(): Promise<{
  actes: ActeCalendari[]
  targetes: Map<string, string>
}> {
  const pagina = await baixaText(`${COMARCAL}/esdeveniments/`)
  const calId = /<div id='(evcal_calendar_\d+)'/.exec(pagina)?.[1]
  const global = /id='evo_global_data' data-d='([^']*)'/.exec(pagina)?.[1]
  const sc = /class='evo_cal_data'\s+data-sc='([^']*)'/.exec(pagina)?.[1]
  const nonce = /"n":"([0-9a-f]+)"/.exec(pagina)?.[1]
  if (!calId || !global || !sc || !nonce) {
    throw new Error("No s'ha trobat la configuració del calendari (ha canviat la pàgina?)")
  }
  const ara = Math.floor(Date.now() / 1000)
  const opcions: Record<string, unknown> = {
    ...(JSON.parse(decodeEntitats(sc)) as Record<string, unknown>),
    focus_start_date_range: ara - 86_400,
    focus_end_date_range: ara + 400 * 86_400,
  }
  const cos = new URLSearchParams({
    action: 'eventon_init_load',
    global: decodeEntitats(global),
    nonce,
  })
  // Camp per camp: com a text sencer el plugin ignora el rang i torna el mes en curs.
  for (const [clau, valor] of Object.entries(opcions)) {
    cos.append(`cals[${calId}][sc][${clau}]`, String(valor))
  }
  const resposta = await baixaText(`${COMARCAL}/wp-admin/admin-ajax.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cos.toString(),
  })
  const calendari = (
    JSON.parse(resposta) as { cals?: Record<string, { json?: ActeCalendari[]; html?: string }> }
  ).cals?.[calId]
  if (!calendari?.json || calendari.html === undefined) {
    throw new Error(`Resposta inesperada del calendari: ${resposta.slice(0, 100)}`)
  }
  const targetes = new Map<string, string>()
  for (const tros of calendari.html.split(/(?=id="event_\d+_\d+")/)) {
    const clau = /^id="event_(\d+_\d+)"/.exec(tros)?.[1]
    if (clau) targetes.set(clau, tros)
  }
  return { actes: calendari.json, targetes }
}

// El nom d'una categoria de lloc és al títol de la seva pàgina:
// «Les Adoberies – Propostes per descobrir el Jussà».
async function nomDeLloc(categoria: string): Promise<string | null> {
  try {
    const pagina = await baixaText(`${COMARCAL}/event-location/${categoria}/`)
    const titol = netejaTitol(/<title>([\s\S]*?)<\/title>/.exec(pagina)?.[1] ?? '')
    return titol.split(' – ').slice(0, -1).join(' – ') || null
  } catch (err) {
    console.warn(`  · sense nom de lloc per a ${categoria}: ${(err as Error).message}`)
    return null
  }
}

async function baixaComarcal(avui: string): Promise<EsdevenimentCru[]> {
  const { actes, targetes } = await baixaCalendari()
  const ids = [...new Set(actes.map((a) => a.event_id))]
  const fitxes = new Map<number, FitxaComarcal>()
  for (let i = 0; i < ids.length; i += 100) {
    const url = `${COMARCAL}/wp-json/wp/v2/ajde_events?per_page=100&include=${ids.slice(i, i + 100).join()}&_fields=id,link,content,class_list`
    for (const f of JSON.parse(await baixaText(url)) as FitxaComarcal[]) fitxes.set(f.id, f)
  }

  const noms = new Map<string, string | null>()
  const resultats: EsdevenimentCru[] = []
  for (const acte of actes) {
    const ri = Number(acte.ri ?? 0)
    const targeta = targetes.get(`${acte.event_id}_${ri}`) ?? ''
    const titol = netejaTitol(acte.event_title)
    const inici = parteix(atribut(targeta, /itemprop='startDate' content="([^"]*)"/))
    if (!inici) {
      console.warn(`  · sense data, no es desa: ${titol}`)
      continue
    }
    const fi = parteix(atribut(targeta, /itemprop='endDate' content="([^"]*)"/)) ?? inici
    const dataFi = fi.data < inici.data ? inici.data : fi.data
    if (dataFi < avui) continue

    const fitxa = fitxes.get(acte.event_id)
    const categories = (fitxa?.class_list ?? [])
      .filter((c) => c.startsWith('event_location-'))
      .map((c) => c.slice('event_location-'.length))
    const categoria = categories.join(' ')
    // L'agenda també anuncia actes d'Àger, que és de la Noguera.
    if (categoria === 'ager') continue
    const text = fitxa?.content.rendered.replace(/<[^>]+>/g, '\n') ?? ''
    const linia = /(?:📍|Lloc:)\s*([^\n📅🕕]{3,80})/u.exec(text)?.[1] ?? ''
    const adreca = atribut(targeta, /data-location_address="([^"]*)"/) ?? ''
    let lloc = atribut(targeta, /data-location_name="([^"]*)"/)
    const [primera] = categories
    if (!lloc && primera) {
      if (!noms.has(primera)) noms.set(primera, await nomDeLloc(primera))
      lloc = noms.get(primera) ?? null
    }
    const totElDia = acte.month_long || acte.year_long
    const senseFi = totElDia || acte.event_pmv?.evo_hide_endtime?.[0] === 'yes'
    resultats.push({
      titol,
      dataInici: inici.data,
      dataFi,
      ...netejaHores(totElDia ? null : inici.hora, senseFi ? null : fi.hora, inici.data === dataFi),
      lloc,
      municipiCodi:
        municipiDe(categoria) ?? municipiDe(linia) ?? municipiDe(titol) ?? municipiDe(adreca),
      font: FONT_COMARCAL,
      fontId: ri > 0 ? `evo-${acte.event_id}-${ri}` : `evo-${acte.event_id}`,
      fontNom: 'Agenda Pallars Jussà (pallarsjussa.info)',
      fontUrl:
        atribut(targeta, /itemprop='url'\s+href='([^']*)'/) ??
        fitxa?.link ??
        `${COMARCAL}/esdeveniments/`,
    })
  }
  return resultats
}

// --------------------------------------------------------------------------
// La Pobla de Segur (The Events Calendar)

interface ActePobla {
  id: number
  title: string
  url: string
  start_date: string
  end_date: string
  all_day: boolean
  venue: { venue?: string } | []
}

async function baixaPobla(avui: string): Promise<EsdevenimentCru[]> {
  const resultats: EsdevenimentCru[] = []
  let url: string | undefined =
    `${POBLA}/wp-json/tribe/events/v1/events?per_page=50&ends_after=${avui}`
  while (url) {
    const dades = JSON.parse(await baixaText(url)) as {
      events: ActePobla[]
      next_rest_url?: string
    }
    for (const a of dades.events) {
      const dataInici = a.start_date.slice(0, 10)
      const dataFi = a.end_date.slice(0, 10)
      resultats.push({
        titol: netejaTitol(a.title),
        dataInici,
        dataFi,
        ...netejaHores(
          a.all_day ? null : horaDe(a.start_date),
          a.all_day ? null : horaDe(a.end_date),
          dataInici === dataFi
        ),
        lloc: !Array.isArray(a.venue) && a.venue.venue ? netejaTitol(a.venue.venue) : null,
        municipiCodi: '251713',
        font: FONT_MUNICIPAL,
        fontId: `tec-${a.id}`,
        fontNom: 'Ajuntament de la Pobla de Segur',
        fontUrl: a.url,
      })
    }
    url = dades.next_rest_url
  }
  return resultats
}

// --------------------------------------------------------------------------
// La Torre de Cabdella: els actes futurs són entrades programades de WordPress
// (la data de l'acte és la de l'entrada).

const MESOS = ['gen', 'feb', 'mar', 'abr', 'mai', 'jun', 'jul', 'ag', 'set', 'oct', 'nov', 'des']

// '3 gen. 2027' → '2027-01-03'.
function dataCatalana(valor: string): string | null {
  const m = /(\d{1,2})\s+([a-zç]+)\.?\s+(\d{4})/i.exec(valor)
  if (!m) return null
  const [, dia = '', nomMes = '', any = ''] = m
  const mes = MESOS.findIndex((prefix) => normalitza(nomMes).startsWith(prefix)) + 1
  return mes ? `${any}-${String(mes).padStart(2, '0')}-${dia.padStart(2, '0')}` : null
}

async function baixaTorre(): Promise<EsdevenimentCru[]> {
  const pagina = await baixaText(`${TORRE}/actualitat/agenda/`)
  const resultats: EsdevenimentCru[] = []
  for (const [, id = '', article = ''] of pagina.matchAll(
    /<article class="post-(\d+) esdeveniment[^"]*">([\s\S]*?)<\/article>/g
  )) {
    const dins = (etiqueta: string) => {
      const patro = new RegExp(`<${etiqueta}>([\\s\\S]*?)</${etiqueta}>`)
      return netejaTitol((patro.exec(article)?.[1] ?? '').replace(/<[^>]+>/g, ' '))
    }
    const data = dataCatalana(dins('h6'))
    const titol = dins('h2')
    if (!data || !titol) continue
    // L'hora només surt al resum: «Diumenge 3 de gener, a les 18 h, a…».
    const hora = /\ba les (\d{1,2})(?:[.:](\d{2}))?\s*h/i.exec(dins('p'))
    resultats.push({
      titol,
      dataInici: data,
      dataFi: data,
      horaInici: hora ? horaDe(`${(hora[1] ?? '').padStart(2, '0')}:${hora[2] ?? '00'}`) : null,
      horaFi: null,
      lloc: null,
      municipiCodi: '252271',
      font: FONT_MUNICIPAL,
      fontId: `torre-${id}`,
      fontNom: 'Ajuntament de la Torre de Cabdella',
      fontUrl: `${TORRE}/?post_type=esdeveniment&p=${id}`,
    })
  }
  if (resultats.length === 0) {
    console.warn('  · la Torre de Cabdella: cap acte a la pàgina d’agenda (ha canviat?)')
  }
  return resultats
}

// --------------------------------------------------------------------------
// Generalitat (Agenda Cultural de Catalunya)

interface ActeGeneralitat {
  codi: string
  denominaci: string
  data_inici: string
  data_fi: string
  horari?: string
  espai?: string
  comarca_i_municipi: string
}

// `horari` és text lliure: només val quan és una sola hora («20 h»).
function horaGeneralitat(horari = ''): string | null {
  const m = /^\s*(?:a (?:partir de )?les )?(\d{1,2})(?:[.:](\d{2}))?\s*h\.?(?:\s+durada.*)?$/i.exec(
    horari
  )
  return m ? horaDe(`${(m[1] ?? '').padStart(2, '0')}:${m[2] ?? '00'}`) : null
}

async function baixaGeneralitat(avui: string): Promise<EsdevenimentCru[]> {
  const consulta = new URLSearchParams({
    $where: `data_fi >= '${avui}' AND comarca_i_municipi like '%/pallars-jussa/%'`,
    $limit: '500',
  })
  const actes = JSON.parse(await baixaText(`${GENERALITAT}?${consulta}`)) as ActeGeneralitat[]
  return actes.map((a) => {
    const lloc = a.espai ? netejaTitol(a.espai) : null
    return {
      titol: netejaTitol(a.denominaci),
      dataInici: a.data_inici.slice(0, 10),
      dataFi: a.data_fi.slice(0, 10),
      horaInici: horaGeneralitat(a.horari),
      horaFi: null,
      lloc,
      municipiCodi:
        municipiDe(a.comarca_i_municipi.split('/').pop() ?? '') ?? municipiDe(lloc ?? ''),
      font: FONT_GENERALITAT,
      fontId: `gencat-${a.codi}`,
      fontNom: 'Agenda Cultural de Catalunya (Generalitat)',
      fontUrl: `https://agenda.cultura.gencat.cat/ca/activitat.html/${a.codi}`,
    }
  })
}

// --------------------------------------------------------------------------

// Una font que no respon queda al log i no atura les altres.
async function intenta(
  nom: string,
  baixa: () => Promise<EsdevenimentCru[]>
): Promise<EsdevenimentCru[] | null> {
  try {
    return await baixa()
  } catch (err) {
    console.error(`  ✗ ${nom}: ${(err as Error).message}`)
    return null
  }
}

// Cada font es contrasta amb les altres i es desa en una transacció pròpia.
async function desaFont(
  client: PoolClient,
  font: string,
  actes: EsdevenimentCru[],
  pendents: PendentClassificar[]
): Promise<void> {
  try {
    await client.query('BEGIN')
    // Només s'avisa dels d'una transacció ja confirmada.
    const nous: PendentClassificar[] = []
    const altres = FONTS.filter((f) => f !== font)
    let repetits = 0
    for (const ev of actes) {
      if ((await desaContrastatEntre(client, ev, altres, nous)) === 'repetit') repetits++
    }
    await client.query('COMMIT')
    pendents.push(...nous)
    const sense = actes.filter((e) => !e.municipiCodi).length
    console.log(
      `  ✓ ${font}: ${actes.length} actes (${repetits} repetits amb una altra font, ${sense} sense municipi)`
    )
  } catch (err) {
    await client.query('ROLLBACK')
    // No haver pogut desar sí que és una fallada de la tasca.
    process.exitCode = 1
    console.error(`  ✗ ${font}: ${(err as Error).message}`)
  }
}

async function main() {
  console.log("Baixant l'agenda del Pallars Jussà…")
  const avui = new Date().toISOString().slice(0, 10)
  const vigents = (actes: EsdevenimentCru[]) => actes.filter((e) => e.dataFi >= avui)

  // Les descàrregues van fora de les transaccions.
  const ajuntaments: [string, () => Promise<EsdevenimentCru[]>][] = [
    ...MUNICIPIS_ICAL.map((m): [string, () => Promise<EsdevenimentCru[]>] => [
      m.nom,
      () => baixaPlone(m, FONT_MUNICIPAL),
    ]),
    ['la Pobla de Segur', () => baixaPobla(avui)],
    ['la Torre de Cabdella', baixaTorre],
  ]
  const municipals: EsdevenimentCru[] = []
  for (const [nom, baixa] of ajuntaments) {
    const actes = await intenta(nom, baixa)
    if (!actes) continue
    console.log(`  · ${nom}: ${vigents(actes).length} actes`)
    municipals.push(...vigents(actes))
  }
  const comarcals = (await intenta('Comarcal', () => baixaComarcal(avui))) ?? []
  const generalitat = vigents((await intenta('Generalitat', () => baixaGeneralitat(avui))) ?? [])

  const pendents: PendentClassificar[] = []
  const client = await pool.connect()
  try {
    await desaFont(client, FONT_MUNICIPAL, municipals, pendents)
    await desaFont(client, FONT_COMARCAL, comarcals, pendents)
    await desaFont(client, FONT_GENERALITAT, generalitat, pendents)

    // Una data nova d'un acte comarcal ja classificat (també a mà) n'hereta les
    // etiquetes i no es torna a avisar.
    const { rows: hereus } = await client.query<{ id: number }>(
      `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
       SELECT DISTINCT e.id, s.subtema_codi
       FROM esdeveniments e
       JOIN esdeveniments o
         ON o.font = e.font AND split_part(o.font_id, '-', 2) = split_part(e.font_id, '-', 2)
       JOIN esdeveniments_subtemes s ON s.esdeveniment_id = o.id
       WHERE e.font = $1
         AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes x WHERE x.esdeveniment_id = e.id)
       ON CONFLICT DO NOTHING
       RETURNING esdeveniment_id AS id`,
      [FONT_COMARCAL]
    )
    const heretats = new Set(hereus.map((h) => h.id))
    await avisaPendents(
      'Agenda Pallars Jussà',
      pendents.filter((p) => !heretats.has(p.id))
    )
  } finally {
    client.release()
  }
}

main()
  .then(() => pool.end())
  .then(() => process.exit())
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
