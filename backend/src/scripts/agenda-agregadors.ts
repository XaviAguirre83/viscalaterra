// Agregadors d'agenda que cobreixen més d'una comarca: cada importador els passa
// la seva manera de reconèixer un poble i només es queda els actes que ho són.
//
//  - costadaurada.info (Patronat de Turisme de la Diputació de Tarragona):
//    llistat HTML paginat; el recinte, només a la fitxa.
//  - femturisme.cat: el filtre `ubicacio` és per proximitat (barreja comarques);
//    el poble i les dates són al JSON-LD de cada fitxa. No porta hores.
//  - surtdecasa.cat: la data és text a la fitxa, i sovint hi ha el programa dia a
//    dia o l'enllaç al PDF (vegeu programa-pdf/). robots.txt demana 10 s entre peticions.
//  - pirineja.cat (Pirineu): la data de la capçalera és la de FI; l'inici d'un
//    acte de diversos dies surt al resum.
//  - ciclegaudi.cat: cada sala té una pàgina amb les properes sessions, una per mes.
//  - panxing.net (Cerdanya, Berguedà, Bages, Solsonès, Maresme): l'agenda del mes
//    d'una comarca en una sola pàgina de text.

import type { Acte } from './acte'
import {
  clauPoble,
  decodeEntitats,
  esRecinte,
  espera,
  netejaTitol,
  normalitza,
  senseMajuscules,
  slug,
  type EsdevenimentCru,
} from './agenda-comu'
import { baixaFitxa, baixaText, eventsLd, NAVEGADOR, textNet, textPla } from './agenda-connectors'
import { perLlegir as fitxaPerLlegir } from './agenda-fitxes'
import { datesEnCatala, datesProperes, endema, horariEnCatala, MESOS } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import { actesDelPdf } from './programa-pdf'

export interface FiltreAgregador {
  font: string
  avui: string
  // Codi del municipi d'un poble de la comarca; null si no n'és.
  municipiDe: (poble: string) => string | null
}

// --------------------------------------------------------------------------
// costadaurada.info

const COSTA_DAURADA = 'https://costadaurada.info'

// El recinte és la primera línia en negreta abans del codi postal.
function recinte(fitxa: string): string | null {
  const paragrafs = [...fitxa.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1] ?? '')
  const cp = paragrafs.findIndex((p) => /^43\d{3}\b/.test(textPla(p)))
  let primer: string | null = null
  for (let i = cp - 1; i >= 0; i--) {
    const p = (paragrafs[i] ?? '').trim()
    if (!p.startsWith('<strong>') || !p.endsWith('</strong>')) break
    primer = textPla(p)
  }
  return primer || null
}

