// Les fonts de l'agenda d'Osona, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Webs de la Diputació de Barcelona: agenda (`baixaWebDiba`) i notícies (canal RSS). Calldetenes té
//    l'agenda a /lactualitat/agenda.
//  - Vic: Plone amb llistat propi, de 40 en 40. Les exposicions només hi porten l'inici: la fi i les
//    hores són a la fitxa. Dels centres cívics, fora els tallers de cada setmana.
//  - Torelló: The Events Calendar.
//  - Centelles: un XML amb tot l'històric, un element per acte i dia.
//  - Taradell: llistat propi, paginat, sense l'any.
//  - Tona: el calendari del seu WordPress, un mes per petició.
//  - Manlleu: l'agenda d'El Ter.net, que és la que enllaça l'Ajuntament.
//  - Sant Pere de Torelló (ISO-8859-1), l'Esquirol (Drupal) i Viladrau (Drupal).
//  - L'Atlàntida (Vic): la programació pròpia, amb les sessions en un atribut. Fora les escolars.
//  - Cicle Gaudí, dades obertes de la Diputació (turisme i biblioteques), Generalitat, femturisme i
//    Surt de Casa.
//
// L'Agenda Osona del Consell Comarcal no hi és: el seu robots.txt no deixa entrar cap robot. Tampoc Sant
// Martí de Centelles (l'agenda no té res de nou).
//
// El servidor de staging no arriba a res del que allotja la Diputació, ni a Manlleu, i Vic i femturisme
// el bloquegen: aquestes fonts, i Surt de Casa, les baixa l'ordinador de l'usuari (recull.sh).

import { fetchAmbReintents } from './xarxa'
import type { Acte } from './acte'
import { baixaCicleGaudi, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import { esActe, espera, netejaTitol, normalitza, slug, type MunicipiPlone } from './agenda-comu'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import { baixaDadesDiba, baixaWebDiba } from './agenda-connectors-barcelona'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  noticiesRss,
  perLlegir,
  suma,
  TRAMITS,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesEnCatala, datesProperes } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import { llocOsona, municipiOsona, MUNICIPIS_OSONA, nomOsona, pobleOsona } from './pobles-osona'

const CODI = 'osona'
const FONT = `agenda-${CODI}`

const CENTELLES = '080673'
const MANLLEU = '081120'
const SANT_PERE = '082331'
const ESQUIROL = '082541'
const TARADELL = '082785'
const TONA = '082830'
const TORELLO = '082858'
const VIC = '082981'
const VILADRAU = '172207'

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomOsona(codi),
  base,
})

// El nom de cada una és també el de la seva font.
const AMB_DIBA: Record<string, MunicipiPlone> = {
  balenya: municipi('080174', 'https://www.balenya.cat'),
  brull: municipi('080266', 'https://www.elbrull.cat'),
  calldetenes: municipi('080370', 'https://www.calldetenes.cat'),
  folgueroles: municipi('080832', 'https://www.folgueroles.cat'),
  gurb: municipi('081000', 'https://www.gurb.cat'),
  malla: municipi('081115', 'https://www.malla-osona.cat'),
  'masies-roda': municipi('081167', 'https://www.lesmasiesderoda.cat'),
  'masies-voltrega': municipi('081173', 'https://www.lesmasiesdevoltrega.cat'),
  muntanyola: municipi('081290', 'https://www.muntanyola.cat'),
  montesquiu: municipi('081311', 'https://www.montesquiu.cat'),
  oris: municipi('081509', 'https://www.oris.cat'),
  roda: municipi('081831', 'https://www.rodadeter.cat'),
  'sant-agusti': municipi('081957', 'https://www.santagustidellucanes.cat'),
  'sant-bartomeu': municipi('081995', 'https://www.sbg.cat'),
  'sant-boi': municipi('082016', 'https://www.santboidellucanes.cat'),
  'sant-hipolit': municipi('082153', 'https://www.santhipolitdevoltrega.cat'),
  'sant-julia': municipi('082205', 'https://www.vilatorta.cat'),
  'sant-quirze': municipi('082378', 'https://www.ajsantquirze.cat'),
  'sant-sadurni': municipi('082418', 'https://www.santsadurnidosormort.cat'),
  'sant-vicenc': municipi('082652', 'https://santvicencdetorello.cat'),
  'santa-cecilia': municipi('082439', 'https://www.santacecilia.cat'),
  'santa-eugenia': municipi('082460', 'https://www.santaeugenia.cat'),
  'santa-eulalia': municipi('082476', 'https://www.santaeulaliariuprimer.cat'),
  'santa-maria': municipi('082536', 'https://www.santamariabesora.cat'),
  seva: municipi('082690', 'https://www.seva.cat'),
  sora: municipi('082726', 'https://www.sora.cat'),
  tavernoles: municipi('082750', 'https://www.tavernoles.cat'),
  tavertet: municipi('082802', 'https://www.tavertet.cat'),
  rupit: municipi('089019', 'https://www.rupitpruit.cat'),
  vilanova: municipi('083036', 'https://www.vilanovadesau.cat'),
}
const CAMINS: Record<string, string> = { calldetenes: '/lactualitat/agenda' }
// Sense canal de notícies.
const SENSE_RSS = new Set(['roda', 'sant-vicenc'])

