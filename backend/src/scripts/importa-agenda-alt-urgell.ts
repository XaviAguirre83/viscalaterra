// Importa l'agenda de l'Alt Urgell cap a la taula `esdeveniments`. Fonts i
// troballes: document «Fonts d’agenda».
//
//  - la Seu d'Urgell (laseu.cat, WordPress): la REST (`wp/v2/event`) llista els
//    actes; la data, l'hora i la sala són a la fitxa. Un post per data.
//  - RàdioSeu (radioseu.cat/agenda): llistat paginat; cada fitxa porta un
//    JSON-LD amb inici i fi (data i hora) i l'adreça. La més completa.
//  - Consell Comarcal (alturgell.cat/agenda, Drupal): llistat HTML amb inici i
//    fi, sense lloc (el poble surt al títol). Barreja serveis i tràmits.
//  - pirineja.cat: arriba fora de la Seu. La data de la capçalera és la de FI;
//    l'inici d'un acte de diversos dies surt al resum.
//  - 16 ajuntaments amb Plone: el mateix feed iCal que al Pallars. Cabó demana
//    iniciar sessió i Oliana no té calendari.
//
// Un mateix acte surt a diverses fonts: mana la que en dona la informació més
// completa i les altres queden com a citació (criteri d'agenda-comu.ts). Com que
// aquí hi ha cinc fonts i a la Seu coincideixen molts actes el mateix dia,
// l'aparellament és propi i més estricte que el comú.
//
// Ús:  npm run importa-agenda-alt-urgell

import type { PoolClient } from 'pg'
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

const FONT_MUNICIPAL = 'agenda-alt-urgell'
const FONT_COMARCAL = 'agenda-alt-urgell-comarcal'
const FONTS = [FONT_MUNICIPAL, FONT_COMARCAL]

const LASEU = 'https://laseu.cat'
const RADIOSEU = 'https://www.radioseu.cat'
const CONSELL = 'https://www.alturgell.cat'
const PIRINEJA = 'https://www.pirineja.cat'
const SEU = '252038'

// Algunes d'aquestes webs rebutgen les peticions sense User-Agent de navegador.
const INIT = {
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  },
}

// L'inici d'alguns actes de pirineja («Fins el 31 de gener») no se sap.
type Acte = EsdevenimentCru & { iniciDesconegut?: boolean }

async function baixa(url: string): Promise<string> {
  const res = await fetchAmbReintents(url, 3, INIT)
  if (!res.ok) throw new Error(`Error ${res.status} baixant ${url}`)
  return res.text()
}

// Una fitxa que falla no ha de fer perdre la resta de la font.
async function baixaFitxa(url: string): Promise<string | null> {
  try {
    return await baixa(url)
  } catch (err) {
    console.warn(`  · no s'ha pogut llegir ${url}: ${(err as Error).message}`)
    return null
  } finally {
    await espera(150)
  }
}

const textPla = (html: string) =>
  netejaTitol(html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' '))

const isoMenys = (dies: number) => new Date(Date.now() - dies * 86_400_000).toISOString()

// --------------------------------------------------------------------------
// Municipi