export async function baixaCostaDaurada(o: FiltreAgregador): Promise<EsdevenimentCru[]> {
  const resultats: EsdevenimentCru[] = []
  for (let pagina = 0; pagina < 40; pagina++) {
    const html = await baixaText(`${COSTA_DAURADA}/agenda?page=${pagina}`, NAVEGADOR)
    for (const fila of html.split(/(?=<div class="views-row views-row-)/).slice(1)) {
      const [, cami = '', titol = ''] =
        /<h2><a href="(\/agenda\/[^"]+)"[^>]*>([^<]*)<\/a><\/h2>/.exec(fila) ?? []
      const municipi = /field-name-field-municipi[\s\S]*?field-item even">([^<]*)</.exec(fila)?.[1]
      const municipiCodi = municipi ? o.municipiDe(netejaTitol(municipi)) : null
      const dates = [...fila.matchAll(/content="(\d{4}-\d\d-\d\dT\d\d:\d\d)/g)].map((m) => m[1])
      const [inici, fi = inici] = dates
      if (!cami || !municipiCodi || !inici || !fi) continue
      const dataInici = inici.slice(0, 10)
      const dataFi = fi.slice(0, 10)
      if (dataFi < o.avui) continue
      const fitxa = await baixaText(`${COSTA_DAURADA}${cami}`, NAVEGADOR)
      await espera(200)
      resultats.push({
        titol: netejaTitol(titol),
        dataInici,
        dataFi,
        ...netejaHores(horaDe(inici), dates.length > 1 ? horaDe(fi) : null, dataInici === dataFi),
        lloc: recinte(fitxa),
        municipiCodi,
        font: o.font,
        fontId: `cd-${cami.slice('/agenda/'.length)}-${dataInici}`,
        fontNom: 'Costa Daurada (Patronat de Turisme)',
        fontUrl: `${COSTA_DAURADA}${cami}`,
      })
    }
    if (!html.includes('pager-next')) break
  }
  return resultats
}

// --------------------------------------------------------------------------
// femturisme.cat

export async function baixaFemturisme(
  o: FiltreAgregador & { ubicacions: string[] }
): Promise<EsdevenimentCru[]> {
  const fitxes = new Set<string>()
  for (const ubicacio of o.ubicacions) {
    const html = await baixaText(`https://femturisme.cat/agenda?ubicacio=${ubicacio}`, NAVEGADOR)
    for (const [, url = ''] of html.matchAll(
      /href="(https:\/\/femturisme\.cat\/agenda\/[a-z0-9-]+)"/g
    )) {
      fitxes.add(url)
    }
    await espera(500)
  }
  if (fitxes.size === 0) throw new Error('cap acte al llistat (ha canviat la pàgina?)')

  const resultats: EsdevenimentCru[] = []
  for (const url of fitxes) {
    // Un acte que es repeteix hi té un `Event` per data.
    const dates = eventsLd(await baixaText(url, NAVEGADOR))
    await espera(300)
    for (const [i, ev] of dates.entries()) {
      const adreca = ev.location?.address
      const poble = (typeof adreca === 'object' && adreca.addressLocality) || ev.location?.name
      const municipiCodi = poble ? o.municipiDe(poble) : null
      if (!ev.name || !ev.startDate || !poble || !municipiCodi) continue
      const dataInici = ev.startDate.slice(0, 10)
      const fi = (ev.endDate ?? ev.startDate).slice(0, 10)
      const dataFi = fi < dataInici ? dataInici : fi
      if (dataFi < o.avui) continue
      const nomRecinte = ev.location?.name
      resultats.push({
        titol: netejaTitol(ev.name),
        dataInici,
        dataFi,
        horaInici: null,
        horaFi: null,
        lloc:
          nomRecinte && clauPoble(nomRecinte) !== clauPoble(poble) ? netejaTitol(nomRecinte) : null,
        municipiCodi,
        font: o.font,
        fontId: `fem-${url.split('/').pop()}-${dataInici}`,
        fontNom: 'femturisme.cat',
        // L'enllaç distingeix les dates: les repetides s'hi reconeixen.
        fontUrl: i > 0 ? `${url}#${dataInici}` : url,
      })
    }
  }
  return resultats
}

// --------------------------------------------------------------------------
// surtdecasa.cat

const SURTDECASA = 'https://surtdecasa.cat'
const ESPERA_SURTDECASA = 10_000

interface Sessio {
  dataInici: string
  dataFi: string
  // Sense títol, la línia només diu on es fa l'acte de la fitxa.
  titol: string | null
  lloc: string | null
  horaInici: string | null
  horaFi: string | null
}

// El programa d'una fitxa: un paràgraf per dia («Dissabte 12 de desembre:») i una
// línia per acte, «21:30h | Teatre Municipal: Quinto», «18h | Encesa de llums» o
// «17h | Església de Sant Domènec», amb el títol a sota. Els que enllacen una altra
// fitxa ja surten al llistat, i els que van «tot seguit» són part de l'anterior.
function programaSurtdecasa(html: string, avui: string): Sessio[] {
  const sessions: Sessio[] = []
  for (const paragraf of html.split('</p>')) {
    const [cap = '', ...linies] = paragraf.split(/<br\s*\/?>/).filter((l) => textPla(l))
    const dia = textPla(cap).replace(/:$/, '')
    const dates = datesProperes(dia, avui)
    if (!dates.length && linies.some((l) => l.includes('|'))) {
      console.log(`  · surtdecasa, dia no reconegut: «${dia}»`)
    }
    for (const [i, linia] of linies.entries()) {
      const [hora = '', acte] = textPla(linia).split(/\s*\|\s*/)
      const horari = horariEnCatala(hora)
      if (!acte || !horari?.horaInici || linia.includes(`href="${SURTDECASA}/`)) continue
      const [, davant = '', darrere = ''] = /^([^:]+): (.+)$/.exec(acte) ?? []
      const sota = textPla(linies[i + 1] ?? '')
      let titol: string | null = acte
      let lloc: string | null = null
      if (esRecinte(davant)) {
        titol = darrere.charAt(0).toUpperCase() + darrere.slice(1)
        lloc = davant
      } else if (esRecinte(acte) || esRecinte(/\(([^)]+)\)$/.exec(acte)?.[1] ?? '')) {
        // «Schuss (Pista Llarga)»: el recinte pot anar entre parèntesis.
        titol = sota && !sota.includes('|') ? sota : null
        lloc = acte
      }
      for (const { dataInici, dataFi } of dates) {
        // L'horari de cada dia no és l'inici i la fi d'un acte de diversos dies.
        const { horaInici, horaFi } =
          dataInici === dataFi ? horari : { horaInici: null, horaFi: null }
        sessions.push({ dataInici, dataFi, titol, lloc, horaInici, horaFi })
      }
    }
  }
  return sessions
}

// «Consulta totes les activitats aquí (enllaç PDF)». De vegades n'hi ha més d'un.
function programesEnPdf(html: string): string[] {
  const urls = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter(([, url = '', text = '']) => /\bpdf\b/i.test(text) || /\.pdf$/i.test(url))
    .map(([, url = '']) => decodeEntitats(url))
  return [...new Set(urls)]
}

export async function baixaSurtdecasa(
  o: FiltreAgregador & {
    edicio: 'camp' | 'pirineus' | 'barcelona' | 'centre' | 'ponent' | 'girona'
    // Només la fitxa, per llegir: el programa no es desglossa.
    perLlegir?: boolean
  }
): Promise<Acte[]> {
  const actes = new Map<string, { titol: string; municipiCodi: string }>()
  for (let pagina = 0; pagina < 10; pagina++) {
    const html = await baixaText(`${SURTDECASA}/${o.edicio}/agenda?page=${pagina}`, NAVEGADOR)
    await espera(ESPERA_SURTDECASA)
    for (const [, poble = '', cami = '', titol = ''] of html.matchAll(
      /<div class="localitat">([^<]*)<\/div>\s*<a href="(\/[a-z]+\/agenda\/\d{4}\/[^"]+)"><h3 class="ptitol-article">([\s\S]*?)<\/h3>/g
    )) {
      const municipiCodi = o.municipiDe(netejaTitol(poble))
      if (municipiCodi) actes.set(cami, { titol: textPla(titol), municipiCodi })
    }
    if (!html.includes(`agenda?page=${pagina + 1}`)) break
  }

  const resultats: Acte[] = []
  for (const [cami, { titol, municipiCodi }] of actes) {
    const fitxaId = cami.split('/').pop()
    const fitxa = await baixaText(`${SURTDECASA}${cami}`, NAVEGADOR)
    await espera(ESPERA_SURTDECASA)
    // El valor és al primer `field-item` del camp: el que ve després no sempre és
    // un altre camp amb el mateix marcatge.
    const cru = (nom: string) =>
      new RegExp(
        `field-name-field-${nom} [\\s\\S]*?<div class="field-item even">([\\s\\S]*?)</div>`
      ).exec(fitxa)?.[1] ?? ''
    const quan = textPla(cru('quan'))
    const any = Number(/\d{4}/.exec(cru('any'))?.[0])
    const dates = any ? datesEnCatala(quan, any) : []
    if (dates.length === 0) console.log(`  · surtdecasa, data no reconeguda: «${quan}» (${titol})`)
    // Un lloc que té pàgina a la web no és al camp «on»: hi ha l'enllaç en comptes seu.
    const lloc =
      textPla(cru('on') || (/ class='url-lloc'[^>]*>([^<]*)</.exec(fitxa)?.[1] ?? '')) || null

    const text = textNet(['quan', 'on', 'text-ag', 'programa'].map(cru).join(' '))
    if (o.perLlegir) {
      const [primera] = dates
      if (!primera) continue
      resultats.push(
        fitxaPerLlegir({
          titol,
          dataInici: primera.dataInici,
          dataFi: dates.at(-1)!.dataFi,
          font: o.font,
          fontId: `sdc-${fitxaId}`,
          fontNom: 'Surtdecasa',
          fontUrl: `${SURTDECASA}${cami}`,
          cartell: programesEnPdf(cru('programa'))[0],
          text,
        })
      )
      continue
    }

    // Si la fitxa enllaça el programa en PDF, a més de la fitxa en surt cada acte.
    const inici = dates[0]?.dataInici ?? ''
    const fi = dates.at(-1)?.dataFi ?? ''
    const programes = inici < fi ? programesEnPdf(cru('programa')) : []
    const llegits: Acte[][] = []
    const perLlegir: string[] = []
    for (const url of programes) {
      const actesPdf = await actesDelPdf(url, titol, inici, fi)
      if (!actesPdf) {
        perLlegir.push(url)
        continue
      }
      const web = new URL(url).hostname.replace(/^www\./, '')
      const comuns = { municipiCodi, font: o.font, fontNom: `Programa en PDF (${web})` }
      llegits.push(
        actesPdf.map(({ pagina, ...a }) => {
          const id = slug([a.dataInici, a.horaInici, a.titol].join(' ')).slice(0, 70)
          const fontUrl = `${url}#page=${pagina}&acte=${id}`
          return { ...a, ...comuns, fontId: `pdf-${fitxaId}-${id}`, fontUrl }
        })
      )
    }
    resultats.push(...llegits.flat())

    const programa = programaSurtdecasa(cru('programa'), o.avui)
    const sessions = dates.flatMap(({ dataInici, dataFi, hora }) => {
      const fitxa = { titol, lloc, dataInici, dataFi, horaInici: hora, horaFi: null }
      if (dataInici < dataFi) {
        // De diversos dies: la fitxa i, a més, cada acte del programa.
        const actesPrograma = programa.map((s) => {
          // Les 00.30 h del programa del dia 31 són ja del dia 1.
          const dia = (iso: string) => (s.horaInici && s.horaInici < '06:00' ? endema(iso) : iso)
          const dates = { dataInici: dia(s.dataInici), dataFi: dia(s.dataFi) }
          return { ...s, ...dates, titol: s.titol ?? titol }
        })
        return [{ ...fitxa, cartell: perLlegir.join(' ') || null }, ...actesPrograma]
      }
      // D'un dia: si el programa només hi té una línia, en diu l'hora i potser el lloc.
      const [unica, segona] = programa.filter((s) => s.dataInici === dataInici)
      if (hora || !unica || segona) return [fitxa]
      const { horaInici, horaFi } = unica
      return [{ ...fitxa, horaInici, horaFi, lloc: unica.lloc ?? lloc }]
    })
    const perDia = new Map<string, number>()
    for (const s of sessions) {
      const vegada = (perDia.get(s.dataInici) ?? 0) + 1
      perDia.set(s.dataInici, vegada)
      if (s.dataFi < o.avui) continue
      const id = vegada > 1 ? `${s.dataInici}-${vegada}` : s.dataInici
      resultats.push({
        ...s,
        municipiCodi,
        font: o.font,
        fontId: `sdc-${fitxaId}-${id}`,
        fontNom: 'Surtdecasa',
        // Una fitxa pot donar diversos actes: l'enllaç els distingeix.
        fontUrl: `${SURTDECASA}${cami}#${id}`,
        text,
      })
    }
  }
  return resultats
}

