// Agregadors d'agenda que cobreixen més d'una comarca: cada importador els passa
// la seva manera de reconèixer un poble i només es queda els actes que ho són.
//
//  - costadaurada.info (Patronat de Turisme de la Diputació de Tarragona):
//    llistat HTML paginat; el recinte, només a la fitxa.
//  - femturisme.cat: el filtre `ubicacio` és per proximitat (barreja comarques);
//    el poble i les dates són al JSON-LD de cada fitxa. No porta hores.
//  - surtdecasa.cat: la data és text a la fitxa. robots.txt demana 10 s entre
//    peticions.

import { clauPoble, espera, netejaTitol, normalitza, type EsdevenimentCru } from './agenda-comu'
import { baixaText, eventsLd, NAVEGADOR, textPla } from './agenda-connectors'
import { horaDe, netejaHores } from './hores'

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
    const [ev] = eventsLd(await baixaText(url, NAVEGADOR))
    await espera(300)
    const adreca = ev?.location?.address
    const poble = (typeof adreca === 'object' && adreca.addressLocality) || ev?.location?.name
    const municipiCodi = poble ? o.municipiDe(poble) : null
    if (!ev?.name || !ev.startDate || !poble || !municipiCodi) continue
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
      fontUrl: url,
    })
  }
  return resultats
}

// --------------------------------------------------------------------------
// surtdecasa.cat

const SURTDECASA = 'https://surtdecasa.cat'
const ESPERA_SURTDECASA = 10_000

export const MESOS =
  'gener febrer marc abril maig juny juliol agost setembre octubre novembre desembre'

export interface DataText {
  dataInici: string
  dataFi: string
  hora: string | null
}

// «Dijous 24 de desembre, 11h», «Del 23 d'octubre al 9 de gener (2027)», «Dies
// 20, 25 i 26 de desembre, 19:30h». Una llista de dies dona una data per dia. El
// que no encaixa exactament amb cap d'aquestes formes no es desa.
export function datesEnCatala(text: string, any: number): DataText[] {
  const net = normalitza(text.replace(/\bd['’]/gi, 'de ').replace(/\bl['’]/gi, ''))
  const mes = `(${MESOS.replace(/ /g, '|')})`
  const ANY = '(?: de (\\d{4})| \\((\\d{4})\\))?'
  const HORA = '(?:,? (?:a les )?(\\d{1,2})(?:[.:](\\d{2}))? ?h)?\\.?$'
  const iso = (dia: string, nomMes: string, anyData: number) =>
    `${anyData}-${String(MESOS.split(' ').indexOf(nomMes) + 1).padStart(2, '0')}-${dia.padStart(2, '0')}`
  const hora = (h?: string, m?: string) => (h ? horaDe(`${h.padStart(2, '0')}:${m ?? '00'}`) : null)

  const rang = new RegExp(
    `^(?:del|de) (\\d{1,2})(?: de ${mes})?${ANY} (?:al|a) (\\d{1,2}) de ${mes}${ANY}${HORA}`
  ).exec(net)
  if (rang) {
    const [, dia1 = '', mes1, a1, a2, dia2 = '', mes2 = '', a3, a4, h, m] = rang
    const primer = mes1 ?? mes2
    const salta = MESOS.indexOf(primer) > MESOS.indexOf(mes2) ? 1 : 0
    const anyFi = Number(a3 ?? a4 ?? any + salta)
    // `any` és el de l'inici: un rang pot dur només l'any de fi i durar més d'un.
    const anyInici = Number(a1 ?? a2 ?? Math.min(any, anyFi - salta))
    return [
      { dataInici: iso(dia1, primer, anyInici), dataFi: iso(dia2, mes2, anyFi), hora: hora(h, m) },
    ]
  }
  const dies = new RegExp(
    `^(?:(?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|dies),? )?` +
      `(\\d{1,2}(?:(?:,| i) \\d{1,2})*) de ${mes}${ANY}${HORA}`
  ).exec(net)
  if (!dies) return []
  const [, llista = '', nomMes = '', a1, a2, h, m] = dies
  return llista.split(/,| i /).map((dia) => {
    const data = iso(dia.trim(), nomMes, Number(a1 ?? a2 ?? any))
    return { dataInici: data, dataFi: data, hora: hora(h, m) }
  })
}

export async function baixaSurtdecasa(
  o: FiltreAgregador & { edicio: 'camp' }
): Promise<EsdevenimentCru[]> {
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

  const resultats: EsdevenimentCru[] = []
  for (const [cami, { titol, municipiCodi }] of actes) {
    const fitxa = await baixaText(`${SURTDECASA}${cami}`, NAVEGADOR)
    await espera(ESPERA_SURTDECASA)
    // El valor és al primer `field-item` del camp: el que ve després no sempre és
    // un altre camp amb el mateix marcatge.
    const camp = (nom: string) => {
      const patro = new RegExp(
        `field-name-field-${nom} [\\s\\S]*?<div class="field-item even">([\\s\\S]*?)</div>`
      )
      return textPla(patro.exec(fitxa)?.[1] ?? '')
    }
    const quan = camp('quan')
    const any = Number(/\d{4}/.exec(camp('any'))?.[0])
    const dates = any ? datesEnCatala(quan, any) : []
    if (dates.length === 0) console.log(`  · surtdecasa, data no reconeguda: «${quan}» (${titol})`)
    for (const d of dates) {
      if (d.dataFi < o.avui) continue
      resultats.push({
        titol,
        dataInici: d.dataInici,
        dataFi: d.dataFi,
        horaInici: d.hora,
        horaFi: null,
        lloc: camp('on') || null,
        municipiCodi,
        font: o.font,
        fontId: `sdc-${cami.split('/').pop()}-${d.dataInici}`,
        fontNom: 'Surtdecasa',
        // Una fitxa pot donar diverses dates: l'enllaç les distingeix.
        fontUrl: `${SURTDECASA}${cami}#${d.dataInici}`,
      })
    }
  }
  return resultats
}