// Pobles (nomenclàtor) i recintes de la Seu. No hi són els noms que també són
// paraules o cognoms corrents («Bar», «Cava», «Tost», «els Castells», «Sant Pere»).
const POBLES: Record<string, string> = {
  '250058': 'Alàs i Cerc,Alàs,Artedó,la Bastida d’Hortons,Cerc,Vilanova de Banat,Torres d’Alàs',
  '250328': 'Arsèguel,el Pont d’Arsèguel',
  '250447':
    'Bassella,Ogern,Altès,Aguilar de Bassella,la Clua d’Aguilar,Mirambell,Castellnou de Bassella,Sarinyana',
  '250616': 'Cabó,el Pujal de Cabó,el Vilar de Cabó',
  '250714': 'Ansovell,el Querforadat',
  '250772': 'Coll de Nargó,Gavarra,les Masies de Nargó,Sallent de Nargó,Montanissell,Valldarques',
  '250886': 'Estamariu',
  '259084': 'Fígols i Alinyà,Fígols,Alinyà,l’Alzina d’Alinyà,Perles,Canelles',
  '259101': 'Josa i Tuixén,Tuixén,Tuixent,Josa de Cadí',
  '251403':
    'Montferrer i Castellbò,Montferrer,Castellbò,Aravell,el Balcó del Pirineu,Bellestar,Vilamitjana del Cantó,Guils del Cantó,Santa Creu de Castellbò,Albet,Pallerols del Cantó,Cassovall,Turbiàs,Cercèdol,Solanell,Avellanet,Canturri,Carmeniu,Vila-rubla,Sendes,Aeroport de la Seu,Aeroport de la Seu d’Urgell,Sant Joan de l’Erm',
  '251497': 'Oliana,les Anoves',
  '251556': 'Organyà',
  '251654': 'Peramola,Tragó de Segre,Nuncarga,Cortiuda,Castell-llebre',
  '250306': 'el Pont de Bar,Aristot,Toloriu,Castellnou de Carcolze,Ardaix,els Banys de Sant Vicenç',
  '251850':
    'Ribera d’Urgellet,el Pla de Sant Tirs,Adrall,Arfa,la Parròquia d’Hortó,Castellar de Tost,Montan de Tost,les Bordes d’Arfa,Torà de Tost,els Hostalets de Tost,Sant Pere de Codinet,la Coma de Nabiners,Gramós,Nabiners,Sauvanyà',
  '252038':
    'la Seu d’Urgell,Seu d’Urgell,la Seu,Castellciutat,Sala Sant Domènec,La Salle,Teatre Guiu,Sala de festes Guiu,Sala Immaculada,Sala l’Única,Sala Única,Sala de Teatre l’Única,Biblioteca Sant Agustí,Biblioteca Pública Sant Agustí,Espai Ermengol,les Monges,El Refugi,Catedral de Santa Maria,Carrer dels Canonges,Ateneu Popular de l’Alt Urgell,l’Escorxador,Passeig Joan Brudieu,plaça dels Oms,Parc del Cadí,Parc Olímpic del Segre',
  '252398':
    'les Valls de Valira,Valls de Valira,Anserall,Bescaran,Os de Civís,Civís,Calbinyà,Argolell,Sant Joan Fumat,Sant Joan Fuma,Arcavell,Asnurri,Arduix,la Farga de Moles',
  '259062':
    'les Valls d’Aguilar,Valls d’Aguilar,Noves de Segre,Taús,Argestues,Bellpui,la Guàrdia d’Ares,Espaén,Castellàs,Miravall,Berén,Biscarbó,Trejuvell',
  '259097':
    'la Vansa i Fórnols,la Vansa,Fórnols,Cornellana,Ossera,Sorribes,Adraén,Sisquer,Colldarnat,Padrinàs,Montargull',
}

const pla = (text: string) => normalitza(text.replace(/-/g, ' '))

// Del nom més llarg al més curt, perquè «Aguilar de Bassella» o «Aeroport de la
// Seu» guanyin als noms que porten a dins.
const NOMS = Object.entries(POBLES)
  .flatMap(([codi, noms]) =>
    noms.split(',').map((nom) => ({ codi, nom: pla(nom).replace(/[^a-z0-9]+/g, ' ') }))
  )
  .sort((a, b) => b.nom.length - a.nom.length)

// Municipi que surt al text; si n'hi ha més d'un, el darrer (als títols el lloc
// va al final: «Les menjadores d'Estamariu… de la Seu d'Urgell»).
function municipiDe(text: string): string | null {
  let resta = ` ${pla(text).replace(/[^a-z0-9]+/g, ' ')} `
  let darrer: { codi: string; posicio: number } | null = null
  for (const { codi, nom } of NOMS) {
    const patro = new RegExp(` d?${nom}(?= )`, 'g')
    for (const m of resta.matchAll(patro)) {
      if (!darrer || m.index > darrer.posicio) darrer = { codi, posicio: m.index }
    }
    // Es tapa sense moure la resta de lloc.
    resta = resta.replace(patro, (tros) => ' '.repeat(tros.length))
  }
  return darrer?.codi ?? null
}

// --------------------------------------------------------------------------
// Fonts

interface PostLaSeu {
  id: number
  link: string
  title: { rendered: string }
}