// --------------------------------------------------------------------------
// pirineja.cat

const PIRINEJA = 'https://www.pirineja.cat'

// Número del mes, sencer o abreujat («des.», «ag.»); 0 si no ho és.
const mes = (nom: string) =>
  nom ? MESOS.split(' ').findIndex((m) => m.startsWith(normalitza(nom).slice(0, 3))) + 1 : 0
const isoDe = (any: number, m: number, dia: number) =>
  `${any}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`

// «30 de des. 2026» → '2026-12-30'.
function dataPirineja(text: string): string | null {
  const m = /(\d{1,2}) (?:de |d[’'])([a-zç]+)\.? (\d{4})/i.exec(text)
  const numero = m ? mes(m[2] ?? '') : 0
  return m && numero ? isoDe(Number(m[3]), numero, Number(m[1])) : null
}

// Inici d'un acte de diversos dies escrit al títol o al resum: «De divendres 4 a dimecres
// 30 de desembre», «Del 14 de gener al 3 de juny», «Dissabte 15 i diumenge 16 de
// maig». null si només diu fins quan; `fi` si és d'un sol dia.
function iniciPirineja(resum: string, fi: string): string | null {
  const text = normalitza(resum)
  if (/\bfins\b/.test(text)) return null
  const setmana = '(?:(?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge) )?'
  const nomMes = `(${MESOS.replace(/ /g, '|')})`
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
  const inici = isoDe(numero > Number(fi.slice(5, 7)) ? anyFi - 1 : anyFi, numero, dia)
  return inici < fi ? inici : fi
}

export async function baixaPirineja(
  // `comarca`, com surt a l'adreça («alt-urgell»). `netejaLloc` treu el poble del
  // final del recinte.
  o: FiltreAgregador & { comarca: string; netejaLloc?: (lloc: string) => string }
): Promise<Acte[]> {
  const llista = await baixaText(`${PIRINEJA}/events/${o.comarca}/`, NAVEGADOR)
  const camins = new Set(
    [
      ...llista.matchAll(
        /href="(?:https:\/\/www\.pirineja\.cat)?(\/event\/([a-z-]+)\/[^"#?]+\.html)"/g
      ),
    ]
      // El llistat també porta destacats d'altres comarques.
      .filter((m) => m[2] === o.comarca)
      .map((m) => m[1] ?? '')
  )
  const resultats: Acte[] = []
  for (const cami of camins) {
    const html = await baixaFitxa(`${PIRINEJA}${cami}`)
    if (!html) continue
    const cap = html.slice(html.indexOf('<h1'))
    const camp = (classe: string) =>
      textPla(new RegExp(`<span class="${classe}">([\\s\\S]*?)</span>`).exec(cap)?.[1] ?? '')
    const dataFi = dataPirineja(camp('event-date-start'))
    if (!dataFi || dataFi < o.avui) continue
    // El JSON-LD d'aquesta web no sempre és vàlid: el resum es llegeix a part.
    const brut = /"@type": "Event",[\s\S]*?"description":\s*"((?:[^"\\]|\\.)*)"/.exec(html)?.[1]
    const resum = textPla(
      (brut ?? '')
        .replace(/\\u([0-9a-f]{4})/gi, (_, codi: string) => String.fromCharCode(parseInt(codi, 16)))
        .replace(/\\[nrt]/g, ' ')
        .replace(/\\(.)/g, '$1')
    )
    const titol = textPla(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(cap)?.[1] ?? '')
    const cos =
      /<div class="content-body inner-article-data">([\s\S]*?)<div class="metadata-body metadata-body-end/.exec(
        html
      )?.[1]
    const inici = iniciPirineja(`${titol}. ${resum}`, dataFi)
    const dataInici = inici ?? (o.avui < dataFi ? o.avui : dataFi)
    const lloc = camp('event-location-place')
    // En un acte de diversos dies l'hora de la capçalera no vol dir res, i quan el
    // resum no la repeteix sol ser la de publicació.
    const hora = horaDe(camp('event-time-start').replace(/ h$/, ''))
    const horaInici = hora && dataInici === dataFi && resum.includes(hora) ? hora : null
    resultats.push({
      titol,
      dataInici,
      dataFi,
      ...netejaHores(horaInici, null, dataInici === dataFi),
      municipiCodi: o.municipiDe(lloc) ?? o.municipiDe(titol),
      lloc: (o.netejaLloc?.(lloc) ?? lloc) || null,
      font: o.font,
      fontId: `pj-${/\/(\d+)\.html$/.exec(cami)?.[1]}`,
      fontNom: 'Pirineja.cat',
      fontUrl: `${PIRINEJA}${cami}`,
      iniciDesconegut: inici === null,
      // El resum només diu el dia: el programa, si n'hi ha, és al cos.
      text: cos ? `${resum} ${textNet(cos)}` : null,
    })
  }
  return resultats
}

