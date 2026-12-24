// Connectors d'agenda per plataforma, comuns a les comarques. Els feeds de Plone
// són a agenda-comu.ts.
//
//  - The Events Calendar (WordPress): REST `tribe/events/v1`.
//  - JSON-LD `Event`: fitxes i llistats (p. ex. Modern Events Calendar).
//  - Generalitat: Agenda Cultural de Catalunya (dades obertes).
//  - Webs municipals de la Diputació de Tarragona, en les dues versions: la
//    vella (`/agenda` amb filtre de dates) i la nova (un llistat per categoria).

import {
  espera,
  netejaTitol,
  UA_NAVEGADOR,
  type EsdevenimentCru,
  type MunicipiPlone,
} from './agenda-comu'
import { diaDesDeUtc, horaDe, horaDesDeUtc, netejaHores } from './hores'
import { fetchAmbReintents } from './xarxa'

export const NAVEGADOR = { headers: { 'User-Agent': UA_NAVEGADOR } }

// «Ajuntament d'Arbolí», «Ajuntament de la Febró».
export const nomAjuntament = (municipi: string) =>
  /^h?[aeiouàèéíòóú]/i.test(municipi) ? `Ajuntament d'${municipi}` : `Ajuntament de ${municipi}`

export async function baixaText(url: string, init?: RequestInit): Promise<string> {
  const res = await fetchAmbReintents(url, 3, init)
  if (!res.ok) throw new Error(`Error ${res.status} baixant ${url}`)
  return res.text()
}

export const textPla = (html: string) => netejaTitol(html.replace(/<[^>]+>/g, ' '))

export function unAnyDespres(avui: string): string {
  return `${Number(avui.slice(0, 4)) + 1}${avui.slice(4)}`
}

// --------------------------------------------------------------------------
// The Events Calendar

export interface LlocTribe {
  venue?: string
  city?: string
}

export interface FontTribe {
  base: string
  font: string
  fontNom: string
  // Prefix del font_id: diferent per a cada web que comparteixi `font`.
  prefix?: string
  // null: sense municipi segur; undefined: és fora de la comarca i no es desa.
  municipi: (lloc: LlocTribe) => string | null | undefined
}

interface ActeTribe {
  id: number
  title: string
  url: string
  start_date: string
  end_date: string
  all_day: boolean
  venue: LlocTribe | []
}

export async function baixaTribe(f: FontTribe, avui: string): Promise<EsdevenimentCru[]> {
  const resultats: EsdevenimentCru[] = []
  let url: string | undefined =
    `${f.base}/wp-json/tribe/events/v1/events?per_page=50&ends_after=${avui}`
  while (url) {
    const dades = JSON.parse(await baixaText(url)) as {
      events: ActeTribe[]
      next_rest_url?: string
    }
    for (const a of dades.events) {
      const lloc: LlocTribe = Array.isArray(a.venue) ? {} : a.venue
      const municipiCodi = f.municipi(lloc)
      if (municipiCodi === undefined) continue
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
        lloc: lloc.venue ? netejaTitol(lloc.venue) : null,
        municipiCodi,
        font: f.font,
        fontId: `${f.prefix ?? 'tec'}-${a.id}`,
        fontNom: f.fontNom,
        fontUrl: a.url,
      })
    }
    url = dades.next_rest_url
  }
  return resultats
}

// --------------------------------------------------------------------------
// JSON-LD

export interface EventLd {
  '@type'?: string
  name?: string
  startDate?: string
  endDate?: string
  url?: string
  location?: { name?: string; address?: string | { addressLocality?: string } }
}

export function eventsLd(html: string): EventLd[] {
  const events: EventLd[] = []
  for (const [, bloc = ''] of html.matchAll(
    /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g
  )) {
    try {
      // Hi ha webs que deixen salts de línia dins dels textos, que JSON no admet.
      const dades = JSON.parse(bloc.replace(/\p{Cc}+/gu, ' ')) as EventLd | EventLd[]
      events.push(...[dades].flat().filter((d) => d['@type'] === 'Event'))
    } catch {
      // Un JSON-LD mal format: es prova el següent.
    }
  }
  return events
}

// --------------------------------------------------------------------------
// Generalitat (Agenda Cultural de Catalunya)

const GENERALITAT = 'https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json'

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

export async function baixaGeneralitat(o: {
  // Com surt a `comarca_i_municipi`: «pallars-jussa».
  comarca: string
  font: string
  avui: string
  municipiDe: (text: string) => string | null
}): Promise<EsdevenimentCru[]> {
  const consulta = new URLSearchParams({
    $where: `data_fi >= '${o.avui}' AND comarca_i_municipi like '%/${o.comarca}/%'`,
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
        o.municipiDe(a.comarca_i_municipi.split('/').pop() ?? '') ?? o.municipiDe(lloc ?? ''),
      font: o.font,
      fontId: `gencat-${a.codi}`,
      fontNom: 'Agenda Cultural de Catalunya (Generalitat)',
      fontUrl: `https://agenda.cultura.gencat.cat/ca/activitat.html/${a.codi}`,
    }
  })
}

// --------------------------------------------------------------------------
// Diputació de Tarragona, versió vella. Cada fila del llistat porta el títol i
// «20/3/2027 16:45h - 22/3/2027 19:00h» (l'hora i el final són opcionals). Sense
// el filtre de dates només surten els actes del moment.

