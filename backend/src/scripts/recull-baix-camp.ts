// Les fonts de l'agenda del Baix Camp, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Reus: dades obertes (CSV). El que dura més d'un dia, per llegir: el CSV hi posa un rang on la fitxa
//    diu dies solts. Les fitxes bloquegen el servidor de staging.
//  - Cambrils (iCal de Plone i notícies; també bloqueja el servidor) i Cambrils Turisme (Modern Events
//    Calendar, mes a mes): mercats, i el programa sencer de cada festa en una sola fitxa.
//  - Vandellòs i l'Hospitalet: iCal de Plone. La data, l'hora i el lloc van dins del títol. La web de
//    turisme de l'Hospitalet, sovint buida, bloqueja el servidor.
//  - La Selva del Camp: JSON-LD de /lagenda/.
//  - Mont-roig, Riudecols i Almoster: The Events Calendar. Turisme de Mont-roig i Miami Platja
//    (mont-roigmiami.cat) dona les dates sense any.
//  - L'Albiol (My Calendar) i Alforja (API pròpia; els actes surten a les notícies).
//  - Webs de la Diputació de Tarragona, gairebé totes amb l'agenda buida: els programes de festes són a
//    les notícies.
//  - Notícies dels ajuntaments que en publiquen.
//  - Fira de Reus, Canal Reus, Generalitat, Surt de Casa (triga: 10 s entre peticions), Patronat de
//    Turisme i femturisme.
//
// Les notícies de Riudoms i Capafonts fallen perquè tenen el certificat incomplet o caducat: tornaran
// quan ho arreglin. Colldejou i Montbrió, amb el mateix problema, no hi són.

import type { Acte } from './agenda-aparella'
import { baixaCostaDaurada, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  esActe,
  espera,
  limitaRepetits,
  netejaTitol,
  normalitza,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import {
  baixaDiputacio,
  baixaDiputacioNova,
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  eventsLd,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
  unAnyDespres,
} from './agenda-connectors'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesPlone,
  noticiesRss,
  perLlegir,
  TRAMITS,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesEnCatala, MESOS } from './dates-catala'
import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores } from './hores'
import { llocBaixCamp, municipiBaixCamp, municipiDelText, pobleBaixCamp } from './pobles-baix-camp'
import { fetchAmbReintents } from './xarxa'

const CODI = 'baix-camp'
const FONT = `agenda-${CODI}`

const REUS = '431233'
const SELVA = '431457'
const CAMBRILS = { codi: '430385', nom: 'Cambrils', base: 'https://www.cambrils.cat' }
const VANDELLOS = {
  codi: '431628',
  nom: "Vandellòs i l'Hospitalet de l'Infant",
  base: 'https://www.vandellos-hospitalet.cat',
}

// Un acte d'un sol dia amb hora i lloc va directe; la resta, per llegir.
const directeOFitxa = (a: Acte): Acte =>
  a.dataInici === a.dataFi && a.horaInici && a.lloc && !a.titol.includes(' + ')
    ? { ...a, cartell: null, text: null }
    : perLlegir(a)
const directesOFitxes = (actes: Acte[]) => actes.filter(esActe).map(directeOFitxa)

// El nom de cada un és també el de la seva font.
const AMB_TRIBE: Record<string, MunicipiPlone> = {
  'mont-roig': { codi: '430923', nom: 'Mont-roig del Camp', base: 'https://mont-roig.cat' },
  riudecols: { codi: '431286', nom: 'Riudecols', base: 'https://www.riudecols.cat' },
  almoster: { codi: '430115', nom: 'Almoster', base: 'https://almoster.cat' },
}
// Webs de la Diputació, versió vella. `noticies`: el número del seu canal, si no és el 10.
const AMB_DIPUTACIO: Record<string, MunicipiPlone & { noticies?: number }> = {
  aleixar: { codi: '430075', nom: "l'Aleixar", base: 'https://aleixar.altanet.org' },
  arboli: { codi: '430154', nom: 'Arbolí', base: 'https://arboli.altanet.org' },
  argentera: { codi: '430173', nom: "l'Argentera", base: 'https://www.argentera.cat' },
  duesaigues: { codi: '430537', nom: 'Duesaigües', base: 'http://www.duesaigues.cat' },
  febro: { codi: '430574', nom: 'la Febró', base: 'https://lafebro.altanet.org' },
  maspujols: { codi: '430810', nom: 'Maspujols', base: 'https://maspujols.altanet.org' },
  vilanova: {
    codi: '431671',
    nom: "Vilanova d'Escornalbou",
    base: 'http://www.vescornalbou.cat',
  },
  vinyols: {
    codi: '431785',
    nom: 'Vinyols i els Arcs',
    base: 'https://vinyols.altanet.org',
    noticies: 265,
  },
}
// Versió nova, amb el camí de l'agenda.
const BORGES = 'https://www.lesborgesdelcamp.cat'
const AMB_DIPUTACIO_NOVA: Record<string, MunicipiPlone & { cami: string }> = {
  borges: { codi: '430311', nom: 'les Borges del Camp', base: BORGES, cami: '/agenda' },
  vilaplana: {
    codi: '431690',
    nom: 'Vilaplana',
    base: 'https://www.vilaplana.cat',
    cami: '/ca/agenda',
  },
}