// --------------------------------------------------------------------------
// panxing.net. Cada paràgraf porta la classe del que és: poble, tipus d'activitat
// (el títol, en majúscules), data i activitat («17 h • LLOC • text»). Hi ha textos
// enganxats: el títol següent al final d'una activitat, o l'hora següent al final
// d'un lloc.

// Informació pràctica: no diu quin acte és.
const PRACTIC =
  /^(\d|obert|entrad|preu|venda|cal |inscrip|m[ée]s info|places|aforament|gratu|activitat gratu|organitza|org\.|reserv|t\. )/i
const AMB_PROTAGONISTA =
  /^(concert|teatre|cinema|xerrada|conferencia|exposicio|presentacio|club de lectura)\b/

// El tipus sol pot ser massa genèric («QUINTO»): quan la primera frase de
// l'activitat el conté («Quinto de Nadal») o el completa, val com a títol. També quan el tipus és un
// apartat amb actes diferents («TALLERS»).
function titolPanxing(tipus: string, text: string, apartat: boolean): string {
  const frase = (text.split(/(?<=[.!?][”"»]?)\s*(?=[\p{Lu}“"«])/u)[0] ?? '').replace(/[.\s]+$/, '')
  const nom = senseMajuscules(tipus)
  // «“Contrabandistes del segle XXI”, a càrrec de…»
  const citat = /^[“"«]([^”"»]+)[”"»]/.exec(frase)?.[1]
  if (citat && frase.length > 90) return `${nom}: «${citat}»`
  if (!frase || frase.length > 120 || PRACTIC.test(frase)) return nom
  if (apartat) return frase
  const mots = normalitza(tipus)
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 4)
  const net = normalitza(frase)
  if (mots.length && mots.every((m) => new RegExp(`\\b${m}`).test(net))) return frase
  if (/^(?:de|dels?) (?!\d|dilluns|dimarts|dimecres|dijous|divendres|dissabte)/i.test(frase)) {
    return `${nom} ${frase.charAt(0).toLowerCase()}${frase.slice(1)}`
  }
  const cita = /^[“"«]/.test(frase) || AMB_PROTAGONISTA.test(normalitza(tipus))
  return cita && frase.length <= 90 ? `${nom}: ${frase}` : nom
}