async function baixaLaSeu(avui: string): Promise<Acte[]> {
  const des = isoMenys(365).slice(0, 19)
  const posts: PostLaSeu[] = []
  for (let pagina = 1; ; pagina++) {
    const res = await fetchAmbReintents(
      `${LASEU}/wp-json/wp/v2/event?per_page=100&page=${pagina}&after=${des}&_fields=id,link,title`,
      3,
      INIT
    )
    if (!res.ok) throw new Error(`Error ${res.status} baixant el llistat de laseu.cat`)
    posts.push(...((await res.json()) as PostLaSeu[]))
    if (pagina >= Number(res.headers.get('x-wp-totalpages') ?? 1)) break
  }
  const resultats: Acte[] = []
  for (const post of posts) {
    const html = await baixaFitxa(post.link)
    if (!html) continue
    const camp = (nom: string) =>
      new RegExp(
        `townblock-acf-field--field-${nom}[\\s\\S]*?townblock-acf-field__value">([\\s\\S]*?)</span>`
      ).exec(html)?.[1]
    const m = /(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}:\d{2}))?/.exec(camp('start_date') ?? '')
    if (!m) continue
    const data = `${m[3]}-${m[2]}-${m[1]}`
    if (data < avui) continue
    const titol = netejaTitol(post.title.rendered)
    const lloc = textPla(camp('location') ?? '') || null
    resultats.push({
      titol,
      dataInici: data,
      dataFi: data,
      ...netejaHores(horaDe(m[4]), null, true),
      municipiCodi: municipiDe(lloc ?? '') ?? municipiDe(titol) ?? SEU,
      lloc,
      font: FONT_MUNICIPAL,
      fontId: `laseu-${post.id}`,
      fontNom: 'Ajuntament de la Seu d’Urgell',
      fontUrl: post.link,
    })
  }
  return resultats
}

interface EventLd {
  name?: string
  startDate?: string
  endDate?: string
  location?: { name?: string }
}

function eventLd(html: string): EventLd | null {
  for (const [, bloc = ''] of html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
  )) {
    try {
      const dades = JSON.parse(bloc) as EventLd & { '@type'?: string }
      if (dades['@type'] === 'Event') return dades
    } catch {
      // Un JSON-LD mal format: es prova el següent.
    }
  }
  return null
}

async function baixaRadioSeu(avui: string): Promise<Acte[]> {
  const camins = new Set<string>()
  for (let pagina = 1; pagina <= 20; pagina++) {
    const res = await fetchAmbReintents(
      `${RADIOSEU}/agenda/${pagina > 1 ? `page/${pagina}/` : ''}`,
      3,
      INIT
    )
    if (res.status === 404 && pagina > 1) break
    if (!res.ok) throw new Error(`Error ${res.status} baixant l'agenda de RàdioSeu`)
    const abans = camins.size
    const html = await res.text()
    for (const [, cami = ''] of html.matchAll(/href="(\/agenda\/radioseu_agenda_\d+\/)"/g))
      camins.add(cami)
    if (camins.size === abans) break
  }
  const resultats: Acte[] = []
  for (const cami of camins) {
    const html = await baixaFitxa(`${RADIOSEU}${cami}`)
    const ld = html ? eventLd(html) : null
    if (!ld?.name || !ld.startDate) continue
    const dataInici = ld.startDate.slice(0, 10)
    const fi = (ld.endDate ?? ld.startDate).slice(0, 10)
    const dataFi = fi < dataInici ? dataInici : fi
    if (dataFi < avui) continue
    const titol = netejaTitol(ld.name)
    const lloc = netejaTitol(ld.location?.name ?? '').replace(/^Lloc:\s*|\.$/g, '') || null
    // 23:55 és el farciment d'aquesta font per «fins al final del dia».
    const horaFi = horaDe(ld.endDate)
    resultats.push({
      titol,
      dataInici,
      dataFi,
      ...netejaHores(
        horaDe(ld.startDate),
        horaFi === '23:55' ? null : horaFi,
        dataInici === dataFi
      ),
      municipiCodi: municipiDe(lloc ?? '') ?? municipiDe(titol),
      lloc,
      font: FONT_COMARCAL,
      fontId: `rs-${/_(\d+)\/$/.exec(cami)?.[1]}`,
      fontNom: 'RàdioSeu',
      fontUrl: `${RADIOSEU}${cami}`,
    })
  }
  return resultats
}