// El que no és cap acte: serveis, i classes i grups de cada setmana.
const SERVEIS =
  /\bbibliobus\b|oficina mobil|unitat mobil|caixer mobil|\bbanca\b|caixabank|deixalleria|voluminosos|^(horari )?consultori\b|^classes? de\b|^curs (de|d.)\b|^ple (municipal|ordinari|extraordinari|de l)|\btancat\b|^canvi d.?horari|^(obertes les )?(pre)?inscripcio|^recollida |^servei |^pilates|^angles \+|recollida d.?escombraries|calendari .*banca/

const { directesOFitxes } = filtreDeFitxes({ serveis: SERVEIS, municipiDe: municipiOsona })

const vigent = (avui: string) => (a: { dataFi: string }) => a.dataFi >= avui

// --------------------------------------------------------------------------
// Vic

const WEB_VIC = 'https://www.vic.cat'
const FI_VIC = 400
// Vic talla amb un 403 qui li demana moltes pàgines seguides.
const ESPERA_VIC = 1500
// Dels centres cívics, el que no és un taller.
const DELS_CIVICS =
  /exposicio|mostra|concert|pessebr|teatre|espectacle|festa|xerrada|taula rodona|presentacio|concurs|cinema|fira/

interface TargetaVic {
  url: string
  titol: string
  data: string
}

async function targetesVic(): Promise<TargetaVic[]> {
  const targetes = new Map<string, TargetaVic>()
  for (let inici = 0; inici < FI_VIC; inici += 40) {
    const html = await baixaText(`${WEB_VIC}/ciutat/agenda?b_start:int=${inici}`, NAVEGADOR)
    const abans = targetes.size
    for (const tros of html.split(/<article class="height-100 eventItem2/).slice(1)) {
      const [, url = '', titol = ''] =
        /eventItem2__link[^>]*href="([^"]+)">([\s\S]*?)<\/a>/.exec(tros) ?? []
      const data = /datetime="(\d{4}-\d\d-\d\d)/.exec(tros)?.[1] ?? ''
      if (url) targetes.set(url, { url, titol: textPla(titol), data })
    }
    if (targetes.size === abans) break
    await espera(ESPERA_VIC)
  }
  if (!targetes.size) throw new Error('cap acte a l’agenda de Vic (ha canviat la pàgina?)')
  return [...targetes.values()]
}

async function baixaVic(avui: string): Promise<Acte[]> {
  const actes: Acte[] = []
  for (const { url, titol, data } of await targetesVic()) {
    if (url.includes('/ccvic/') && !DELS_CIVICS.test(normalitza(titol))) continue
    await espera(ESPERA_VIC)
    const html = await baixaFitxa(url)
    if (!html) continue
    // «2027-01-05T17:30:00+01:00 2027-01-05T20:00:00+01:00»: l'inici i la fi.
    const [inici, fi] = [
      ...html.matchAll(/>\s*(\d{4}-\d\d-\d\dT\d\d:\d\d):\d\d[+-]\d\d:\d\d/g),
    ].map((m) => m[1]!)
    const dataInici = inici?.slice(0, 10) ?? data
    const dataFi = fi?.slice(0, 10) ?? dataInici
    if (!dataFi || dataFi < avui) continue
    const text = textNet(/<main\b[\s\S]*?<\/main>/.exec(html)?.[0] ?? html)
    const lloc = /On\?\s*([\s\S]*?)\s*Quan\?/.exec(textPla(html))?.[1]?.trim()
    actes.push({
      titol,
      dataInici,
      dataFi,
      ...netejaHores(horaDe(inici), horaDe(fi), dataInici === dataFi),
      lloc: lloc && lloc.length < 100 ? lloc : null,
      municipiCodi: VIC,
      font: `${FONT}-vic`,
      fontId: `vic-${slug(new URL(url).pathname.split('/agenda/')[1] ?? titol)}`,
      fontNom: nomAjuntament('Vic'),
      fontUrl: url,
      cartell: /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? null,
      text,
    })
  }
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Torelló

async function baixaTorello(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://torello.cat',
      font: `${FONT}-torello`,
      fontNom: nomAjuntament('Torelló'),
      municipi: () => TORELLO,
    },
    avui
  )
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Centelles: un element per acte i dia.