export async function baixaPanxing(
  // `noms`: el del municipi de cada codi, per saber quan l'agenda parla d'un nucli.
  // `municipiDelText`: el d'un recinte («Ajuntament d'Urús»), per als apartats que no són un poble
  // («Parc Cadí Moixeró»).
  o: FiltreAgregador & {
    comarca: string
    noms: Record<string, string>
    municipiDelText?: (text: string) => string | null
  }
): Promise<Acte[]> {
  const url = `https://www.panxing.net/${o.comarca}/agenda-general/`
  const html = await baixaText(url, NAVEGADOR)
  const paragrafs = [
    ...html.matchAll(
      /<p class="(agenda-pueblo|tipus-activitat|agenda-data|agenda-activitat)">([\s\S]*?)<\/p>/g
    ),
  ].map((m) => ({ classe: m[1], text: textPla(m[2] ?? '') }))
  if (!paragrafs.some((p) => p.classe === 'agenda-data')) {
    throw new Error('la pàgina d’agenda ha canviat')
  }

  // Els tipus que són un apartat: tenen més d'una data, cadascuna amb el seu text.
  const textos = new Map<number, Set<string>>()
  const tipusDe: number[] = []
  for (const [i, { classe, text }] of paragrafs.entries()) {
    const mateix = classe === 'agenda-data' || classe === 'agenda-activitat'
    tipusDe[i] = mateix ? (tipusDe[i - 1] ?? i) : i
    if (classe !== 'agenda-activitat' || paragrafs[i - 1]?.classe !== 'agenda-data') continue
    const seus = textos.get(tipusDe[i]) ?? new Set()
    textos.set(tipusDe[i], seus.add(text))
  }
  const esApartat = (i: number) => (textos.get(tipusDe[i] ?? i)?.size ?? 0) > 1

  const resultats: Acte[] = []
  const vistos = new Map<string, number>()
  let poble = ''
  let municipiCodi: string | null = null
  let tipus = ''
  for (const [i, { classe, text }] of paragrafs.entries()) {
    if (classe === 'agenda-pueblo') {
      poble = text
      municipiCodi = o.municipiDe(text)
      tipus = ''
    } else if (classe === 'tipus-activitat') {
      // El títol d'un apartat, enganxat al del primer acte.
      tipus = text.replace(/^(?:ACTIVITATS DE NADAL|ALTRES ACTIVITATS)(?=\p{L})/u, '')
    } else if (classe === 'agenda-activitat') {
      tipus = /(?:^|[.!?)]|-)([\p{Lu}\d][\p{Lu}\d'’· ,-]{9,})$/u.exec(text)?.[1] ?? tipus
    } else if (tipus) {
      const fins = /^fins (?:al |a l['’])(.+)$/i.exec(text)?.[1]
      const dates = datesProperes(fins ?? text, o.avui)
      const seguent = paragrafs[i + 1]
      const activitat = seguent?.classe === 'agenda-activitat' ? seguent.text : ''
      // Els partits hi surten sense hora, i de vegades dos de seguits enganxats.
      if (!dates.length || /\bvs\b/i.test(activitat)) continue

      const sola = activitat.replace(/(?<=[.!?)])[\p{Lu}\d][\p{Lu}\d'’· ,-]{9,}$/u, '')
      const horari = horariEnCatala(sola)
      const parts = (horari ? horari.resta : sola)
        .split('•')
        .map((p) => p.trim())
        .filter((p) => p && !/^(matí|tarda|vespre)$/i.test(p))
      const treuHora = (t = '') =>
        t.replace(
          /(?:\bde |\bd['’])?\d{1,2}(?:[.:]\d\d)?(?: (?:a|i) \d{1,2}(?:[.:]\d\d)?)? ?h$/i,
          ''
        )
      const esLloc = !!parts[0] && treuHora(parts[0]) === treuHora(parts[0]).toUpperCase()
      const recinte = esLloc ? senseMajuscules(treuHora(parts[0]).trim()) : ''
      const codi = municipiCodi ?? o.municipiDelText?.(recinte) ?? null
      if (!codi) continue
      const resta = treuHora(parts[esLloc ? 1 : 0])
        .replace(/\s*\borg(?:anitza)?(?:\.:|[.:])?\s*:?\s.*$/i, '')
        .trim()
      // No hi ha cap camp per al preu: que l'aportació és voluntària ho diu el títol.
      const voluntaria = /aportació voluntària|taquilla inversa/i.test(sola)
      const titol =
        titolPanxing(tipus, resta, esApartat(i)) + (voluntaria ? ' (aportació voluntària)' : '')

      // En un nucli que no és el cap del municipi, el lloc diu quin és.
      const nucli =
        !municipiCodi || clauPoble(poble) === clauPoble(o.noms[codi] ?? '')
          ? ''
          : senseMajuscules(poble)
      const lloc =
        nucli && !normalitza(recinte).includes(normalitza(nucli))
          ? [recinte, nucli].filter(Boolean).join(', ')
          : recinte

      for (const d of dates) {
        const inici = horari?.endema ? endema(d.dataInici) : d.dataInici
        const dataFi = horari?.endema ? endema(d.dataFi) : d.dataFi
        if (dataFi < o.avui) continue
        const dataInici = fins ? o.avui : inici
        const base = `${slug(poble)}-${slug(tipus)}-${fins ? dataFi : dataInici}`
        const vegada = (vistos.get(base) ?? 0) + 1
        vistos.set(base, vegada)
        const id = vegada > 1 ? `${base}-${vegada}` : base
        resultats.push({
          titol,
          dataInici,
          dataFi,
          horaInici: horari?.horaInici ?? null,
          horaFi: horari?.horaFi ?? null,
          municipiCodi: codi,
          lloc: lloc || null,
          font: o.font,
          fontId: `panx-${id}`,
          fontNom: 'Pànxing',
          fontUrl: `${url}#${id}`,
          iniciDesconegut: !!fins,
        })
      }
    }
  }
  return resultats
}

// --------------------------------------------------------------------------
// ciclegaudi.cat

export async function baixaCicleGaudi(o: {
  sala: string // com surt a l'adreça
  font: string
  municipiCodi: string
  // null: la sala canvia, i la diu cada sessió.
  lloc: string | null
}): Promise<Acte[]> {
  const url = `https://ciclegaudi.cat/sales/${o.sala}/`
  const programa = (await baixaText(url, NAVEGADOR)).split('Programació i horaris')[1]
  if (!programa) throw new Error('la pàgina de la sala no porta el programa (ha canviat?)')
  // Cada sessió comença amb el títol de la pel·lícula en un <h5>.
  return programa.split(/(?=<h5\b)/).flatMap((tros) => {
    const titol = netejaTitol(textPla(/^<h5\b[^>]*>([\s\S]*?)<\/h5>/.exec(tros)?.[1] ?? ''))
    const quan = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,2}:\d{2})\s*h/.exec(textPla(tros))
    if (!titol || !quan) return []
    const [, dia, mes, any, hora] = quan
    const data = `${any}-${mes}-${dia}`
    const sala = /\d h\. (.+?)(?: Preus i descomptes|$)/.exec(textPla(tros))?.[1] ?? null
    return [
      {
        titol: `Cinema: ${titol} (Cicle Gaudí)`,
        dataInici: data,
        dataFi: data,
        horaInici: horaDe(hora!.padStart(5, '0')),
        horaFi: null,
        municipiCodi: o.municipiCodi,
        lloc: o.lloc ?? sala,
        font: o.font,
        fontId: `gaudi-${data}-${slug(titol)}`,
        fontNom: 'Cicle Gaudí',
        fontUrl: url,
      },
    ]
  })
}

// --------------------------------------------------------------------------
// EventPrime (WordPress), a la web de turisme d'algunes valls. El calendari es demana amb una crida
// interna, amb el codi que porta la pàgina. Només respon bé per anys naturals sencers: amb qualsevol
// altre rang, en falten. Les hores no són de fiar: tot va per llegir.

interface ActeEventPrime {
  event_id: number
  title: string
  start: string
  end: string
  image?: string
  event_url: string
}

export async function baixaEventPrime(o: {
  pagina: string
  font: string
  fontNom: string
  // El del `font_id`.
  prefix: string
  avui: string
}): Promise<Acte[]> {
  const html = await baixaText(o.pagina, NAVEGADOR)
  const nonce = /em_front_event_object\s*=\s*\{"_nonce":"([a-f0-9]+)"/.exec(html)?.[1]
  if (!nonce) throw new Error('no hi ha la configuració del calendari')
  const any = Number(o.avui.slice(0, 4))
  const perTitol = new Map<string, ActeEventPrime[]>()
  for (const a of [any, any + 1]) {
    const resposta = JSON.parse(
      await baixaText(`${new URL(o.pagina).origin}/wp-admin/admin-ajax.php`, {
        method: 'POST',
        headers: { ...NAVEGADOR.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          action: 'ep_get_calendar_event',
          security: nonce,
          start: `${a}-01-01`,
          end: `${a}-12-31`,
          // Hi ha pàgines que no en porten.
          args: /"event_attributes":(\{[^}]*\})/.exec(html)?.[1] ?? '',
          search_param: '',
        }).toString(),
      })
    ) as { data?: ActeEventPrime[] }
    if (!resposta.data) throw new Error('el calendari no torna cap llista')
    for (const acte of resposta.data) {
      // «[:ca]Festa de Sant Marc[:]»: les webs en més d'un idioma (qTranslate).
      const titol = netejaTitol(/\[:ca\]([\s\S]*?)\[:/.exec(acte.title)?.[1] ?? acte.title)
      perTitol.set(titol, [...(perTitol.get(titol) ?? []), acte])
    }
  }
  // Una visita de cada setmana hi té una fitxa per data, amb el mateix cartell: se'n fa una de sola,
  // amb totes les dates al títol. Si n'hi afegeixen cap, es torna a llegir.
  return [...perTitol].map(([titol, actes]) => {
    actes.sort((a, b) => a.start.localeCompare(b.start) || a.event_id - b.event_id)
    const dies = [...new Set(actes.map((a) => a.start.slice(0, 10)))]
    const darrer = actes.at(-1)!
    return fitxaPerLlegir({
      titol: dies.length > 1 ? `${titol} (${dies.join(', ')})` : titol,
      dataInici: dies[0]!,
      dataFi: actes
        .map((a) => a.end.slice(0, 10))
        .sort()
        .at(-1)!,
      font: o.font,
      fontId: `${o.prefix}-${slug(titol)}`,
      fontNom: o.fontNom,
      fontUrl: darrer.event_url,
      cartell: darrer.image || null,
    })
  })
}
