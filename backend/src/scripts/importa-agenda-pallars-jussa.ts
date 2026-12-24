// Importa l'agenda del Pallars Jussà cap a la taula `esdeveniments`: la comarcal
// i les dels ajuntaments. Fonts i troballes: document «Fonts d’agenda».
//
//  - Comarcal (pallarsjussa.info, WordPress + EventON, l'enllaça el Consell
//    Comarcal): la REST (`wp/v2/ajde_events`) dona títol, text i categoria de
//    lloc, però cap data; la data i l'hora són al JSON-LD de cada fitxa. La
//    crida AJAX que fem servir a la Val d'Aran aquí respon «Nonce validation
//    failed».
//  - 12 ajuntaments amb Plone: el mateix feed iCal que al Pallars Sobirà.
//  - la Pobla de Segur: iCal de The Events Calendar.
//  - La Torre de Cabdella encara no hi és: la data només surt escrita al text.
//
// Els actes repetits es contrasten i mana la font que dona la informació més
// completa (vegeu agenda-comu.ts). Els comarcals ja desats no es tornen a mirar.
//
// Ús:  npm run importa-agenda-pallars-jussa

import {
  baixaPlone,
  desaContrastat,
  espera,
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
const COMARCAL = 'https://pallarsjussa.info'
// 300 fitxes per data de modificació: en la revisió (24-12-2026), les 80 més
// recents ja en tenien 23 de futures.
const COMARCAL_PAGINES = 3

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
  {
    ...plone('251713', 'la Pobla de Segur', 'https://www.lapobladesegur.cat'),
    ical: 'https://www.lapobladesegur.cat/agenda/?ical=1',
  },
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
  '251713':
    'la Pobla de Segur,Pobla de Segur,Sant Joan de Vinyafrescal,Puimanyons,Montsor,Valldeflors',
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
    "Tremp,Vilamitjana,Palau de Noguera,Suterranya,Aulàs,Puigcercós,Espluga de Serra,Castissent,Gurp,Eroles,Santa Engràcia,Torre de Tamúrcia,Pont d'Orrit,Sapeira,Masos de Tamúrcia,Fígols de Tremp,Claret,Espills,Torogó,Tendrui,Sant Adrià de Tendrui,Escarlà,Tercui,el Castellet,Casterner de les Olles,Puigverd,Claramunt,Epicentre,la Lira",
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

interface FitxaComarcal {
  id: number
  link: string
  title: { rendered: string }
  content: { rendered: string }
  class_list: string[]
}

interface DadesFitxa {
  dataInici: string
  dataFi: string
  horaInici: string | null
  horaFi: string | null
  lloc: string | null
}

// EventON escriu les dates sense zeros ('2027-1-3T18:00+1:00').
function parteix(valor: string | undefined): { data: string; hora: string | null } | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{1,2}):(\d{2}))?/.exec(valor ?? '')
  if (!m) return null
  const [, any = '', mes = '', dia = '', h, min] = m
  return {
    data: `${any}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`,
    hora: h && min ? horaDe(`${h.padStart(2, '0')}:${min}`) : null,
  }
}

async function baixaFitxa(url: string): Promise<DadesFitxa | null> {
  const res = await fetchAmbReintents(url)
  if (!res.ok) return null
  const html = await res.text()
  for (const [, bloc = ''] of html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
  )) {
    if (!bloc.includes('"Event"')) continue
    // El JSON-LD d'EventON no sempre és vàlid (cometes a la descripció): els
    // camps es llegeixen un per un.
    const inici = parteix(/"startDate":\s*"([^"]*)"/.exec(bloc)?.[1])
    if (!inici) continue
    const fi = parteix(/"endDate":\s*"([^"]*)"/.exec(bloc)?.[1]) ?? inici
    const dataFi = fi.data < inici.data ? inici.data : fi.data
    const lloc = /"location":[\s\S]{0,80}?"name":\s*"([^"]+)"/.exec(bloc)?.[1]
    return {
      dataInici: inici.data,
      dataFi,
      ...netejaHores(inici.hora, fi.hora, inici.data === dataFi),
      lloc: lloc ? netejaTitol(lloc) : null,
    }
  }
  return null
}