async function baixaConsell(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (let pagina = 0; pagina < 20; pagina++) {
    const html = await baixa(`${CONSELL}/agenda?page=${pagina}`)
    for (const fila of html.split('<div class="views-row ').slice(1)) {
      const enllac =
        /views-field-title">\s*<span class="field-content"><a href="([^"]+)">([\s\S]*?)<\/a>/.exec(
          fila
        )
      // «2026-12-23 09:00 - Dc, 2026-12-30 09:00» o, el mateix dia, «… 11:00 - 19:00».
      const quan = textPla(fila.split('views-field-title')[0] ?? '')
      const dates =
        /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?:\s*-\s*(?:\w+, (\d{4}-\d{2}-\d{2}) )?(\d{2}:\d{2}))?/.exec(
          quan
        )
      if (!enllac || !dates) continue
      const [, cami = '', brut = ''] = enllac
      const [, dataInici = '', horaInici, ultim, hora] = dates
      const titol = textPla(brut)
      let dataFi = ultim && ultim > dataInici ? ultim : dataInici
      let horaFi = horaDe(hora)
      // Un rang de molts mesos és un cicle (xerrades mensuals), no un acte
      // continu: només se'n desa la primera sessió.
      const dies = (Date.parse(dataFi) - Date.parse(dataInici)) / 86_400_000
      if (dies > 90 && !normalitza(titol).includes('exposici')) {
        dataFi = dataInici
        horaFi = null
      }
      if (dataFi < avui) continue
      resultats.push({
        titol,
        dataInici,
        dataFi,
        ...netejaHores(horaDe(horaInici), horaFi, dataInici === dataFi),
        municipiCodi: municipiDe(titol),
        lloc: null,
        font: FONT_COMARCAL,
        fontId: `cc-${cami.replace(/^\/agenda\//, '')}`,
        fontNom: 'Consell Comarcal de l’Alt Urgell',
        fontUrl: `${CONSELL}${cami}`,
      })
    }
    if (!html.includes('pager-next')) break
  }
  return resultats
}

const MESOS = 'gen feb mar abr mai jun jul ago set oct nov des'.split(' ')
const mes = (nom: string) => MESOS.indexOf(normalitza(nom).slice(0, 3).replace(/^ag$/, 'ago')) + 1
const iso = (any: number, m: number, dia: number) =>
  `${any}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`

// «30 de des. 2026» → '2026-12-30'.
function dataPirineja(text: string): string | null {
  const m = /(\d{1,2}) (?:de |d[’'])([a-zç]+)\.? (\d{4})/i.exec(text)
  const numero = m ? mes(m[2] ?? '') : 0
  return m && numero ? iso(Number(m[3]), numero, Number(m[1])) : null
}

// Inici d'un acte de diversos dies escrit al títol o al resum: «De divendres 4 a dimecres
// 30 de desembre», «Del 14 de gener al 3 de juny», «Dissabte 15 i diumenge 16 de
// maig». null si només diu fins quan; `fi` si és d'un sol dia.
function iniciPirineja(resum: string, fi: string): string | null {
  const text = normalitza(resum)
  if (/\bfins\b/.test(text)) return null
  const setmana = '(?:(?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge) )?'
  const nomMes =
    '(gener|febrer|marc|abril|maig|juny|juliol|agost|setembre|octubre|novembre|desembre)'
  const rang = new RegExp(
    `\\b(?:de|del) ${setmana}(\\d{1,2})(?: (?:de |d)${nomMes})? (?:a|al) ${setmana}(\\d{1,2}) (?:de |d)${nomMes}`
  ).exec(text)
  const llista = new RegExp(
    `\\b(?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge) (\\d{1,2})(?:,| i) .*?\\d{1,2} (?:de |d)${nomMes}`
  ).exec(text)
  const dia = Number(rang?.[1] ?? llista?.[1])
  const numero = mes(rang?.[2] ?? rang?.[4] ?? llista?.[2] ?? '')
  if (!dia || !numero) return fi
  const anyFi = Number(fi.slice(0, 4))
  const inici = iso(numero > Number(fi.slice(5, 7)) ? anyFi - 1 : anyFi, numero, dia)
  return inici < fi ? inici : fi
}

async function baixaPirineja(avui: string): Promise<Acte[]> {
  const llista = await baixa(`${PIRINEJA}/events/alt-urgell/`)
  const camins = new Set(
    [
      ...llista.matchAll(
        /href="(?:https:\/\/www\.pirineja\.cat)?(\/event\/alt-urgell\/[^"#?]+\.html)"/g
      ),
    ].map((m) => m[1] ?? '')
  )
  const resultats: Acte[] = []
  for (const cami of camins) {
    const html = await baixaFitxa(`${PIRINEJA}${cami}`)
    if (!html) continue
    const cap = html.slice(html.indexOf('<h1'))
    const camp = (classe: string) =>
      textPla(new RegExp(`<span class="${classe}">([\\s\\S]*?)</span>`).exec(cap)?.[1] ?? '')
    const dataFi = dataPirineja(camp('event-date-start'))
    if (!dataFi || dataFi < avui) continue
    // El JSON-LD d'aquesta web no sempre és vàlid: el resum es llegeix a part.
    const resum = /"@type": "Event",[\s\S]*?"description":\s*"([^"]*)"/.exec(html)?.[1] ?? ''
    const titol = textPla(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(cap)?.[1] ?? '')
    const inici = iniciPirineja(`${titol}. ${resum}`, dataFi)
    const dataInici = inici ?? (avui < dataFi ? avui : dataFi)
    const lloc = camp('event-location-place').replace(/\s*-\s*La Seu d['’]Urgell$/i, '') || null
    // En un acte de diversos dies l'hora de la capçalera no vol dir res.
    const hora = dataInici === dataFi ? horaDe(camp('event-time-start').replace(/ h$/, '')) : null
    resultats.push({
      titol,
      dataInici,
      dataFi,
      ...netejaHores(hora, null, dataInici === dataFi),
      municipiCodi: municipiDe(lloc ?? '') ?? municipiDe(titol),
      lloc,
      font: FONT_COMARCAL,
      fontId: `pj-${/\/(\d+)\.html$/.exec(cami)?.[1]}`,
      fontNom: 'Pirineja.cat',
      fontUrl: `${PIRINEJA}${cami}`,
      iniciDesconegut: inici === null,
    })
  }
  return resultats
}

function plone(codi: string, nom: string, base: string): MunicipiPlone {
  return { codi, nom, base }
}

const MUNICIPIS_ICAL: MunicipiPlone[] = [
  plone('250058', 'Alàs i Cerc', 'https://alascerc.ddl.net'),
  plone('250328', 'Arsèguel', 'https://arseguel.ddl.net'),
  plone('250447', 'Bassella', 'https://www.bassella.cat'),
  plone('250714', 'Cava', 'https://cava.ddl.net'),
  plone('250772', 'Coll de Nargó', 'https://collnargo.ddl.net'),
  plone('250886', 'Estamariu', 'https://estamariu.ddl.net'),
  plone('259084', 'Fígols i Alinyà', 'https://figolsalinya.ddl.net'),
  plone('259101', 'Josa i Tuixén', 'https://www.josaituixent.cat'),
  plone('251403', 'Montferrer i Castellbò', 'https://www.montferrercastellbo.cat'),
  plone('251556', 'Organyà', 'https://www.organya.cat'),
  plone('251654', 'Peramola', 'https://www.peramola.cat'),
  plone('250306', 'el Pont de Bar', 'https://www.pontbar.cat'),
  plone('251850', 'Ribera d’Urgellet', 'https://www.riberaurgellet.cat'),
  plone('259062', 'les Valls d’Aguilar', 'https://vallsaguilar.ddl.net'),
  plone('252398', 'les Valls de Valira', 'https://vallsvalira.ddl.net'),
  plone('259097', 'la Vansa i Fórnols', 'https://www.lavansaifornols.cat'),
]

async function baixaAjuntaments(avui: string): Promise<Acte[]> {
  const resultats: Acte[] = []
  for (const m of MUNICIPIS_ICAL) {
    try {
      const items = await baixaPlone(m, FONT_MUNICIPAL)
      for (const ev of items) {
        if (ev.dataFi >= avui)
          resultats.push({ ...ev, fontNom: ev.fontNom.replace(' de el ', ' del ') })
      }
    } catch (err) {
      console.error(`  ✗ ${m.nom}: ${(err as Error).message}`)
    }
  }
  return resultats
}

// --------------------------------------------------------------------------
// Què no és un acte

// Tràmits, serveis i agendes generals (títol sense accents ni apòstrofs).
const NO_ACTE = [
  /^l?agenda\b/,
  /guia de vot/,
  /\bservei de\b/,
  /^inscripcions obertes/,
  /^banca mobil/,
]
// Commemoracions de calendari: només si no porten lloc.
const COMMEMORACIO = /^(dia (internacional|mundial|escolar)|aniversari de la mort)/

function esActe(a: Acte): boolean {
  const titol = normalitza(a.titol)
  if (NO_ACTE.some((patro) => patro.test(titol))) return false
  return !(COMMEMORACIO.test(titol) && !a.lloc)
}

// --------------------------------------------------------------------------
// Aparellament entre fonts

// Paraules que comparteixen molts actes que no tenen res a veure.
const GENERIQUES = new Set(
  (
    'activitat activitats proposta juvenil infantil infants familiar nadal festa festes festival ' +
    'concert teatre musica espectacle exposicio collectiva temporal presentacio llibre conte taller ' +
    'xerrada sessio classes jornada companyia carrec carrer centre civic casal municipal biblioteca ' +
    'placa urgell durgell ciutat comarca pirineu pirineus diumenge dissabte dilluns dimarts dimecres ' +
    'dijous divendres desembre gener febrer entrades exhaurides informativa temporada popular gratuit ' +
    'especial espai domenec agusti monges ermengol ateneu refugi escorxador escola representacio'
  ).split(' ')
)

const senseArticles = (text: string) => text.replace(/\b[dl]['’]/gi, '')
const mots = (text: string) => pla(senseArticles(text)).split(/[^a-z0-9]+/)
const significatives = (titol: string) =>
  new Set(mots(titol).filter((p) => p.length >= 5 && !/^\d+$/.test(p) && !GENERIQUES.has(p)))

function comunes(a: string, b: string): number {
  const deB = significatives(b)
  return [...significatives(a)].filter((p) => deB.has(p)).length
}

// Un «lloc» que només repeteix el municipi no diu on és l'acte.
function llocConcret(lloc: string | null, municipi: string): string | null {
  const net = (s: string) => mots(s.replace(/^(el|la|els|les) /i, '')).join('')
  return lloc && net(lloc) !== net(municipi) && net(lloc) !== 'alturgell' ? lloc : null
}

// «Sala Sant Domènec de la Seu d'Urgell» → sala, sant, domenec.
function recinte(lloc: string | null): string[] {
  const nom = (lloc ?? '').replace(/\([^)]*\)/g, ' ').split(/[.,]/)[0] ?? ''
  return mots(nom.replace(/\s*[-–]?\s*(de |a )?la seu\b.*$/i, '')).filter((p) => p.length > 2)
}

interface ActeDesat {
  id: number
  titol: string
  dataInici: string
  dataFi: string
  horaInici: string | null
  horaFi: string | null
  lloc: string | null
  fontNom: string
  fontUrl: string
  municipi: string
}

function mateixRecinte(a: Acte, b: ActeDesat): boolean {
  const x = recinte(llocConcret(a.lloc, b.municipi))
  const y = recinte(llocConcret(b.lloc, b.municipi))
  const dins = (petit: string[], gran: string[]) =>
    petit.length >= 2 && petit.every((p) => gran.includes(p))
  if (x.length && y.length) return dins(x, y) || dins(y, x) || x.join() === y.join()
  // El Consell no té camp de lloc: el recinte va escrit al títol.
  return x.length ? dins(x, mots(b.titol)) : dins(y, mots(a.titol))
}

// Una sessió forma part d'un rang que la resumeix si comparteixen dues paraules,
// o l'única que té el títol de la sessió.
function resumit(rang: string, sessio: string): boolean {
  const n = comunes(rang, sessio)
  return n >= 2 || (n === 1 && significatives(sessio).size === 1)
}

const minuts = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))
const distancia = (a: Acte, b: ActeDesat) =>
  a.horaInici && b.horaInici ? Math.abs(minuts(a.horaInici) - minuts(b.horaInici)) : null

function mateixActe(a: Acte, b: ActeDesat): boolean {
  const diversosDies = a.dataInici !== a.dataFi && b.dataInici !== b.dataFi
  // Una exposició pot sortir amb un inici diferent a cada font.
  if (a.dataInici !== b.dataInici) return diversosDies && comunes(a.titol, b.titol) >= 2
  const d = distancia(a, b)
  if (d !== null && d > 90 && !diversosDies) return false
  if (comunes(a.titol, b.titol) > 0) return true
  return a.dataFi === b.dataFi && (d === null || d <= 30) && mateixRecinte(a, b)
}

const CAMPS = `e.id, e.titol, e.lloc_nom AS lloc, e.font_nom AS "fontNom", e.font_url AS "fontUrl",
  m.nom AS municipi, to_char(e.data_inici, 'YYYY-MM-DD') AS "dataInici",
  to_char(e.data_fi, 'YYYY-MM-DD') AS "dataFi", to_char(e.hora_inici, 'HH24:MI') AS "horaInici",
  to_char(e.hora_fi, 'HH24:MI') AS "horaFi"`

// Files del mateix municipi i dates que encara no citen la web d'aquest acte
// (una font no s'aparella dues vegades amb la mateixa fila).
async function candidats(client: PoolClient, a: Acte): Promise<ActeDesat[]> {
  if (!a.municipiCodi) return []
  const web = `${new URL(a.fontUrl).origin}/%`
  const { rows } = await client.query<ActeDesat>(
    `SELECT ${CAMPS}
     FROM esdeveniments e
     JOIN municipis m ON m.codi = e.municipi_codi
     WHERE e.font = ANY($1) AND e.municipi_codi = $2 AND e.data_inici <= $3 AND e.data_fi >= $4
       AND e.font_url NOT LIKE $5
       AND NOT EXISTS (SELECT 1 FROM esdeveniments_fonts f
                       WHERE f.esdeveniment_id = e.id AND f.url LIKE $5)
     ORDER BY e.id`,
    [FONTS, a.municipiCodi, a.dataFi, a.dataInici, web]
  )
  return rows
}

async function cita(client: PoolClient, id: number, nom: string, url: string): Promise<void> {
  await client.query(
    `INSERT INTO esdeveniments_fonts (esdeveniment_id, nom, url)
     VALUES ($1, $2, $3) ON CONFLICT (esdeveniment_id, url) DO NOTHING`,
    [id, nom, url]
  )
}

// Sense cap altra font, `desaContrastat` només desa i classifica. Una data nova
// d'un acte ja classificat n'hereta les etiquetes.
async function desaFila(client: PoolClient, a: Acte, pendents: PendentClassificar[]) {
  await desaContrastat(client, a, '', pendents)
  await client.query(
    `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
     SELECT DISTINCT e.id, s.subtema_codi
     FROM esdeveniments e
     JOIN esdeveniments o ON o.font = e.font AND o.titol = e.titol
     JOIN esdeveniments_subtemes s ON s.esdeveniment_id = o.id
     WHERE e.font = $1 AND e.font_id = $2
       AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes WHERE esdeveniment_id = e.id)
     ON CONFLICT DO NOTHING`,
    [a.font, a.fontId]
  )
}

async function desa(
  client: PoolClient,
  a: Acte,
  pendents: PendentClassificar[]
): Promise<'desat' | 'repetit'> {
  const propi = await client.query<{ inici: string }>(
    `SELECT to_char(data_inici, 'YYYY-MM-DD') AS inici FROM esdeveniments
     WHERE font = $1 AND font_id = $2`,
    [a.font, a.fontId]
  )
  if (propi.rows[0]) {
    // Sense inici a la font, es manté el de la primera vegada.
    if (a.iniciDesconegut) a.dataInici = propi.rows[0].inici
    await desaFila(client, a, pendents)
    return 'desat'
  }

  // Si ja consta com a citació, la decisió d'aparellament es manté.
  const { rows: citat } = await client.query<ActeDesat>(
    `SELECT ${CAMPS}
     FROM esdeveniments_fonts f
     JOIN esdeveniments e ON e.id = f.esdeveniment_id
     JOIN municipis m ON m.codi = e.municipi_codi
     WHERE f.url = $1 AND e.font = ANY($2)`,
    [a.fontUrl, FONTS]
  )
  // Citat en més d'una fila: és el resum d'uns quants actes que ja hi són.
  if (citat.length > 1) return 'repetit'

  let altre = citat[0]
  if (!altre) {
    const files = await candidats(client, a)
    const sessions = files.filter((f) => f.dataInici === f.dataFi && resumit(a.titol, f.titol))
    // Un rang que resumeix actes que ja hi són un per data: només els cita.
    if (a.dataInici !== a.dataFi && sessions.length > 1) {
      console.log(`  ⇄ «${a.titol}» (${a.fontNom}) resumeix ${sessions.length} dates ja desades`)
      for (const f of sessions) await cita(client, f.id, a.fontNom, a.fontUrl)
      return 'repetit'
    }
    altre = files
      .filter((f) => mateixActe(a, f))
      .sort((x, y) => (distancia(a, x) ?? 999) - (distancia(a, y) ?? 999))[0]
  }
  if (!altre) {
    await desaFila(client, a, pendents)
    return 'desat'
  }

  // El contrast queda al registre, amb les dades que no coincideixen.
  console.log(`  ⇄ «${a.titol}» (${a.fontNom}) = «${altre.titol}» (${altre.fontNom})`)
  const camps = [
    ['hora d’inici', a.horaInici, altre.horaInici],
    ['hora de fi', a.horaFi, altre.horaFi],
    ['data d’inici', a.iniciDesconegut ? null : a.dataInici, altre.dataInici],
    ['data de fi', a.dataFi, altre.dataFi],
  ] as const
  for (const [camp, nou, desat] of camps) {
    if (nou && desat && nou !== desat) console.log(`    ⚠ ${camp} no coincideix: ${nou} / ${desat}`)
  }
  const completesa = (x: Acte | ActeDesat) =>
    [x.horaInici, x.horaFi, llocConcret(x.lloc, altre.municipi)].filter(Boolean).length
  if (completesa(a) <= completesa(altre)) {
    await cita(client, altre.id, a.fontNom, a.fontUrl)
    return 'repetit'
  }
  // Aquesta font és més completa: passa a ser la de la fila (que conserva l'id
  // i la classificació) i la que hi havia queda com a citació.
  if (a.iniciDesconegut && altre.dataInici < a.dataFi) a.dataInici = altre.dataInici
  await client.query('UPDATE esdeveniments SET font = $2, font_id = $3 WHERE id = $1', [
    altre.id,
    a.font,
    a.fontId,
  ])
  await desaFila(client, a, pendents)
  await client.query('DELETE FROM esdeveniments_fonts WHERE esdeveniment_id = $1 AND url = $2', [
    altre.id,
    a.fontUrl,
  ])
  await cita(client, altre.id, altre.fontNom, altre.fontUrl)
  return 'repetit'
}

async function main() {
  console.log("Baixant l'agenda de l'Alt Urgell…")
  const avui = new Date().toISOString().slice(0, 10)
  // L'ordre importa: primer la font amb una fila per data (la Seu), per no
  // fondre en un sol rang les sessions d'un acte que es repeteix.
  const fonts = [
    ['laseu.cat', baixaLaSeu],
    ['RàdioSeu', baixaRadioSeu],
    ['Consell Comarcal', baixaConsell],
    ['pirineja.cat', baixaPirineja],
    ['16 ajuntaments', baixaAjuntaments],
  ] as const

  // La descàrrega va fora de la transacció: triga uns quants minuts.
  const actes: Acte[] = []
  const vistos = new Set<string>()
  for (const [nom, funcio] of fonts) {
    try {
      const rebuts = await funcio(avui)
      // Una mateixa font de vegades anuncia dues vegades el mateix acte.
      const nets = rebuts.filter(esActe).filter((a) => {
        const clau = [nom, normalitza(a.titol), a.dataInici, a.horaInici].join('|')
        if (vistos.has(clau)) return false
        vistos.add(clau)
        return true
      })
      console.log(
        `  · ${nom}: ${nets.length} actes vigents (${rebuts.length - nets.length} descartats)`
      )
      actes.push(...nets)
    } catch (err) {
      console.error(`  ✗ ${nom}: ${(err as Error).message}`)
    }
  }

  const pendents: PendentClassificar[] = []
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query<{ titol: string }>(
      'SELECT DISTINCT titol FROM esdeveniments WHERE font = ANY($1)',
      [FONTS]
    )
    const coneguts = new Set(rows.map((r) => r.titol))
    let repetits = 0
    for (const a of actes) {
      if ((await desa(client, a, pendents)) === 'repetit') repetits++
    }
    await client.query('COMMIT')
    const sense = actes.filter((a) => !a.municipiCodi).length
    console.log(
      `  ✓ ${actes.length} actes: ${repetits} repetits entre fonts, ${sense} sense municipi`
    )
    // La fila pot haver passat a una font més completa: l'avís porta el que hi ha
    // ara. D'un títol que ja hi era no es torna a avisar.
    const { rows: finals } = await client.query<PendentClassificar>(
      `SELECT id, titol, font_url AS url FROM esdeveniments e WHERE id = ANY($1)
       AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes WHERE esdeveniment_id = e.id)
       ORDER BY data_inici, id`,
      [pendents.map((p) => p.id)]
    )
    await avisaPendents(
      'Agenda Alt Urgell',
      finals.filter((p) => !coneguts.has(p.titol))
    )
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
