// Fitxes per llegir: el que porten les fonts d'una comarca quan el dia, l'hora i el lloc bons són al
// cartell o al text. Els actes són els que hi diu, no la fitxa (vegeu agenda-recull.ts).

import type { Acte } from './acte'
import { espera, intenta, netejaTitol } from './agenda-comu'
import { baixaText, NAVEGADOR, textNet, textPla } from './agenda-connectors'

type Fitxa = Pick<
  Acte,
  'titol' | 'dataInici' | 'dataFi' | 'font' | 'fontId' | 'fontNom' | 'fontUrl' | 'cartell' | 'text'
>

export const perLlegir = (f: Fitxa): Acte => ({
  titol: f.titol,
  dataInici: f.dataInici,
  dataFi: f.dataFi,
  font: f.font,
  fontId: f.fontId,
  fontNom: f.fontNom,
  fontUrl: f.fontUrl,
  // Sense imatge, es llegeix el text.
  cartell: f.cartell ?? f.fontUrl,
  text: f.text,
  horaInici: null,
  horaFi: null,
  lloc: null,
  municipiCodi: null,
})

export const suma = (dia: string, dies: number) =>
  new Date(Date.parse(dia) + dies * 86_400_000).toISOString().slice(0, 10)

// --------------------------------------------------------------------------
// Notícies: totes les que han sortit fa poc, perquè pel títol no se sap si anuncien cap acte. Cada
// fitxa es queda a la taula fins que la web ja no la torna a portar: així només es llegeix una vegada.

const DIES_NOTICIA = 45
const DIES_FITXA = 60

// Tràmits i serveis que els ajuntaments pengen al mateix lloc que els actes.
export const TRAMITS =
  /\b(banca|bancària) mòbil\b|mossos d['’]esquadra|\bdels mossos\b|\bfarmaciola\b|\bITV\b|\bimpostos\b|\bvoluminosos\b|\bcursos de català\b|\bsubvenci(ó|ons)\b|\bcalendari fiscal\b|\beleccions\b|\bpressupost(os)?\b|\bordenances\b|\bplens?\b|\bedicte\b|\btall de (llum|subministrament)|\bafectacions de trànsit\b|\bvacunació\b|\bprocés selectiu\b/i

export interface Entrada {
  id: string
  titol: string
  url: string
  data: string // de publicació
  text?: string
}

export interface WebNoticies {
  // Per al `font_id`: el codi del municipi o, si no és d'un ajuntament, un nom curt.
  codi: string
  fontNom: string
  baixa: (des: string) => Promise<Entrada[]>
}

export async function noticiesPlone(web: string): Promise<Entrada[]> {
  const rss = await baixaText(
    `${web}/search_rss?sort_on=effective&sort_order=reverse&portal_type:list=News%20Item`,
    NAVEGADOR
  )
  if (!rss.includes('<rdf:RDF')) throw new Error('la llista de notícies ha canviat')
  return [...rss.matchAll(/<item [\s\S]*?<\/item>/g)].map(([item]) => {
    const camp = (nom: string) =>
      netejaTitol(new RegExp(`<${nom}>([\\s\\S]*?)</${nom}>`).exec(item)?.[1] ?? '')
    const url = camp('link')
    return {
      id: url.split('/').at(-1)!,
      titol: camp('title'),
      url,
      data: camp('dc:date').slice(0, 10).replace(/\//g, '-'),
    }
  })
}

// «Mon, 07 Dec 2026 09:00:00 +0000»; a les webs de la Diputació de Tarragona, «07/12/2026».
const diaRss = (data: string) =>
  /^\d\d\/\d\d\/\d{4}$/.test(data)
    ? data.split('/').reverse().join('-')
    : new Date(data).toISOString().slice(0, 10)

// Un canal RSS (WordPress, Wix, Diputació de Tarragona): les últimes entrades. A WordPress, amb el text sencer.
export async function noticiesRss(canal: string): Promise<Entrada[]> {
  const rss = await baixaText(canal, NAVEGADOR)
  if (!rss.includes('<channel>')) throw new Error('el canal de notícies ha canviat')
  return [...rss.matchAll(/<item>[\s\S]*?<\/item>/g)].map(([item]) => {
    const camp = (nom: string) =>
      (new RegExp(`<${nom}\\b[^>]*>([\\s\\S]*?)</${nom}>`).exec(item)?.[1] ?? '').replace(
        /^<!\[CDATA\[|\]\]>$/g,
        ''
      )
    const guid = camp('guid')
    return {
      id: /\?p=(\d+)$/.exec(guid)?.[1] ?? guid,
      titol: textPla(camp('title')),
      url: textPla(camp('link')).replace(/\?utm_.*$/, ''),
      data: diaRss(camp('pubDate')),
      text: textNet(camp('content:encoded') || camp('description')),
    }
  })
}

// Totes les webs de la Diputació de Girona són al mateix servidor, que talla si rep moltes peticions
// seguides: cada una espera que acabi l'anterior.
const ESPERA_GIRONA = 1_500

let torn: Promise<unknown> = Promise.resolve()
function enCua<T>(baixa: () => Promise<T>): Promise<T> {
  const resultat = torn.then(baixa).finally(() => espera(ESPERA_GIRONA))
  torn = resultat.catch(() => {})
  return resultat
}

// El canal en porta deu per pàgina: si la més vella encara és d'aquests dies, n'hi pot haver més.
export async function noticiesGirona(web: string, des: string, maxPagines = 2): Promise<Entrada[]> {
  const canal = `https://${web}.cat/feed/`
  const totes = await enCua(() => noticiesRss(canal))
  for (let pagina = 2, ultimes = totes; pagina <= maxPagines; pagina++) {
    const [vella] = ultimes.map((n) => n.data).sort()
    if (!vella || vella < des) break
    ultimes = await enCua(() => noticiesRss(`${canal}?paged=${pagina}`))
    totes.push(...ultimes)
  }
  return totes
}

// WordPress: el que s'hi ha publicat des d'un dia.
export async function entradesWordPress(
  web: string,
  tipus: string,
  des: string
): Promise<Entrada[]> {
  const entrades = JSON.parse(
    await baixaText(
      `${web}/wp-json/wp/v2/${tipus}?per_page=50&after=${des}T00:00:00&_fields=id,date,link,title,content`
    )
  ) as {
    id: number
    date: string
    link: string
    title: { rendered: string }
    content?: { rendered: string }
  }[]
  return entrades.map((e) => ({
    id: String(e.id),
    titol: textPla(e.title.rendered),
    url: e.link,
    data: e.date.slice(0, 10),
    text: e.content && textNet(e.content.rendered),
  }))
}

export async function baixaNoticies(
  webs: WebNoticies[],
  font: string,
  avui: string
): Promise<Acte[]> {
  const des = suma(avui, -DIES_NOTICIA)
  const llistes = await Promise.all(
    webs.map(async ({ codi, fontNom, baixa }) => {
      const noticies = (await intenta(`notícies (${fontNom})`, () => baixa(des))) ?? []
      return noticies
        .filter(({ data }) => data >= des)
        .map(({ id, titol, url, data, text }) =>
          perLlegir({
            titol,
            dataInici: data,
            dataFi: suma(data, DIES_FITXA),
            font,
            fontId: `noticia-${codi}-${id}`,
            fontNom,
            fontUrl: url,
            text,
          })
        )
    })
  )
  return llistes.flat()
}