async function baixaComarcal(coneguts: Set<string>): Promise<EsdevenimentCru[]> {
  const avui = new Date().toISOString().slice(0, 10)
  const resultats: EsdevenimentCru[] = []
  for (let pagina = 1; pagina <= COMARCAL_PAGINES; pagina++) {
    const res = await fetchAmbReintents(
      `${COMARCAL}/wp-json/wp/v2/ajde_events?per_page=100&orderby=modified&order=desc&page=${pagina}&_fields=id,link,title,content,class_list`
    )
    if (!res.ok) throw new Error(`Error ${res.status} baixant el llistat comarcal`)
    const fitxes = (await res.json()) as FitxaComarcal[]
    for (const f of fitxes) {
      const fontId = `evo-${f.id}`
      if (coneguts.has(fontId) || coneguts.has(f.link)) continue
      const categoria = f.class_list
        .filter((c) => c.startsWith('event_location-'))
        .map((c) => c.slice('event_location-'.length))
        .join(' ')
      // L'agenda també anuncia actes d'Àger, que és de la Noguera.
      if (categoria === 'ager') continue
      let dades: DadesFitxa | null = null
      try {
        dades = await baixaFitxa(f.link)
      } catch (err) {
        console.warn(`  · no s'ha pogut llegir ${f.link}: ${(err as Error).message}`)
      }
      await espera(150)
      if (!dades || dades.dataFi < avui) continue
      const titol = netejaTitol(f.title.rendered)
      const text = f.content.rendered.replace(/<[^>]+>/g, '\n')
      const linia = /(?:📍|Lloc:)\s*([^\n📅🕕]{3,80})/u.exec(text)?.[1] ?? ''
      resultats.push({
        ...dades,
        titol,
        municipiCodi: municipiDe(categoria) ?? municipiDe(linia) ?? municipiDe(titol),
        font: FONT_COMARCAL,
        fontId,
        fontNom: 'Agenda Pallars Jussà (pallarsjussa.info)',
        fontUrl: f.link,
      })
    }
  }
  return resultats
}

async function main() {
  console.log("Baixant l'agenda del Pallars Jussà (comarcal + 13 ajuntaments)…")
  const avui = new Date().toISOString().slice(0, 10)
  const municipals: EsdevenimentCru[] = []
  for (const m of MUNICIPIS_ICAL) {
    try {
      const items = (await baixaPlone(m, FONT_MUNICIPAL)).filter((e) => e.dataFi >= avui)
      console.log(`  · ${m.nom}: ${items.length} esdeveniments`)
      municipals.push(...items)
    } catch (err) {
      console.error(`  ✗ ${m.nom}: ${(err as Error).message}`)
    }
  }

  // Només hi passen els d'una transacció ja confirmada.
  const pendents: PendentClassificar[] = []
  const client = await pool.connect()
  try {
    // Dues transaccions: una fallada del comarcal no ha d'esborrar els municipals.
    try {
      await client.query('BEGIN')
      const nous: PendentClassificar[] = []
      let repetits = 0
      for (const ev of municipals) {
        if ((await desaContrastat(client, ev, FONT_COMARCAL, nous)) === 'repetit') repetits++
      }
      await client.query('COMMIT')
      pendents.push(...nous)
      console.log(`  ✓ ${municipals.length} municipals (${repetits} repetits amb la comarcal)`)
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    }

    try {
      const { rows } = await client.query<{ clau: string }>(
        `SELECT font_id AS clau FROM esdeveniments WHERE font = $1
         UNION SELECT url FROM esdeveniments_fonts WHERE url LIKE $2`,
        [FONT_COMARCAL, `${COMARCAL}/%`]
      )
      // La descàrrega va fora de la transacció: triga uns quants minuts.
      const comarcals = await baixaComarcal(new Set(rows.map((r) => r.clau)))
      await client.query('BEGIN')
      const nous: PendentClassificar[] = []
      let repetits = 0
      for (const ev of comarcals) {
        if ((await desaContrastat(client, ev, FONT_MUNICIPAL, nous)) === 'repetit') repetits++
      }
      await client.query('COMMIT')
      pendents.push(...nous)
      const sense = comarcals.filter((e) => !e.municipiCodi).length
      console.log(
        `  ✓ comarcal: ${comarcals.length} nous (${repetits} repetits amb un municipal, ${sense} sense municipi)`
      )
    } catch (err) {
      await client.query('ROLLBACK')
      console.error(`  ✗ Comarcal: ${(err as Error).message}`)
    }
  } finally {
    client.release()
  }
  await avisaPendents('Agenda Pallars Jussà', pendents)
}

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