// --------------------------------------------------------------------------
// Reus (dades obertes).

const REUS_CSV =
  'https://opendata.reus.cat/dataset/a247eb0d-961a-4577-8f0a-06b4d85b6dd7/resource/4ee4767c-92e9-460b-a3d1-c3d97f4651f4/download/agenda.csv'

const REUS_WEB = 'https://www.reus.cat'

// Dates mal posades al CSV: aquest el posa al desembre, i la programació del teatre i la seva pròpia
// fitxa diuen el 18 de febrer.
const CORRECCIONS_REUS: Record<string, string> = { '3043826': '2027-02-18' }

// CSV amb «;»: hi ha camps amb cometes i salts de línia a dins.
function llegeixCsv(text: string): string[][] {
  const files: string[][] = []
  let fila: string[] = []
  let camp = ''
  let cometes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (cometes) {
      if (c !== '"') camp += c
      else if (text[i + 1] === '"') camp += text[++i]
      else cometes = false
    } else if (c === '"' && camp === '') cometes = true
    else if (c === ';' || c === '\n') {
      fila.push(camp)
      camp = ''
      if (c === '\n') {
        files.push(fila)
        fila = []
      }
    } else if (c !== '\r') camp += c
  }
  if (camp || fila.length) files.push([...fila, camp])
  return files
}

// El CSV porta actes sense fitxa publicada (403) i, en els de diversos dies, a
// vegades la fi és la de la primera sessió: els que el llistat web mostra en
// marxa agafen les dates de la seva fitxa.
const ALHORA = 3

async function baixaReus(avui: string): Promise<Acte[]> {
  const llistat = await baixaText(`${REUS_WEB}/agenda`, NAVEGADOR)
  const enMarxa = new Set(
    [...llistat.matchAll(/href="(\/agenda\/[a-z0-9-]+)"/g)].map((m) => `${REUS_WEB}${m[1]}`)
  )
  const [capcalera = [], ...files] = llegeixCsv(await baixaText(REUS_CSV))
  const columnes = capcalera.map((c) => c.replace(/^\uFEFF/, ''))
  const falten = ['nid', 'path', 'title', 'data_inici', 'data_fi'].filter(
    (c) => !columnes.includes(c)
  )
  if (falten.length) throw new Error(`al CSV hi falten les columnes ${falten.join(', ')}`)
  const candidats = files.flatMap((fila) => {
    const v = (nom: string) => fila[columnes.indexOf(nom)] ?? ''
    const corregida = CORRECCIONS_REUS[v('nid')]
    const llegeix = (nom: string) => (corregida && v(nom) ? corregida + v(nom).slice(10) : v(nom))
    const inici = llegeix('data_inici')
    const fi = llegeix('data_fi') || inici
    if (!v('nid') || !v('title') || !inici) return []
    const dataInici = inici.slice(0, 10)
    const dataFi = fi.slice(0, 10) < dataInici ? dataInici : fi.slice(0, 10)
    if (dataFi < avui && !enMarxa.has(v('path'))) return []
    return {
      titol: netejaTitol(v('title')),
      dataInici,
      dataFi,
      ...netejaHores(horaDe(inici), horaDe(fi), dataInici === dataFi),
      lloc: netejaTitol(v('localitzacio')) || null,
      municipiCodi: REUS,
      font: `${FONT}-reus`,
      fontId: `reus-${v('nid')}`,
      fontNom: 'Ajuntament de Reus',
      fontUrl: v('path'),
    }
  })

  const resultats: Acte[] = []
  let senseFitxa = 0
  const treballa = async () => {
    for (let a = candidats.shift(); a; a = candidats.shift()) {
      const res = await fetchAmbReintents(a.fontUrl, 3, NAVEGADOR)
      await espera(300)
      if (!res.ok) {
        senseFitxa++
        continue
      }
      const html = await res.text()
      const text = textNet(
        html.slice(html.indexOf('"ficha-agenda-descripcion"') + 27).split('id="interesar"')[0]!
      )
      if (a.dataFi >= avui) {
        resultats.push(directeOFitxa({ ...a, text }))
        continue
      }
      const [, ...d] =
        /QUAN Del (\d\d)\/(\d\d)\/(\d{4}) al (\d\d)\/(\d\d)\/(\d{4})/.exec(text) ?? []
      if (!d.length) continue
      const [dia1, mes1, any1, dia2, mes2, any2] = d
      resultats.push(
        perLlegir({
          ...a,
          dataInici: `${any1}-${mes1}-${dia1}`,
          dataFi: `${any2}-${mes2}-${dia2}`,
          text,
        })
      )
    }
  }
  await Promise.all(Array.from({ length: ALHORA }, treballa))
  // Si la web talla l'ordinador, no és que hagin tret tots els actes.
  if (!resultats.length) throw new Error(`cap de les ${senseFitxa} fitxes no respon`)
  if (senseFitxa) console.log(`  · Reus: ${senseFitxa} actes sense fitxa publicada`)
  return resultats.filter(esActe)
}