export async function baixaDiputacio(
  m: MunicipiPlone,
  font: string,
  avui: string
): Promise<EsdevenimentCru[]> {
  const diaMes = (iso: string) => iso.split('-').reverse().join('/')
  const iso = (dia = '', mes = '', any = '') =>
    `${any}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
  const hora = (valor?: string) => (valor ? horaDe(valor.padStart(5, '0')) : null)
  const resultats: EsdevenimentCru[] = []
  for (let pagina = 0; pagina < 20; pagina++) {
    const consulta = new URLSearchParams({
      'date[value][date]': diaMes(avui),
      'date_filter_1[value][date]': diaMes(unAnyDespres(avui)),
      page: String(pagina),
    })
    const html = await baixaText(`${m.base}/agenda?${consulta}`, NAVEGADOR)
    if (!html.includes('view-id-agenda')) throw new Error('la pàgina d’agenda ha canviat')
    for (const [, cami = '', titol = '', info = ''] of html.matchAll(
      /<h2><a href="(\/agenda\/[^"]+)">([^<]*)<\/a><\/h2>[\s\S]*?<ul class="infoagenda">([\s\S]*?)<\/ul>/g
    )) {
      const d =
        /<b>\s*(\d+)\/(\d+)\/(\d{4})\s*<\/b>(?:\s*(\d+:\d\d)h)?(?:\s*-\s*(?:<b>\s*(\d+)\/(\d+)\/(\d{4})\s*<\/b>)?(?:\s*(\d+:\d\d)h)?)?/.exec(
          info
        )
      if (!d) continue
      const dataInici = iso(d[1], d[2], d[3])
      const dataFi = d[5] ? iso(d[5], d[6], d[7]) : dataInici
      const lloc = /<span class="lloc">([\s\S]*?)<\/span>/.exec(info)?.[1]
      resultats.push({
        titol: netejaTitol(titol),
        dataInici,
        dataFi: dataFi < dataInici ? dataInici : dataFi,
        ...netejaHores(hora(d[4]), hora(d[8]), dataFi <= dataInici),
        municipiCodi: m.codi,
        lloc: lloc ? textPla(lloc) || null : null,
        font,
        fontId: `dipta-${m.codi}-${cami.slice('/agenda/'.length)}`,
        fontNom: nomAjuntament(m.nom),
        fontUrl: `${m.base}${cami}`,
      })
    }
    if (!html.includes('pager-next')) break
  }
  return resultats
}

// --------------------------------------------------------------------------
// Diputació de Tarragona, versió nova. `/agenda` enllaça un llistat per
// categoria (o és ell mateix el llistat), del més nou al més vell; la data de
// cada acte va en UTC i el lloc, només a la fitxa.

export async function baixaDiputacioNova(
  m: MunicipiPlone,
  font: string,
  avui: string,
  cami = '/agenda'
): Promise<EsdevenimentCru[]> {
  const inici = await baixaText(`${m.base}${cami}`, NAVEGADOR)
  const categories = [
    ...inici.matchAll(/<div class="views-row"><a href="(\/[a-z/]*agenda\/[^"]+)"/g),
  ]
  // Hi ha agendes buides amb una vista que no se sap com pinta els actes.
  if (!categories.length && !inici.includes('node--type-event') && !inici.includes('view-empty')) {
    throw new Error('la pàgina d’agenda té un marcatge que no es reconeix')
  }
  const llistats = categories.length ? categories.map((c) => c[1] ?? '') : [cami]

  const resultats: EsdevenimentCru[] = []
  const vistos = new Set<string>()
  for (const llistat of llistats) {
    for (let pagina = 0; pagina < 10; pagina++) {
      const html = await baixaText(`${m.base}${llistat}?page=${pagina}`, NAVEGADOR)
      let vigents = 0
      for (const [article, id = ''] of html.matchAll(
        /<article data-history-node-id="(\d+)"[^>]*node--type-event[\s\S]*?<\/article>/g
      )) {
        const dates = [...article.matchAll(/<time datetime="([^"]+)"/g)].map((t) => t[1] ?? '')
        const [primera, ultima = primera] = dates
        const dataInici = diaDesDeUtc(primera)
        const dataFi = diaDesDeUtc(ultima)
        if (!dataInici || !dataFi || dataFi < avui) continue
        vigents++
        const titol = textPla(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(article)?.[1] ?? '')
        const ruta = /about="([^"]+)"/.exec(article)?.[1]
        if (!titol || !ruta || vistos.has(id)) continue
        vistos.add(id)
        const fitxa = await baixaText(`${m.base}${ruta}`, NAVEGADOR)
        await espera(200)
        const lloc = /field--name-field-lloc-event[\s\S]*?field__item">([\s\S]*?)<\/div>/.exec(
          fitxa
        )?.[1]
        resultats.push({
          titol,
          dataInici,
          dataFi,
          ...netejaHores(
            horaDesDeUtc(primera),
            dates.length > 1 ? horaDesDeUtc(ultima) : null,
            dataInici === dataFi
          ),
          municipiCodi: m.codi,
          lloc: lloc ? textPla(lloc) || null : null,
          font,
          fontId: `dipta-${m.codi}-${id}`,
          fontNom: nomAjuntament(m.nom),
          fontUrl: `${m.base}${ruta}`,
        })
      }
      if (vigents === 0 || !html.includes('pager__item--next')) break
    }
  }
  return resultats
}