const WEB_CENTELLES = 'https://www.centelles.cat/coneixer/agenda'

async function baixaCentelles(avui: string): Promise<Acte[]> {
  const xml = await baixaText(`${WEB_CENTELLES}/rss.xml`, NAVEGADOR)
  if (!xml.includes('<agenda>')) throw new Error('l’agenda de Centelles ha canviat')
  const files = [
    ...xml.matchAll(/<esdeveniment data='(\d\d)\/(\d\d)\/(\d{4})'[\s\S]*?<\/esdeveniment>/g),
  ]
    .map(([element, dia, mes, any]) => {
      const camp = (nom: string) =>
        new RegExp(`<${nom}>([\\s\\S]*?)</${nom}>`).exec(element)?.[1]?.trim() ?? ''
      return {
        data: `${any}-${mes}-${dia}`,
        titol: textPla(camp('titol')),
        text: [camp('horari').slice(0, 5), textNet(camp('descripcio'))].join(' ').trim(),
      }
    })
    .filter((f) => f.data >= avui && f.titol)
    .sort((a, b) => a.data.localeCompare(b.data))

  // El que dura uns quants dies seguits surt un cop per dia.
  const actes: ((typeof files)[number] & { dataFi: string })[] = []
  for (const f of files) {
    const anterior = actes.find(
      (a) => a.titol === f.titol && a.text === f.text && suma(a.dataFi, 1) === f.data
    )
    if (anterior) anterior.dataFi = f.data
    else actes.push({ ...f, dataFi: f.data })
  }
  const usats = new Map<string, number>()
  return actes.map((a) => {
    const base = `cen-${a.data}-${slug(a.titol)}`
    const n = (usats.get(base) ?? 0) + 1
    usats.set(base, n)
    const fontId = n > 1 ? `${base}-${n}` : base
    return perLlegir({
      titol: a.titol,
      dataInici: a.data,
      dataFi: a.dataFi,
      font: `${FONT}-centelles`,
      fontId,
      fontNom: nomAjuntament(nomOsona(CENTELLES)),
      fontUrl: `${WEB_CENTELLES}/agenda-i-exposicions?dia=${a.data}#${fontId}`,
      text: a.text,
    })
  })
}

// --------------------------------------------------------------------------
// Taradell: el llistat porta el dia, l'hora i el lloc, sense l'any.

const WEB_TARADELL = 'https://www.taradell.cat/actualitat'
const MESOS_LLARGS = /data_mt">([^<]+)</

