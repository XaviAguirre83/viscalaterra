// Connectors d'agenda de la província de Barcelona.
//
//  - `agenda.php`: gestor de molts ajuntaments del Maresme (ISO-8859-1).
//  - Webs municipals de la Diputació de Barcelona, en les dues versions.
//  - Dades obertes de la Diputació de Barcelona: turisme i biblioteques.
//
// El servidor de staging no arriba a res del que allotja la Diputació: vegeu el
// document de pendents.

import type { Acte } from './acte'
import {
  decodeEntitats,
  espera,
  netejaTitol,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import {
  baixaFitxa,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import { horariEnCatala, MESOS } from './dates-catala'
import { horaDe, netejaHores, type Hores } from './hores'
import { fetchAmbReintents } from './xarxa'

const dosDigits = (n: string | number) => String(n).padStart(2, '0')
const isoDe = (dia: string, mes: string | number, any: string | number) =>
  `${any}-${dosDigits(mes)}-${dosDigits(dia)}`
const mesesDespres = (iso: string, n: number) => {
  const d = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 10)
}

// «desembre», «des.», «12»; 0 si no és cap mes.
function numMes(text: string): number {
  const net = normalitza(text).replace(/\./g, '')
  if (/^\d+$/.test(net)) return Number(net)
  return net.length < 3 ? 0 : MESOS.split(' ').findIndex((m) => m.startsWith(net)) + 1
}

// --------------------------------------------------------------------------
// agenda.php: un llistat per dies, amb una pàgina per `pag` (que només avança si
// es torna la galeta de sessió). Un acte de diversos dies hi surt cada dia, i
// l'etiqueta de «fins al» en porta totes les dates.

const NOMS_MES = MESOS.replace('marc', 'març').replace(/ /g, '|')

// Amb més dates que aquestes, un acte es desa com un sol rang.
const MAX_DATES = 10

interface Sessio {
  data: string
  hora: string | null
}

// «11, 14 i 15 de desembre, 16.00 h ⏎ 2 de gener fins 10 de gener, 11.00 h»: sense
// any, que es dedueix des del final.
function sessionsPhp(etiqueta: string, fi: string): Sessio[] {
  const linies = decodeEntitats(etiqueta)
    .split(/[\r\n]+/)
    .reverse()
  const sessions: Sessio[] = []
  let any = Number(fi.slice(0, 4))
  let mesAnterior = Number(fi.slice(5, 7))
  for (const linia of linies) {
    const trossos = [
      ...linia.matchAll(new RegExp(`([\\d, i]+?) (?:de |d['’])(${NOMS_MES})`, 'gi')),
    ].map((m) => ({ dies: m[1]?.match(/\d+/g) ?? [], mes: numMes(m[2] ?? '') }))
    const ultim = trossos.at(-1)
    if (!ultim) continue
    if (ultim.mes > mesAnterior) any--
    mesAnterior = trossos[0]?.mes ?? ultim.mes
    const [, h, min] = /, (\d{1,2})[.:](\d\d)/.exec(linia) ?? []
    const hora = h ? horaDe(`${dosDigits(h)}:${min}`) : null
    const primer = trossos[0]
    if (/ fins /.test(linia) && primer && primer !== ultim) {
      const anyInici = primer.mes > ultim.mes ? any - 1 : any
      const acaba = Date.parse(isoDe(ultim.dies[0] ?? '1', ultim.mes, any))
      let dia = Date.parse(isoDe(primer.dies[0] ?? '1', primer.mes, anyInici))
      for (; dia <= acaba; dia += 86_400_000)
        sessions.push({ data: new Date(dia).toISOString().slice(0, 10), hora })
      any = anyInici
    } else {
      for (const t of trossos)
        for (const d of t.dies) sessions.push({ data: isoDe(d, t.mes, any), hora })
    }
  }
  return sessions.sort((a, b) => a.data.localeCompare(b.data))
}

// El valor d'un camp («Lloc», «Tipus d'acte»…), al llistat o a la fitxa.
function campPhp(html: string, nom: RegExp): string {
  const [, valor = ''] =
    new RegExp(
      `(?:titol_detallagenda|nomcamp)["']>\\s*(?:${nom.source})\\s*:?\\s*</(?:strong|span)>([\\s\\S]*?)</div>`,
      'i'
    ).exec(html) ?? []
  return textPla(valor)
}
const CAMP_LLOC = /Lloc|Ubicaci[óo]/

// Hi ha webs que només posen el lloc a la fitxa (Canet, Llavaneres).
async function completaPhp(actes: Acte[]): Promise<Acte[]> {
  const [primer] = actes
  if (!primer || primer.lloc) return actes
  await espera(150)
  const res = await fetchAmbReintents(primer.fontUrl.replace(/#.*/, ''), 3, NAVEGADOR).catch(
    () => null
  )
  if (!res?.ok) return actes
  const html = new TextDecoder('windows-1252').decode(await res.arrayBuffer())
  // «Casal Jove , Passeig Mare de Déu de Montserrat, 45».
  const lloc = campPhp(html, CAMP_LLOC).replace(/ , .*$/, '') || null
  return actes.map((a) => ({ ...a, lloc }))
}

export async function baixaAgendaPhp(
  m: MunicipiPlone,
  font: string,
  avui: string
): Promise<Acte[]> {
  const vistos = new Map<string, Acte[]>()
  const limit = mesesDespres(avui, 12)
  let galeta = ''
  for (let pagina = 0; pagina < 40; pagina++) {
    const url = `${m.base}/agenda.php${pagina ? `?pag=${pagina}` : ''}`
    const res = await fetchAmbReintents(url, 3, {
      headers: { ...NAVEGADOR.headers, ...(galeta ? { Cookie: galeta } : {}) },
    })
    if (!res.ok) throw new Error(`Error ${res.status} baixant ${url}`)
    galeta ||= res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ')
    const html = new TextDecoder('windows-1252').decode(await res.arrayBuffer())
    const llistat = html
      .slice(html.indexOf('principal inici'), html.indexOf('principal fi'))
      .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
      // L'etiqueta és un atribut: passa a text perquè no es perdi.
      .replace(/<span title='([^']*)' class='fins_data2'[^>]*>/g, (_, t: string) => ` [[${t}]] `)
    if (!html.includes('principal inici')) throw new Error('la pàgina ha canviat')

    const titols = [
      ...llistat.matchAll(
        /class=["']titol["']>\s*(?:<[^a][^>]*>\s*)*<a href=["']document\.php\?id=(\d+)[^>]*>([\s\S]*?)<\/a>/gi
      ),
    ]
    let ultimDia = ''
    titols.forEach((t, i) => {
      const abans = llistat.slice(
        i ? (titols[i - 1]?.index ?? 0) + (titols[i - 1]?.[0].length ?? 0) : 0,
        t.index
      )
      const [, id = '', brut = ''] = t
      const etiqueta = /\[\[([\s\S]*?)\]\]/.exec(abans.slice(abans.lastIndexOf('[[')))?.[1]
      const capcalera = textPla(abans.replace(/\[\[[\s\S]*?\]\]/g, ' '))
      const dies = [
        ...capcalera.matchAll(
          new RegExp(
            `(\\d{1,2})(?:\\.(\\d\\d)\\.| (?:de )?(${NOMS_MES}) (?:de )?)(\\d{4})(?:\\D{0,4}(\\d{1,2})(?:[:.](\\d\\d)| ?h\\b))?`,
            'gi'
          )
        ),
      ]
      const dia = dies.at(-1)
      if (!dia) return
      const data = isoDe(dia[1] ?? '', dia[2] ?? numMes(dia[3] ?? ''), dia[4] ?? '')
      ultimDia = data
      if (vistos.has(id)) return

      const detalls = llistat.slice(t.index + t[0].length, titols[i + 1]?.index)
      const camp = (nom: RegExp) => campPhp(detalls, nom)
      // «De 17 a 18.30h», «Fins les 20.00h».
      const horari = horariEnCatala(camp(/Hora|Durada/))
      const horaInici = dia[5] ? horaDe(`${dosDigits(dia[5])}:${dia[6] ?? '00'}`) : null
      const hores: Hores = netejaHores(
        horaInici ?? horari?.horaInici ?? null,
        !horaInici || horaInici === horari?.horaInici ? (horari?.horaFi ?? null) : null,
        true
      )
      const base: Acte = {
        titol: textPla(brut),
        dataInici: data,
        dataFi: data,
        ...hores,
        lloc: camp(CAMP_LLOC) || null,
        municipiCodi: m.codi,
        font,
        fontId: `php-${m.codi}-${id}`,
        fontNom: nomAjuntament(m.nom),
        fontUrl: `${m.base}/document.php?id=${id}`,
      }
      const [, dFi, mFi, aFi] = /fins al\s*(\d{1,2})-(\d{1,2})-(\d{4})/.exec(capcalera) ?? []
      const fi = aFi ? isoDe(dFi ?? '', mFi ?? '', aFi) : data
      const sessions = etiqueta ? sessionsPhp(etiqueta, fi) : []
      const [primera] = sessions
      const consecutius =
        primera &&
        (Date.parse(fi) - Date.parse(primera.data)) / 86_400_000 + 1 ===
          new Set(sessions.map((s) => s.data)).size
      if (!primera) {
        vistos.set(id, [
          { ...base, dataFi: fi, ...(fi > data ? { horaInici: null, horaFi: null } : {}) },
        ])
      } else if ((consecutius && !primera.hora) || sessions.length > MAX_DATES) {
        vistos.set(id, [
          { ...base, dataInici: primera.data, dataFi: fi, horaInici: null, horaFi: null },
        ])
      } else {
        const perData = new Map(sessions.map((s) => [s.data, s] as const).reverse())
        vistos.set(
          id,
          [...perData.values()].map((s) => ({
            ...base,
            dataInici: s.data,
            dataFi: s.data,
            horaInici: s.hora ?? base.horaInici,
            horaFi: s.hora && s.hora !== base.horaInici ? null : base.horaFi,
            fontId: `${base.fontId}-${s.data}`,
            fontUrl: `${base.fontUrl}#${s.data}`,
          }))
        )
      }
    })
    if (!titols.length || ultimDia > limit) break
  }
  if (!vistos.size) console.warn(`  · ${m.nom}: el llistat no porta cap acte`)
  const resultats: Acte[] = []
  for (const actes of vistos.values()) resultats.push(...(await completaPhp(actes)))
  return resultats
}

// --------------------------------------------------------------------------
// Webs municipals de la Diputació de Barcelona: les dades bones són a la fitxa. La
// versió nova hi porta «Del 5 de desembre de 2026 a les 12:00h al…»; la vella,
// `data_inicial`, «Hora inici» i «Fins el».

interface Quan extends Hores {
  dataInici: string
  dataFi: string
}

function quanDiba(fitxa: string): Quan | null {
  const vella = /class="data_inicial">\s*(\d\d)\/(\d\d)\/(\d{4})/.exec(fitxa)
  if (vella) {
    const inici = isoDe(vella[1] ?? '', vella[2] ?? '', vella[3] ?? '')
    const fi = /Fins el (\d\d)\/(\d\d)\/(\d{4})/.exec(fitxa)
    const dataFi = fi ? isoDe(fi[1] ?? '', fi[2] ?? '', fi[3] ?? '') : inici
    const hora = (nom: string) =>
      horaDe(new RegExp(`Hora ${nom}\\w*:? (\\d\\d:\\d\\d)`).exec(fitxa)?.[1])
    return { dataInici: inici, dataFi, ...netejaHores(hora('inici'), hora('fi'), dataFi === inici) }
  }
  return quanEscrit(textPla(/<div class="date">([\s\S]*?)<\/div>/.exec(fitxa)?.[1] ?? ''))
}

// També «28-des.-2026 11:00h», «28/desembre/2026 10:00h» i «05/12/2026 12:00h», que
// és com surt al llistat.
function quanEscrit(text: string): Quan | null {
  const dates = [
    ...text.matchAll(/(\d{1,2})(?: de | d['’]|[/-])(\p{L}+\.?|\d\d)(?: del? |[/-])(\d{4})/gu),
  ].flatMap(([, dia = '', mes = '', any = '']) => (numMes(mes) ? isoDe(dia, numMes(mes), any) : []))
  const [dataInici, dataFi = dataInici] = dates
  if (!dataInici || !dataFi) return null
  const hores = [...text.matchAll(/\b(\d\d:\d\d) ?h/g)].map((h) => horaDe(h[1]))
  // «1 de gener de 2027 fins les 06:00h»: només diu a quina hora s'acaba.
  if (hores.length === 1 && /\bfins (?:a )?les \d/.test(text)) hores.unshift(null)
  const mateixDia = dataInici === dataFi
  return {
    dataInici,
    dataFi: dataFi < dataInici ? dataInici : dataFi,
    ...netejaHores(hores[0] ?? null, hores[1] ?? null, mateixDia),
  }
}

const MAX_PAGINES = 40
const ALHORA = 3 // fitxes d'una mateixa web: Santa Eulàlia de Ronçana en té més de dues-centes

export async function baixaWebDiba(
  m: MunicipiPlone,
  font: string,
  cami = '/actualitat/agenda'
): Promise<Acte[]> {
  const elements = new Map<string, { titol: string; data: string; lloc: string }>()
  // La versió nova pagina amb `?pag=`, i la vella amb `?page=`, on la 1 torna a ser la primera: se segueixen
  // els números que porta la pàgina mateixa.
  let pagina: { nom: string; numero: number } | undefined = { nom: '', numero: 0 }
  while (pagina && pagina.numero <= MAX_PAGINES) {
    const { nom, numero }: { nom: string; numero: number } = pagina
    const html = await baixaText(`${m.base}${cami}${nom && `?${nom}=${numero}`}`, NAVEGADOR)
    for (const tros of html.split(/class="(?:article-item|tplVcards|agenda_item)\b/).slice(1)) {
      // L'enllaç de l'acte és el que porta el títol a dins, i no la imatge.
      const enllac = [...tros.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].find(
        ([, url = '', text = '']) =>
          /agenda[a-z-]*\/[^"]+$/.test(url) && textPla(text) && !text.includes('<img')
      )
      if (!enllac) continue
      const url = new URL(enllac[1] ?? '', m.base).href
      const data =
        /class="(?:data-item[^"]*|card-date|date)">([\s\S]*?)<\/(?:div|span>\s*<\/span|span)>/.exec(
          tros
        )?.[1]
      const llocLlista = /<i class="fa fa-map-marker[^"]*"><\/i>([\s\S]*?)<\/(?:a|div)>/.exec(
        tros
      )?.[1]
      if (!elements.has(url))
        elements.set(url, {
          titol: textPla(enllac[2] ?? ''),
          data: textPla(data ?? ''),
          lloc: textPla(llocLlista ?? ''),
        })
    }
    pagina = [...html.matchAll(/href="[^"]*[?&;](page?)=(\d+)"/g)]
      .map(([, nom = '', n]) => ({ nom, numero: Number(n) }))
      .filter((p) => p.numero > numero)
      .sort((a, b) => a.numero - b.numero)[0]
  }

  const llegeix = async (
    url: string,
    { titol, data, lloc: llocLlista }: { titol: string; data: string; lloc: string }
  ): Promise<Acte | null> => {
    // Alguns ajuntaments hi posen un enllaç extern mal format: no hi ha fitxa.
    const fitxa = url.lastIndexOf('http') > 0 ? null : await baixaFitxa(url)
    const quan = (fitxa && quanDiba(fitxa)) || quanEscrit(data)
    if (!quan) return null
    // De diversos dies, l'horari és el de cada dia i no l'inici i la fi de l'acte;
    // una nit (del 31 a les 23.30 h a l'1 a les 2 h) sí que el conserva.
    const dies = (Date.parse(quan.dataFi) - Date.parse(quan.dataInici)) / 86_400_000
    if (
      dies > 1 ||
      (dies === 1 && !(quan.horaFi && quan.horaInici && quan.horaFi < quan.horaInici))
    )
      Object.assign(quan, { horaInici: null, horaFi: null })
    const lloc =
      /class="relatedLocation">\s*<h3>([\s\S]*?)<\/h3>/.exec(fitxa ?? '')?.[1] ??
      /fa-map-marker"><\/i>\s*<span>\s*<strong>([\s\S]*?)<\/strong>/.exec(fitxa ?? '')?.[1] ??
      /<h2 class="subtitle">Adreça:<\/h2>\s*<p class="txt">([\s\S]*?)<\/p>/.exec(fitxa ?? '')?.[1]
    return {
      titol,
      ...quan,
      // N'hi ha que duen enganxat codi del formulari: «Rotonda " onchange="isChanged…».
      lloc: (textPla(lloc ?? '') || llocLlista).replace(/\s*" on[a-z]+=[\s\S]*$/, '') || null,
      municipiCodi: m.codi,
      font,
      fontId: `diba-${m.codi}-${slug(titol)}-${quan.dataInici}`,
      fontNom: nomAjuntament(m.nom),
      fontUrl: fitxa ? url : `${m.base}${cami}#${quan.dataInici}-${slug(titol)}`,
    }
  }
  const llista = [...elements]
  const resultats: (Acte | null)[] = []
  let seguent = 0
  const treballa = async () => {
    for (let i = seguent++; i < llista.length; i = seguent++)
      resultats[i] = await llegeix(...llista[i]!)
  }
  await Promise.all(Array.from({ length: ALHORA }, treballa))
  // Un acte publicat dues vegades, amb dues adreces: val l'última.
  return [...new Map(resultats.filter((a) => a !== null).map((a) => [a.fontId, a])).values()]
}

// --------------------------------------------------------------------------
// Dades obertes de la Diputació de Barcelona

const DADES_DIBA = 'https://do.diba.cat/api/dataset'

interface ActeDadesDiba {
  acte_id: string
  titol: string
  data_inici: string
  data_fi: string
  acte_url: string
  acte_organitzadors?: string
  grup_adreca?: { adreca_nom?: string }
  rel_municipis?: { ine6?: string }
}

async function consultaDiba(cami: string): Promise<ActeDadesDiba[]> {
  const text = await baixaText(`${DADES_DIBA}/${cami}/pag-ini/1/pag-fi/3000`, NAVEGADOR)
  const dades = JSON.parse(text) as { elements?: ActeDadesDiba[]; error?: string }
  // Un mes sense cap acte torna un error, i no una llista buida.
  if (!dades.elements && !/cap resultat/.test(dades.error ?? ''))
    throw new Error(`les dades obertes han canviat: ${text.slice(0, 80)}`)
  return dades.elements ?? []
}

export async function baixaDadesDiba(o: {
  conjunt: 'turisme' | 'biblioteques'
  font: string
  avui: string
  municipis: Set<string>
}): Promise<(Acte & { organitza: string })[]> {
  const conjunt = `actes${o.conjunt}_ca/format/json`
  const files: ActeDadesDiba[] = []
  if (o.conjunt === 'turisme') {
    files.push(...(await consultaDiba(conjunt)))
  } else {
    // Porten tot l'històric: es demana mes a mes (el que ve i els dos següents).
    for (let i = 0; i < 3; i++) {
      const mes = mesesDespres(o.avui, i).slice(0, 7)
      files.push(...(await consultaDiba(`${conjunt}/camp-data_inici-like/${mes}`)))
    }
  }
  return files.flatMap((f) => {
    const codi = f.rel_municipis?.ine6 ?? ''
    if (!o.municipis.has(codi)) return []
    const dataInici = f.data_inici.slice(0, 10)
    const dataFi = f.data_fi.slice(0, 10)
    const organitza = netejaTitol(f.acte_organitzadors ?? '')
    const lloc = netejaTitol(f.grup_adreca?.adreca_nom ?? '')
    const mateixDia = dataFi <= dataInici
    return {
      titol: textPla(f.titol),
      dataInici,
      dataFi: mateixDia ? dataInici : dataFi,
      ...(mateixDia
        ? netejaHores(horaDe(f.data_inici), horaDe(f.data_fi), true)
        : { horaInici: null, horaFi: null }),
      lloc: lloc || null,
      municipiCodi: codi,
      font: o.font,
      fontId: `do-${f.acte_id}`,
      fontNom:
        o.conjunt === 'turisme'
          ? 'Diputació de Barcelona'
          : 'Biblioteques (Diputació de Barcelona)',
      fontUrl: f.acte_url,
      organitza,
    }
  })
}

// --------------------------------------------------------------------------
// Parcs Naturals: una sola llista, amb el recinte i el poble de cada activitat.

const PARCS = 'https://parcs.diba.cat'

export async function baixaParcs(o: {
  font: string
  municipiDe: (poble: string) => string | null
}): Promise<Acte[]> {
  const html = await baixaText(`${PARCS}/ca/web/agenda`, NAVEGADOR)
  const trossos = html.split('<div class="titol-activitat">').slice(1)
  if (!trossos.length) throw new Error('cap activitat (ha canviat la pàgina?)')
  return trossos.flatMap((tros): Acte[] => {
    const [, cami = '', titol = ''] = /href="([^"]+)">([\s\S]*?)<\/a>/.exec(tros) ?? []
    const camp = (nom: string) =>
      new RegExp(`<div class="${nom} [^"]*">([\\s\\S]*?)</div>`).exec(tros)?.[1] ?? ''
    // «Pàrquing Les Ferreres <br> Montseny<br>».
    const llocs = camp('lloc')
      .split(/<br\s*\/?>/)
      .map(textPla)
      .filter(Boolean)
    const municipiCodi = o.municipiDe(llocs.at(-1) ?? '')
    const dates = [...camp('data').matchAll(/(\d\d)\/(\d\d)\/(\d{4})/g)].map(
      ([, d, m, a]) => `${a}-${m}-${d}`
    )
    const [dataInici, dataFi = dataInici] = dates
    if (!municipiCodi || !dataInici || !dataFi) return []
    const horari = horariEnCatala(textPla(camp('horari')))
    return [
      {
        titol: textPla(titol),
        dataInici,
        dataFi,
        horaInici: horari?.horaInici ?? null,
        horaFi: horari?.horaFi ?? null,
        lloc: (llocs.length > 1 && llocs[0]) || null,
        municipiCodi,
        font: o.font,
        fontId: `parcs-${cami.split('/').at(-1)}-${dataInici}`,
        fontNom: 'Parcs Naturals (Diputació de Barcelona)',
        fontUrl: new URL(cami, PARCS).href,
        text: textNet(tros.slice(0, tros.indexOf('</article>'))),
      },
    ]
  })
}