// --------------------------------------------------------------------------
// La Selva del Camp (Modern Events Calendar): el llistat porta tots els actes.
//
// Les dades de la pàgina sumen dues vegades la diferència amb l'hora universal («18:00+01:00» per a un
// acte que la web ensenya, i els cartells anuncien, a les 17 h). L'hora bona és la mateixa data dita
// en hora universal; només es fa mentre l'hora que s'ensenya digui que la web té aquest error.

async function baixaSelva(): Promise<EsdevenimentCru[]> {
  const url = 'https://laselvadelcamp.cat/lagenda/'
  const html = await baixaText(url, NAVEGADOR)
  const events = eventsLd(html)
  if (!events.length) throw new Error('cap acte a la pàgina d’agenda (ha canviat?)')
  const ensenyades = new Map(
    html.split('<article').flatMap((tros) => {
      const adreca = /href="([^"]+)"/.exec(tros)?.[1]
      const hora = /mec-start-time">\s*(\d\d:\d\d)/.exec(tros)?.[1]
      return adreca && hora ? [[adreca, hora] as const] : []
    })
  )
  const enUniversal = (data: string) => new Date(data).toISOString()
  const ambHora = events.filter((ev) => ev.startDate && ev.url && ensenyades.has(ev.url))
  if (!ambHora.length) throw new Error('la pàgina d’agenda no ensenya cap hora (ha canviat?)')
  const quadren = (llegeix: (data: string) => string) =>
    ambHora.every((ev) => horaDe(llegeix(ev.startDate!)) === ensenyades.get(ev.url!))
  const corregeix = [(data: string) => data, enUniversal].find(quadren)
  if (!corregeix) throw new Error('les hores de la pàgina d’agenda no quadren amb les dades')

  return events.flatMap((ev) => {
    if (!ev.name || !ev.startDate || !ev.url) return []
    const inici = corregeix(ev.startDate)
    const fi = corregeix(ev.endDate ?? ev.startDate)
    const dataInici = inici.slice(0, 10)
    let dataFi = fi.slice(0, 10)
    const horaInici = horaDe(inici)
    const horaFi = ev.endDate ? horaDe(fi) : null
    // Un acte de nit que acaba l'endemà és d'un sol dia.
    const acabaDeNit =
      Date.parse(dataFi) - Date.parse(dataInici) === 86_400_000 && !!horaFi && horaFi < '06:00'
    if (acabaDeNit || dataFi < dataInici) dataFi = dataInici
    return {
      titol: netejaTitol(ev.name),
      dataInici,
      dataFi,
      ...netejaHores(horaInici, acabaDeNit ? null : horaFi, dataInici === dataFi),
      lloc: ev.location?.name ? netejaTitol(ev.location.name) : null,
      // També hi ha els actes que fan als pobles del voltant: «Plaça de Sant Miquel (Albiol)».
      municipiCodi:
        municipiBaixCamp(/\(([^)]+)\)$/.exec(ev.location?.name ?? '')?.[1] ?? '') ?? SELVA,
      font: `${FONT}-selva`,
      fontId: `mec-selva-${ev.url.split('/').filter(Boolean).pop()}-${dataInici}`,
      fontNom: 'Ajuntament de la Selva del Camp',
      fontUrl: ev.url,
    }
  })
}

// --------------------------------------------------------------------------
// Vandellòs: «Títol / data / hora / lloc».