async function baixaTaradell(avui: string): Promise<Acte[]> {
  const actes: Acte[] = []
  for (let pagina = 1; pagina <= 12; pagina++) {
    const html = await baixaText(
      `${WEB_TARADELL}/agenda${pagina > 1 ? `-${pagina}` : ''}.html`,
      NAVEGADOR
    )
    for (const grup of html.split('agenda-dia-grup').slice(1)) {
      const dia = /data_dia">(\d+)</.exec(grup)?.[1]
      const mes = MESOS_LLARGS.exec(grup)?.[1]
      if (!dia || !mes) continue
      const data = datesProperes(`${Number(dia)} de ${mes.toLowerCase()}`, avui)[0]?.dataInici
      if (!data) continue
      for (const tros of grup.split('c_unic_item_agenda').slice(1)) {
        const [, url = '', titol = ''] =
          /class="titol_agenda"><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(tros) ?? []
        if (!url) continue
        const detalls = textPla(/class="detalls_agenda">([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? '')
        const [primer = '', ...resta] = detalls.split('/').map((p) => p.trim())
        const hora = /^(\d{1,2})[:.](\d\d)/.exec(primer)
        const lloc = (hora ? resta : [primer, ...resta]).find(
          (p) => p && !/^organitzat|€|^gratu/i.test(p)
        )
        actes.push({
          titol: textPla(titol),
          dataInici: data,
          dataFi: data,
          horaInici: hora ? horaDe(`${hora[1]!.padStart(2, '0')}:${hora[2]}`) : null,
          horaFi: null,
          lloc: lloc ?? null,
          municipiCodi: TARADELL,
          font: `${FONT}-taradell`,
          fontId: `tar-${data}-${slug(textPla(titol))}`,
          fontNom: nomAjuntament('Taradell'),
          fontUrl: `${url}#${data}`,
          text: detalls,
        })
      }
    }
    if (!html.includes(`agenda-${pagina + 1}.html`)) break
  }
  if (!actes.length) throw new Error('cap acte a l’agenda de Taradell (ha canviat la pàgina?)')
  return directesOFitxes(actes.filter(vigent(avui)))
}

// --------------------------------------------------------------------------
// Tona: el calendari, un mes per petició. El lloc és a la fitxa.

const MESOS_TONA = 6

async function baixaTona(avui: string): Promise<Acte[]> {
  const actes = new Map<string, { titol: string; dates: string[]; hora: string }>()
  const [any = 0, mes = 0] = avui.split('-').map(Number)
  for (let i = 0; i < MESOS_TONA; i++) {
    const dia = new Date(Date.UTC(any, mes - 1 + i, 1))
    const url =
      'https://tona.cat/wp-admin/admin-ajax.php?action=townblock_get_month_events' +
      `&year=${dia.getUTCFullYear()}&month=${dia.getUTCMonth() + 1}` +
      '&postType=event&dateMetaKey=start_date&endDateMetaKey=end_date&postsToShow=100&startWeekOn=1'
    const { success, data } = JSON.parse(await baixaText(url, NAVEGADOR)) as {
      success: boolean
      data: { events: Record<string, { title: string; permalink: string; time?: string }[]> }
    }
    if (!success) throw new Error('el calendari de Tona ha canviat')
    for (const [numero, llista] of Object.entries(data.events ?? {})) {
      const data_ = `${dia.toISOString().slice(0, 8)}${numero.padStart(2, '0')}`
      if (data_ < avui) continue
      for (const e of llista) {
        const acte = actes.get(e.permalink) ?? {
          titol: textPla(e.title),
          dates: [],
          hora: e.time ?? '',
        }
        acte.dates.push(data_)
        actes.set(e.permalink, acte)
      }
    }
  }
  const resultats: Acte[] = []
  for (const [url, { titol, dates, hora }] of actes) {
    if (SERVEIS.test(normalitza(titol)) || /recollida|no hi haura/.test(normalitza(titol))) continue
    const html = await baixaFitxa(url)
    const cos = /<main\b[\s\S]*?<\/main>/.exec(html ?? '')?.[0] ?? ''
    dates.sort()
    resultats.push(
      perLlegir({
        titol,
        dataInici: dates[0]!,
        dataFi: dates.at(-1)!,
        font: `${FONT}-tona`,
        fontId: `tona-${new URL(url).pathname.split('/').filter(Boolean).at(-1)}`,
        fontNom: nomAjuntament(nomOsona(TONA)),
        fontUrl: url,
        text: `${hora} ${textNet(cos.replace(/<nav\b[\s\S]*?<\/nav>/g, ''))}`.trim(),
      })
    )
  }
  return resultats
}

// --------------------------------------------------------------------------
// Manlleu: l'agenda d'El Ter.net.

const WEB_ELTER = 'https://www.elter.net/agenda/'

async function baixaElTer(avui: string): Promise<Acte[]> {
  const html = await baixaText(WEB_ELTER, NAVEGADOR)
  const trossos = html.split(/<div id=['"]acte(?=\d)/).slice(1)
  if (!trossos.length) throw new Error('cap acte a El Ter (ha canviat la pàgina?)')
  const any = Number(avui.slice(0, 4))
  const actes = trossos.flatMap((tros): Acte[] => {
    const camp = (classe: string) =>
      textPla(
        new RegExp(`itemAgendaNou${classe}['"][^>]*>([\\s\\S]*?)</div>`).exec(tros)?.[1] ?? ''
      )
    const id = /^\d+/.exec(tros)?.[0]
    const titol = camp('Titol')
    const quan = camp('Data')
    // «Del 23 d'abril de 2026 al …» porta l'any; «dissabte 2 de gener, 18:00», no. Un «Del 12 de
    // desembre al 5 de gener» llegit al gener ve de l'any passat.
    const del = /^del /i.test(quan)
    // Només és de l'any passat si així encara dura i no passa de mig any.
    const passat = del ? datesEnCatala(quan, any - 1)[0] : undefined
    const data =
      passat && passat.dataFi >= avui && passat.dataFi <= suma(passat.dataInici, 180)
        ? passat
        : del
          ? datesEnCatala(quan, any)[0]
          : datesProperes(quan.replace(/,.*$/, ''), avui)[0]
    if (!id || !titol || !data || data.dataFi < avui) return []
    const hora = /(\d{1,2}):(\d\d)$/.exec(quan)
    const desc = /itemAgendaNouDesc\d+['"]?[^>]*>([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? ''
    return [
      {
        titol,
        dataInici: data.dataInici,
        dataFi: data.dataFi,
        horaInici: hora ? horaDe(`${hora[1]!.padStart(2, '0')}:${hora[2]}`) : null,
        horaFi: null,
        lloc: camp('Lloc') || null,
        municipiCodi: MANLLEU,
        font: `${FONT}-manlleu`,
        fontId: `elter-${id}-${data.dataInici}`,
        fontNom: 'El Ter.net (Manlleu)',
        fontUrl: `${WEB_ELTER}#acte${id}`,
        cartell: /src=['"]([^'"]*\/agenda\/[^'"]+)['"]/.exec(tros)?.[1] ?? null,
        text: textNet(desc),
      },
    ]
  })
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Sant Pere de Torelló: «Data inici: 31/12 23:30h», sense l'any.

const WEB_SANT_PERE = 'http://www.stpere.cat/agenda.php'

// La data més propera a avui.
function diaProper(dia: string, mes: string, avui: string): string {
  const any = Number(avui.slice(0, 4))
  const distancia = (d: string) => Math.abs(Date.parse(d) - Date.parse(avui))
  return [any - 1, any, any + 1]
    .map((a) => `${a}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`)
    .sort((a, b) => distancia(a) - distancia(b))[0]!
}

async function baixaSantPere(avui: string): Promise<Acte[]> {
  const res = await fetchAmbReintents(WEB_SANT_PERE, 3, NAVEGADOR)
  if (!res.ok) throw new Error(`Error ${res.status} baixant ${WEB_SANT_PERE}`)
  const html = new TextDecoder('latin1').decode(await res.arrayBuffer())
  const actes: Acte[] = []
  for (const tros of html.split('border-bottom:1px dotted').slice(1)) {
    const titol = textPla(/<b>([\s\S]*?)<\/b>/.exec(tros)?.[1] ?? '')
    const inici = /Data inici:<\/b>\s*(\d{1,2})\/(\d{1,2})/.exec(tros)
    const fi = /Data fi:<\/b>\s*(\d{1,2})\/(\d{1,2})/.exec(tros)
    if (!titol || !inici) continue
    const dataInici = diaProper(inici[1]!, inici[2]!, avui)
    const dataFi = fi ? diaProper(fi[1]!, fi[2]!, avui) : dataInici
    if (dataFi < avui) continue
    actes.push(
      perLlegir({
        titol,
        dataInici,
        dataFi,
        font: `${FONT}-sant-pere`,
        fontId: `stp-${dataInici}-${slug(titol)}`,
        fontNom: nomAjuntament(nomOsona(SANT_PERE)),
        fontUrl: `${WEB_SANT_PERE}#${dataInici}-${slug(titol)}`,
        text: textNet(tros.slice(tros.indexOf('>') + 1)),
      })
    )
  }
  return actes
}

// --------------------------------------------------------------------------
// L'Esquirol: els propers a dalt i els passats a sota, amb la data en un atribut.

const WEB_ESQUIROL = 'https://lesquirol.cat'

async function baixaEsquirol(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${WEB_ESQUIROL}/ca/agenda`, NAVEGADOR)
  const trossos = html.split(/class="views-row /).slice(1)
  if (!trossos.length) throw new Error('cap acte a l’agenda de l’Esquirol (ha canviat la pàgina?)')
  return trossos.flatMap((tros): Acte[] => {
    const [, cami = '', titol = ''] =
      /<h5 property="schema:title"><a href="([^"]+)">([\s\S]*?)<\/a>/.exec(tros) ?? []
    const dates = [...tros.matchAll(/content="(\d{4}-\d\d-\d\d)T/g)].map((m) => m[1]!)
    const dataInici = dates[0]
    const dataFi = dates.at(-1)
    if (!cami || !dataInici || !dataFi || dataFi < avui) return []
    return [
      perLlegir({
        titol: textPla(titol),
        dataInici,
        dataFi,
        font: `${FONT}-esquirol`,
        fontId: `esq-${cami.split('/').at(-1)}`,
        fontNom: nomAjuntament(nomOsona(ESQUIROL)),
        fontUrl: `${WEB_ESQUIROL}${cami}`,
        cartell: /<img[^>]* src="([^"]+)"/.exec(tros)?.[1] ?? null,
        text: textNet(tros.replace(/^[^>]*>/, '').split('<div class="views-row')[0]!),
      }),
    ]
  })
}

// --------------------------------------------------------------------------
// Viladrau: el calendari enllaça una fitxa per acte, amb «Dimarts, 5 Gener, 2027».

const WEB_VILADRAU = 'https://www.viladrau.cat'

async function baixaViladrau(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${WEB_VILADRAU}/ca/agenda`, NAVEGADOR)
  const camins = new Set([...html.matchAll(/href="(\/ca\/agenda\/[^"#?]+)"/g)].map((m) => m[1]!))
  if (!camins.size) throw new Error('cap acte a l’agenda de Viladrau (ha canviat la pàgina?)')
  const actes: Acte[] = []
  for (const cami of camins) {
    const fitxa = await baixaFitxa(`${WEB_VILADRAU}${cami}`)
    if (!fitxa) continue
    const pla = textPla(fitxa)
    const quan = /\p{L}+, (\d{1,2}) (\p{L}+), (\d{4})/u.exec(pla)
    const titol = netejaTitol(textPla(/id="page-title">([\s\S]*?)<\/h1>/.exec(fitxa)?.[1] ?? ''))
    if (!quan || !titol) continue
    const data = datesEnCatala(`${quan[1]} de ${quan[2]!.toLowerCase()}`, Number(quan[3]))[0]
    if (!data || data.dataInici < avui) continue
    actes.push(
      perLlegir({
        titol,
        dataInici: data.dataInici,
        dataFi: data.dataFi,
        font: `${FONT}-viladrau`,
        fontId: `vld-${cami.split('/').at(-1)}`,
        fontNom: nomAjuntament(nomOsona(VILADRAU)),
        fontUrl: `${WEB_VILADRAU}${cami}`,
        cartell: /property="og:image" content="([^"]+)"/.exec(fitxa)?.[1] ?? null,
        // El de sota de «catagenda» són destacats que canvien.
        text: textNet(pla.slice(quan.index).split('catagenda:')[0]!.slice(0, 3000)),
      })
    )
  }
  return actes
}

// --------------------------------------------------------------------------
// L'Atlàntida

const WEB_ATLANTIDA = 'https://latlantidavic.cat/ca/tota-la-programacio-propia_3563'

async function baixaAtlantida(avui: string): Promise<Acte[]> {
  const html = await baixaText(
    `${WEB_ATLANTIDA}?view=grid&search=&month=&productionType=all&dates=upcoming`,
    NAVEGADOR
  )
  const trossos = html.split(/<article class="entry /).slice(1)
  if (!trossos.length) throw new Error('cap espectacle a l’Atlàntida (ha canviat la pàgina?)')
  const actes = trossos.flatMap((tros): Acte[] => {
    const titol = textPla(/class="main_production_title">([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? '')
    const url = /class="Link entry_link"[^>]*href="([^"]+)"/.exec(tros)?.[1]
    const sessions = /data-atlantida-sessions="([^"]*)"/.exec(tros)?.[1] ?? ''
    // Les funcions per a escoles no són obertes.
    if (
      !titol ||
      !url ||
      /anem al teatre|escolar/i.test(titol + (/data-cycles="([^"]*)"/.exec(tros)?.[1] ?? ''))
    )
      return []
    // Una fila per data, amb la primera hora de cada dia.
    const dies = new Map<string, string>()
    for (const [, dia = '', h = '', m = ''] of sessions.matchAll(
      /(\d{4}-\d\d-\d\d)-(\d\d)-(\d\d)/g
    ))
      if (dia >= avui && !dies.has(dia)) dies.set(dia, `${h}:${m}`)
    const summary = textPla(/class="summary">([\s\S]*?)<\/div>/.exec(tros)?.[1] ?? '')
    return [...dies].map(([dia, hora]) => ({
      titol,
      dataInici: dia,
      dataFi: dia,
      horaInici: horaDe(hora),
      horaFi: null,
      lloc: "L'Atlàntida",
      municipiCodi: VIC,
      font: `${FONT}-atlantida`,
      fontId: `atl-${url.split('_').at(-1)}-${dia}`,
      fontNom: "L'Atlàntida",
      fontUrl: `${url}#${dia}`,
      text: summary,
    }))
  })
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Notícies

const web = (codi: string, fontNom: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom,
  baixa,
})

// Notes del ple i de govern, i cròniques del que ja s'ha fet.
const NO_NOTICIA =
  /^(ple |comissi[oó] de govern|convocat[oò]ria|aprovaci[oó]|resultats? |selecci[oó] de personal|proc[eé]s selectiu|recull fotogr[aà]fic)|\b(ajuts?|beques)\b|ordenances|\bobres\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    (n) =>
      (esActe(n) || /^agenda (de |d')/i.test(n.titol)) &&
      !TRAMITS.test(n.titol) &&
      !NO_NOTICIA.test(n.titol)
  )

// --------------------------------------------------------------------------

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_OSONA }))

const SALES_GAUDI: [sala: string, municipiCodi: string][] = [
  ['centelles', CENTELLES],
  ['manlleu', MANLLEU],
  ['montesquiu', '081311'],
  ['santa-eugenia-de-berga', '082460'],
  ['sant-julia-de-vilatorta', '082205'],
  ['taradell', TARADELL],
  ['tavertet', '082802'],
  ['torello', TORELLO],
]

export const OSONA: Comarca = {
  codi: CODI,
  fonts: [
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const actes = await baixaWebDiba(m, `${FONT}-${nom}`, CAMINS[nom])
        // Santa Eulàlia publica dues fitxes iguals per dia, amb el mateix codi.
        return directesOFitxes([...new Map(actes.map((a) => [a.fontId, a])).values()])
      },
    ]),
    ['vic', baixaVic],
    ['torello', baixaTorello],
    ['centelles', baixaCentelles],
    ['taradell', baixaTaradell],
    ['tona', baixaTona],
    ['manlleu', baixaElTer],
    ['sant-pere', baixaSantPere],
    ['esquirol', baixaEsquirol],
    ['viladrau', baixaViladrau],
    ['atlantida', baixaAtlantida],
    [
      'noticies',
      (avui) =>
        noticies(
          Object.entries(AMB_DIBA)
            .filter(([nom]) => !SENSE_RSS.has(nom))
            .map(([, { codi, nom, base }]) =>
              web(codi, nomAjuntament(nom), () => noticiesRss(`${base}/rss/11/0/`))
            ),
          `${FONT}-noticies`,
          avui
        ),
    ],
    ['biblioteques', (avui) => deLaDiputacio('biblioteques', `${FONT}-biblioteques`, avui)],
    ['diputacio', (avui) => deLaDiputacio('turisme', `${FONT}-diputacio`, avui)],
    [
      'generalitat',
      async (avui) =>
        directesOFitxes(
          await baixaGeneralitat({
            comarca: CODI,
            font: `${FONT}-generalitat`,
            avui,
            municipiDe: municipiOsona,
          })
        ),
    ],
    [
      'gaudi',
      async () => {
        const sales = SALES_GAUDI.map(([sala, municipiCodi]) =>
          baixaCicleGaudi({ sala, municipiCodi, lloc: '', font: `${FONT}-gaudi` })
        )
        // La pàgina de la sala no diu on és.
        return (await Promise.all(sales)).flat().map((a) => ({ ...a, lloc: null }))
      },
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiOsona,
            ubicacions: [CODI],
          })
        ),
    ],
    [
      'surtdecasa',
      (avui) =>
        baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiOsona,
          edicio: 'centre',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`],
  pobleDe: pobleOsona,
  municipiDe: municipiOsona,
  llocDe: llocOsona,
  enCatala: normalitza,
  // A molts pobles hi ha pessebres, quines i pastorets alhora.
  generics:
    'anys roda biblioteca pilarin bayes episcopal cicle cinema club concert conte espectacle espai exposicio familia festa hora lectura llibre museu nadal pessebre presentacio reial sessio taller teatre visita xerrada mostra reis'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