const SEPARA_VANDELLOS =
  /\s+\/\s*(?=(?:\d{1,2}\/\d{1,2}\/|d['’]\s?\d|del |dels |des del |dies? |a les |de les |dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge))/i
const ES_DATA_O_HORA =
  /^(?:\d{1,2}\/|d['’]\s?\d|del |dels |des del |dies? |a les|de les|a partir|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge)/i

function netejaVandellos(a: EsdevenimentCru): EsdevenimentCru {
  const tall = SEPARA_VANDELLOS.exec(a.titol)
  if (!tall) return a
  const resta = a.titol.slice(tall.index + tall[0].length)
  const trossos = resta.split(/\s+\/\s*|\s*\/\s+/).map((t) => t.trim())

  let { horaInici, horaFi, dataInici, dataFi } = a
  if (!horaInici) {
    const rang = /de les (\d{1,2})[.:](\d{2}) (?:h )?a les (\d{1,2})[.:](\d{2})/i.exec(resta)
    const soles = [...resta.matchAll(/a(?: partir de)? les (\d{1,2})(?:[.:](\d{2}))? ?h/gi)]
    const hora = (h = '', m = '00') => horaDe(`${h.padStart(2, '0')}:${m}`)
    if (rang) {
      horaInici = hora(rang[1], rang[2])
      horaFi = hora(rang[3], rang[4])
    } else if (soles.length === 1) horaInici = hora(soles[0]?.[1], soles[0]?.[2])
  }
  // «Del 2 al 4 de gener» o «Dies 27, 28 i 29 de desembre»: només allarga.
  const textData = (trossos[0] ?? '').split(/,\s*(?=a\s|de les)/)[0] ?? ''
  const dates = datesEnCatala(textData, Number(dataInici.slice(0, 4)))
  const primera = dates[0]?.dataInici
  const ultima = dates.at(-1)?.dataFi
  if (primera === dataInici && ultima && ultima > dataFi) dataFi = ultima
  // «Dijous 31 a les 00.30 h»: la nit de Cap d'Any ja és dia 1.
  if (dataInici.endsWith('-12-31') && horaInici && horaInici < '06:00') {
    dataInici = dataFi = `${Number(dataInici.slice(0, 4)) + 1}-01-01`
  }

  return {
    ...a,
    titol: a.titol.slice(0, tall.index).trim(),
    dataInici,
    dataFi,
    horaInici,
    horaFi: dataInici === dataFi && horaFi && horaInici && horaFi < horaInici ? null : horaFi,
    lloc: a.lloc ?? trossos.find((t) => t && !ES_DATA_O_HORA.test(t)) ?? null,
  }
}

// --------------------------------------------------------------------------
// L'Albiol (My Calendar). Barreja actes amb festius i el calendari de la banca.

interface ActeAlbiol {
  occur_id: string
  occur_begin: string
  occur_end: string
  event_title: string
  event_link: string
  event_post: string
  category_name: string
  location?: { location_label?: string }
}

const FESTIUS = /^(nadal|sant esteve|cap dany|any nou|(dia de )?reis|divendres sant)$/

async function baixaAlbiol(avui: string): Promise<EsdevenimentCru[]> {
  const url = `https://albiol.cat/wp-json/my-calendar/v1/events?from=${avui}&to=${unAnyDespres(avui)}`
  const dies = JSON.parse(await baixaText(url, NAVEGADOR)) as Record<string, ActeAlbiol[]>
  const actes = new Map(
    Object.values(dies)
      .flat()
      .map((a) => [a.occur_id, a])
  )
  const net = (text: string) => netejaTitol(text.replace(/\\(?=['"])/g, ''))
  return [...actes.values()]
    .filter((a) => a.category_name !== 'Banca' && !FESTIUS.test(normalitza(net(a.event_title))))
    .map((a) => {
      const dataInici = a.occur_begin.slice(0, 10)
      const dataFi = a.occur_end.slice(0, 10)
      const lloc = a.location?.location_label
      return {
        titol: net(a.event_title),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(a.occur_begin), horaDe(a.occur_end), dataInici === dataFi),
        lloc: lloc ? net(lloc) : null,
        municipiCodi: '430038',
        font: `${FONT}-albiol`,
        fontId: `albiol-${a.occur_id}`,
        fontNom: "Ajuntament de l'Albiol",
        fontUrl: `${a.event_link || `https://albiol.cat/?p=${a.event_post}`}#${dataInici}`,
      }
    })
}

// --------------------------------------------------------------------------
// Alforja (API pròpia, hores en UTC).

const ALFORJA = 'https://www.alforja.cat'

interface ActeAlforja {
  slug: string
  title: { ca?: string }
  startsAt: string
  endsAt?: string | null
  location?: string | null
}

interface NoticiaAlforja {
  slug: string
  publishedAt: string
  title: { ca?: string }
  content: { ca?: string }
}

async function contingutAlforja() {
  const { data } = JSON.parse(
    await baixaText('https://api.alforja.cat/api/public/content', NAVEGADOR)
  ) as { data?: { events?: ActeAlforja[]; news?: NoticiaAlforja[] } }
  if (!data?.events || !data.news) throw new Error('la resposta de l’API ha canviat')
  return { events: data.events, news: data.news }
}

async function noticiesAlforja(): Promise<Entrada[]> {
  const { news } = await contingutAlforja()
  return news.map((n) => ({
    id: n.slug,
    titol: netejaTitol(n.title.ca ?? ''),
    url: `${ALFORJA}/noticies/${n.slug}`,
    data: n.publishedAt.slice(0, 10),
    text: textNet(n.content.ca ?? ''),
  }))
}

async function baixaAlforja(): Promise<EsdevenimentCru[]> {
  const { events } = await contingutAlforja()
  return events.flatMap((a) => {
    const inici = a.startsAt.replace(/\.\d+/, '')
    const fi = (a.endsAt ?? a.startsAt).replace(/\.\d+/, '')
    const dataInici = diaDesDeUtc(inici)
    const dataFi = diaDesDeUtc(fi) ?? dataInici
    if (!a.title.ca || !dataInici || !dataFi) return []
    return {
      titol: netejaTitol(a.title.ca),
      dataInici,
      dataFi,
      ...netejaHores(horaDesDeUtc(inici), a.endsAt ? horaDesDeUtc(fi) : null, dataInici === dataFi),
      lloc: a.location ? netejaTitol(a.location) : null,
      municipiCodi: '430094',
      font: `${FONT}-alforja`,
      fontId: `alforja-${a.slug}`,
      fontNom: "Ajuntament d'Alforja",
      fontUrl: `${ALFORJA}/agenda/${a.slug}`,
    }
  })
}

// --------------------------------------------------------------------------
// Cambrils Turisme (Modern Events Calendar, vista de mosaic): es demana mes a mes.
// L'hora i el lloc són a la targeta; el nom i les dates, al JSON-LD (mateix ordre).

const CAMBRILS_TURISME = 'https://cambrils-turisme.com'

async function baixaCambrilsTurisme(avui: string): Promise<EsdevenimentCru[]> {
  const pagina = await baixaText(`${CAMBRILS_TURISME}/agenda/`, NAVEGADOR)
  const atts = /mecTileView\([\s\S]*?atts:\s*"([^"]+)"/.exec(pagina)?.[1]
  if (!atts) throw new Error('no es troben els paràmetres del calendari (ha canviat la pàgina?)')

  const actes = new Map<string, EsdevenimentCru>()
  for (let i = 0; i < 12; i++) {
    const mes = new Date(`${avui.slice(0, 7)}-01T00:00:00Z`)
    mes.setUTCMonth(mes.getUTCMonth() + i)
    const [any, numero] = mes.toISOString().slice(0, 7).split('-')
    const resposta = JSON.parse(
      await baixaText(`${CAMBRILS_TURISME}/wp-admin/admin-ajax.php`, {
        method: 'POST',
        headers: {
          ...NAVEGADOR.headers,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `action=mec_tile_load_month&mec_year=${any}&mec_month=${numero}&${atts}&apply_sf_date=0`,
      })
    ) as { month: string }
    const dades = eventsLd(resposta.month)
    const targetes = [
      ...resposta.month.matchAll(/<article data-href="([^"]*)"([\s\S]*?)<\/article>/g),
    ]
    // S'aparellen per posició: si en falta un, les dates es correrien.
    if (dades.length !== targetes.length) {
      throw new Error(`${numero}/${any}: ${targetes.length} targetes i ${dades.length} fitxes`)
    }
    targetes.forEach(([, href = '', cos = ''], n) => {
      const ev = dades[n]
      if (!ev?.name || !ev.startDate || ev.url !== href) return
      const dataInici = ev.startDate.slice(0, 10)
      const dataFi = (ev.endDate ?? ev.startDate).slice(0, 10)
      const hora = /mec-sl-clock"><\/i>\s*(\d{1,2}:\d\d)/.exec(cos)?.[1]
      const lloc = /mec-event-loc-place">(?:<i[^>]*><\/i>)?([^<]*)</.exec(cos)?.[1]
      const slug = href.split('/').filter(Boolean).pop()
      actes.set(`${slug}-${dataInici}`, {
        titol: netejaTitol(ev.name),
        dataInici,
        dataFi: dataFi < dataInici ? dataInici : dataFi,
        ...netejaHores(hora ? horaDe(hora.padStart(5, '0')) : null, null, dataInici === dataFi),
        lloc: lloc ? netejaTitol(lloc) || null : null,
        municipiCodi: CAMBRILS.codi,
        font: `${FONT}-cambrils-turisme`,
        fontId: `camtur-${slug}-${dataInici}`,
        fontNom: 'Cambrils Turisme',
        fontUrl: `${href}?occurrence=${dataInici}`,
      })
    })
  }
  if (!actes.size) throw new Error('cap acte en dotze mesos (ha canviat el calendari?)')

  return limitaRepetits([...actes.values()], avui)
}

// --------------------------------------------------------------------------
// mont-roigmiami.cat (turisme): les dates van sense any («27 de desembre»).

const MIAMI = 'https://mont-roigmiami.cat'
// Informació permanent, no un acte.
const NO_ACTE_MIAMI = /^(cami natural|prova|prueba|test)\b/

interface RecursMiami {
  id: number
  title: string
  permalink: string
  meta_data: { fecha_inicio?: string; fecha_fin?: string }
}

// «27 de desembre» → la primera data a partir de `referencia` (sentit 1) o
// l'última fins a ella (-1); null si el text no és un dia.
function diaSenseAny(text: string, referencia: string, sentit: 1 | -1): string | null {
  const [, dia = '', mes = ''] = /^(\d{1,2}) (?:de |d['’])(\S+)$/.exec(text.trim()) ?? []
  const numero = MESOS.split(' ').indexOf(normalitza(mes)) + 1
  if (!numero) return null
  const any = Number(referencia.slice(0, 4))
  const data = (a: number) => `${a}-${String(numero).padStart(2, '0')}-${dia.padStart(2, '0')}`
  if (sentit === 1) return data(any) >= referencia ? data(any) : data(any + 1)
  return data(any) <= referencia ? data(any) : data(any - 1)
}

async function baixaMiami(avui: string): Promise<Acte[]> {
  const pagina = await baixaText(`${MIAMI}/esdeveniments-llistat/?sort_by=fecha_inicio`, NAVEGADOR)
  const nonce = /"nonce":"([0-9a-f]+)"/.exec(pagina)?.[1]
  if (!nonce) throw new Error('la pàgina d’actes ha canviat')
  const resposta = JSON.parse(
    await baixaText(`${MIAMI}/wp-admin/admin-ajax.php`, {
      method: 'POST',
      headers: { ...NAVEGADOR.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        action: 'load_filtered_resources',
        nonce,
        config_id: 'esdeveniments',
        filters: '{}',
        sort_by: 'fecha_inicio',
        sort_order: 'ASC',
        lang: 'ca',
        page: '1',
        posts_per_page: '-1',
      }).toString(),
    })
  ) as { data?: { resources?: RecursMiami[] } }
  const recursos = resposta.data?.resources
  if (!recursos) throw new Error('la resposta del llistat ha canviat')

  const resultats: Acte[] = []
  for (const r of recursos) {
    const titol = netejaTitol(r.title)
    if (NO_ACTE_MIAMI.test(normalitza(titol))) continue
    const { fecha_inicio: primer = '', fecha_fin: ultim = primer } = r.meta_data
    const dataFi = diaSenseAny(ultim || primer, avui, 1)
    const dataInici = dataFi && diaSenseAny(primer, dataFi, -1)
    if (!dataFi || !dataInici) continue
    const fitxa = JSON.parse(
      await baixaText(`${MIAMI}/wp-json/wp/v2/infotourist_event/${r.id}`, NAVEGADOR)
    ) as { content: { rendered: string } }
    const text = textPla(fitxa.content.rendered)
    const hora =
      /(?:Data\s*:[^|]{0,60}?a les|Hora d['’]in\w*\s*:)\s*(\d{1,2})(?:[.:](\d\d))?\s*h/.exec(text)
    const lloc =
      /Ubicació\s*:\s*(.{3,80}?)(?=\s+(?:Consulta|I ?nf|Més|Preu|Data|Hora|Inscripc)|$)/.exec(
        text
      )?.[1]
    resultats.push({
      titol,
      dataInici,
      dataFi,
      horaInici: hora ? horaDe(`${(hora[1] ?? '').padStart(2, '0')}:${hora[2] ?? '00'}`) : null,
      horaFi: null,
      lloc: lloc ? netejaTitol(lloc) : null,
      municipiCodi: '430923',
      font: `${FONT}-miami`,
      fontId: `mrm-${r.id}`,
      fontNom: 'Turisme de Mont-roig del Camp i Miami Platja',
      fontUrl: r.permalink,
      text,
    })
  }
  return resultats
}

// --------------------------------------------------------------------------
// Fira de Reus

async function baixaFiraReus(): Promise<EsdevenimentCru[]> {
  const html = await baixaText(
    'https://www.firareus.com/calendari-activitats-auditori-convencio-fira/',
    NAVEGADOR
  )
  const inici = html.indexOf('>Esdeveniments</p>')
  const fi = html.indexOf('Esdeveniments realitzats')
  if (inici < 0 || fi < inici) throw new Error('la pàgina del calendari ha canviat')
  const iso = (data: string) => data.split('-').reverse().join('-')
  return [
    ...html
      .slice(inici, fi)
      .matchAll(
        /<a style="display: block" href="([^"]+)" title="([^"]+)">[\s\S]*?<div class="t-secundari">(\d\d-\d\d-\d{4})(?: a (\d\d-\d\d-\d{4}))?</g
      ),
  ].map(([, url = '', titol = '', primer = '', ultim = primer]) => ({
    titol: netejaTitol(titol),
    dataInici: iso(primer),
    dataFi: iso(ultim),
    horaInici: null,
    horaFi: null,
    lloc: 'Fira de Reus',
    municipiCodi: REUS,
    font: `${FONT}-fira-reus`,
    fontId: `fira-${url.split('/').filter(Boolean).pop()}`,
    fontNom: 'Fira de Reus',
    fontUrl: url,
  }))
}

// --------------------------------------------------------------------------
// Canal Reus (The Events Calendar), amb algun acte de comarques veïnes. El poble pot anar al títol
// («Nadal | Castellvell del Camp»); si hi sobra, no hi és.

async function baixaCanalReus(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://canalreus.cat',
      font: `${FONT}-canal-reus`,
      fontNom: 'Canal Reus',
      // «Teatre Bartrina», a «Plaça del Teatre, 1».
      municipi: ({ city, venue }) =>
        city ? (municipiDelText(`${city} ${venue ?? ''}`) ?? undefined) : null,
    },
    avui
  )
  return actes.map((a) => {
    const [titol = '', poble] = a.titol.split('|').map((part) => part.trim())
    const municipi = poble ? municipiBaixCamp(poble) : null
    return municipi ? { ...a, titol, municipiCodi: a.municipiCodi ?? municipi } : a
  })
}

// --------------------------------------------------------------------------
// Notícies

// Les Borges: tres notícies per pàgina, amb la data de publicació en lletres.
async function noticiesBorges(): Promise<Entrada[]> {
  const html =
    (await baixaText(`${BORGES}/noticies`, NAVEGADOR)) +
    (await baixaText(`${BORGES}/noticies?page=1`, NAVEGADOR))
  const noticies = html
    .split('<article')
    .slice(1)
    .flatMap((article) => {
      const [, cami = '', titol = ''] = /<h3><a href="([^"]+)">([\s\S]*?)<\/a>/.exec(article) ?? []
      const [, dia = '', mes = '', any] =
        /fa-calendar"><\/em>\s*(\d{1,2}) (\S+) (\d{4})/.exec(article) ?? []
      const numMes = MESOS.split(' ').indexOf(normalitza(mes)) + 1
      if (!cami || !any || !numMes) return []
      return {
        id: cami.split('/').at(-1)!,
        titol: textPla(titol),
        url: `${BORGES}${cami}`,
        data: `${any}-${String(numMes).padStart(2, '0')}-${dia.padStart(2, '0')}`,
        text: textNet(/<p>[\s\S]*?<\/div>/.exec(article)?.[0] ?? ''),
      }
    })
  if (!noticies.length) throw new Error('la llista de notícies ha canviat')
  return noticies
}

const AMB_WORDPRESS: MunicipiPlone[] = [
  AMB_TRIBE['mont-roig']!,
  AMB_TRIBE.riudecols!,
  AMB_TRIBE.almoster!,
  { codi: '430038', nom: "l'Albiol", base: 'https://albiol.cat' },
  { codi: '430332', nom: 'Botarell', base: 'https://www.botarell.cat' },
  { codi: '430424', nom: 'Castellvell del Camp', base: 'https://castellvelldelcamp.cat' },
  { codi: '431166', nom: 'Prades', base: 'https://prades.cat' },
  { codi: '431188', nom: 'Pratdip', base: 'https://pratdip.cat' },
  { codi: '431270', nom: 'Riudecanyes', base: 'https://www.riudecanyes.cat' },
  { codi: SELVA, nom: 'la Selva del Camp', base: 'https://laselvadelcamp.cat' },
]

// L'agenda de Capafonts és buida, i la de Riudoms, abandonada.
const AMB_DRUPAL: (MunicipiPlone & { noticies?: number })[] = [
  ...Object.values(AMB_DIPUTACIO),
  { codi: '430398', nom: 'Capafonts', base: 'https://capafonts.cat' },
  { codi: '431299', nom: 'Riudoms', base: 'https://www.riudoms.cat' },
]

const web = ({ codi, nom }: MunicipiPlone, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom: nomAjuntament(nom),
  baixa,
})
const NOTICIES: WebNoticies[] = [
  ...AMB_WORDPRESS.map((m) => web(m, (des) => entradesWordPress(m.base, 'posts', des))),
  ...AMB_DRUPAL.map((m) =>
    web(m, () => noticiesRss(`${m.base}/inici/noticies/feed/${m.noticies ?? 10}`))
  ),
  web(AMB_DIPUTACIO_NOVA.borges!, noticiesBorges),
  web(VANDELLOS, () => noticiesPlone(VANDELLOS.base)),
  web({ codi: '430094', nom: 'Alforja', base: ALFORJA }, noticiesAlforja),
]
// A Vinyols, cada acte de Nadal és una notícia «AGENDA NADALENCA», que per a esActe és un programa.
const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    (n) => esActe({ ...n, titol: n.titol.replace(/^agenda /i, '') }) && !TRAMITS.test(n.titol)
  )

// --------------------------------------------------------------------------

const agregador = (nom: string, avui: string) => ({
  font: `${FONT}-${nom}`,
  avui,
  municipiDe: municipiBaixCamp,
})

export const BAIX_CAMP: Comarca = {
  codi: CODI,
  fonts: [
    ['reus', baixaReus],
    [
      'cambrils',
      async () => {
        const actes = await baixaPlone(
          {
            ...CAMBRILS,
            ical: `${CAMBRILS.base}/ca/actualitat/que-fer-agenda/@@event_listing_ical?mode=future`,
          },
          `${FONT}-cambrils`
        )
        // «00:00–02:30» són els espectacles sense hora.
        return directesOFitxes(
          actes.map((a) => (a.horaInici === '00:00' ? { ...a, horaInici: null, horaFi: null } : a))
        )
      },
    ],
    [
      'cambrils-noticies',
      (avui) =>
        noticies(
          [web(CAMBRILS, () => noticiesPlone(CAMBRILS.base))],
          `${FONT}-cambrils-noticies`,
          avui
        ),
    ],
    ['cambrils-turisme', async (avui) => directesOFitxes(await baixaCambrilsTurisme(avui))],
    [
      'vandellos',
      async () => {
        const actes = await baixaPlone(VANDELLOS, `${FONT}-vandellos`)
        return directesOFitxes(actes.map(netejaVandellos))
      },
    ],
    [
      'hospitalet',
      async () => {
        const base = 'https://www.hospitalet-valldellors.cat'
        const actes = await baixaPlone(
          { ...VANDELLOS, base, ical: `${base}/ca/agenda/@@event_listing_ical?mode=future` },
          `${FONT}-hospitalet`
        )
        return directesOFitxes(actes).map((a) => ({
          ...a,
          fontNom: "Turisme de l'Hospitalet de l'Infant",
        }))
      },
    ],
    ['selva', async () => directesOFitxes(await baixaSelva())],
    ...Object.entries(AMB_TRIBE).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async (avui) =>
        directesOFitxes(
          await baixaTribe(
            {
              base: m.base,
              font: `${FONT}-${nom}`,
              fontNom: nomAjuntament(m.nom),
              prefix: `tec-${m.codi}`,
              municipi: () => m.codi,
            },
            avui
          )
        ),
    ]),
    ['miami', async (avui) => directesOFitxes(await baixaMiami(avui))],
    ['albiol', async (avui) => directesOFitxes(await baixaAlbiol(avui))],
    ['alforja', async () => directesOFitxes(await baixaAlforja())],
    ...Object.entries(AMB_DIPUTACIO).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async (avui) => directesOFitxes(await baixaDiputacio(m, `${FONT}-${nom}`, avui)),
    ]),
    ...Object.entries(AMB_DIPUTACIO_NOVA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async (avui) => directesOFitxes(await baixaDiputacioNova(m, `${FONT}-${nom}`, avui, m.cami)),
    ]),
    ['noticies', (avui) => noticies(NOTICIES, `${FONT}-noticies`, avui)],
    ['fira-reus', async () => directesOFitxes(await baixaFiraReus())],
    // L'Associació de Concerts també en fa a Vila-seca: aquests no són de la comarca.
    [
      'concerts-reus',
      async (avui) =>
        directesOFitxes(
          await baixaTribe(
            {
              base: 'https://associacioconcertsreus.cat',
              font: `${FONT}-concerts-reus`,
              fontNom: 'Associació de Concerts de Reus',
              prefix: 'tec-acr',
              municipi: ({ city }) => municipiBaixCamp(city ?? '') ?? undefined,
            },
            avui
          )
        ),
    ],
    ['canal-reus', async (avui) => directesOFitxes(await baixaCanalReus(avui))],
    [
      'generalitat',
      (avui) =>
        baixaGeneralitat({
          font: `${FONT}-generalitat`,
          avui,
          municipiDe: municipiDelText,
          comarca: CODI,
        }),
    ],
    [
      'surtdecasa',
      (avui) =>
        baixaSurtdecasa({ ...agregador('surtdecasa', avui), edicio: 'camp', perLlegir: true }),
    ],
    [
      'patronat',
      async (avui) => directesOFitxes(await baixaCostaDaurada(agregador('patronat', avui))),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            ...agregador('femturisme', avui),
            ubicacions: ['baix-camp', 'reus', 'cambrils', 'prades'],
          })
        ),
    ],
  ],
  parcials: [`${FONT}-noticies`, `${FONT}-cambrils-noticies`], // només les que han sortit fa poc
  pobleDe: pobleBaixCamp,
  municipiDe: municipiBaixCamp,
  llocDe: llocBaixCamp,
  // «Cap d'Any a Riudecanyes», «Cavalcada de Reis | Reus».
  enCatala: (titol) =>
    normalitza(titol)
      .replace(/ (?:\| )?(?:a |de )?(?:cambrils|reus|riudecanyes|riudoms|vandellos)\b/g, '')
      .trim(),
  // Cada dia n'hi ha uns quants.
  generics:
    'cicle cinema concert conte dart espectacle familia festival fortuny fotografia gaudi intransferible lectura ludoteca mercat musica personal reial taller teatre visita'.split(
      ' '
    ),
  // Un pub, un cinema i un monument que explota una societat.
  privats: /\bbeach point\b|\bcasa nav[aà]s\b|\bcinema rambla de l.art\b/i,
}
