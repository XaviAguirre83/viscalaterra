// Dates i hores escrites en català, com surten als programes i agregadors: «Dijous
// 24 de desembre, 11h», «De 18.30 a 20 h». El que no s'entén del cert no es torna.

import { normalitza } from './agenda-comu'
import { horaDe, netejaHores, type Hores } from './hores'

export const MESOS =
  'gener febrer marc abril maig juny juliol agost setembre octubre novembre desembre'

export interface DataText {
  dataInici: string
  dataFi: string
  hora: string | null
}

const SETMANA = 'diumenge dilluns dimarts dimecres dijous divendres dissabte'

export const endema = (dia: string) =>
  new Date(Date.parse(dia) + 86_400_000).toISOString().slice(0, 10)

const existeix = (iso: string) => {
  const data = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso)
}

// «Dijous 24 de desembre, 11h», «Del 23 d'octubre al 9 de gener (2027)», «Dies
// 20, 25 i 26 de desembre, 19:30h», «Dies 29 de desembre i 4 de gener». Una llista
// de dies dona una data per dia. El que no encaixa exactament amb cap d'aquestes
// formes no es desa.
export function datesEnCatala(text: string, any: number): DataText[] {
  const net = normalitza(text.replace(/\bd['’]/gi, 'de ').replace(/\bl['’]/gi, '')).replace(
    new RegExp(`\\b(?:${SETMANA.replace(/ /g, '|')}),? (?=\\d)`, 'g'),
    ''
  )
  const mes = `(${MESOS.replace(/ /g, '|')})`
  const ANY = '(?: de (\\d{4})| \\((\\d{4})\\))?'
  const HORA =
    '(?:,? (?:a les |de )?(\\d{1,2})(?:[.:](\\d{2}))? ?h(?:ores)?' +
    '(?: a (?:les )?\\d{1,2}(?:[.:]\\d{2})? ?h(?:ores)?)?)?\\.?$'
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
    const dataInici = iso(dia1, primer, anyInici)
    const dataFi = iso(dia2, mes2, anyFi)
    return existeix(dataInici) && existeix(dataFi) ? [{ dataInici, dataFi, hora: hora(h, m) }] : []
  }
  const DIA = `\\d{1,2}(?: de (?:${MESOS.replace(/ /g, '|')}))?`
  const dies = new RegExp(`^(?:dia |dies )?(${DIA}(?:(?:,| i) ${DIA})*)${ANY}${HORA}`).exec(net)
  if (!dies) return []
  const [, llista = '', a1, a2, h, m] = dies
  // El mes pot anar només al darrer dia de cada mes: «20, 25 i 26 de desembre».
  const parts = llista.split(/,| i /).map((d) => d.trim().split(' de '))
  let nomMes = ''
  for (const part of [...parts].reverse()) nomMes = part[1] ??= nomMes
  if (!parts.at(-1)?.[1]) return []
  return parts
    .map(([dia = '', mesDia = '']) => {
      const salta = MESOS.indexOf(mesDia) < MESOS.indexOf(nomMes) ? 1 : 0
      const data = iso(dia, mesDia, Number(a1 ?? a2 ?? any) + salta)
      return { dataInici: data, dataFi: data, hora: hora(h, m) }
    })
    .filter((d) => existeix(d.dataInici))
}

// Un text sense any: el que deixa la data més a prop d'avui. Si diu el dia de la
// setmana i no és el que toca, la font s'equivoca i no se'n fa cas.
export function datesProperes(text: string, avui: string): DataText[] {
  const any = Number(avui.slice(0, 4))
  const lluny = ([d]: DataText[]) => Math.abs(Date.parse(d?.dataInici ?? '') - Date.parse(avui))
  const [dates = []] = [any - 1, any, any + 1]
    .map((a) => datesEnCatala(text, a))
    .filter((d) => d.length > 0)
    .sort((a, b) => lluny(a) - lluny(b))
  const dia = SETMANA.split(' ').indexOf(normalitza(text).split(/[ ,]/)[0] ?? '')
  const primera = dates[0]?.dataInici
  return dia >= 0 && primera && new Date(primera).getUTCDay() !== dia ? [] : dates
}

// L'única data que hi ha dins d'un text («Gran Quina – Dissabte 2 de Gener del 2027 –
// AFA»), i el text sense ella. Si no se sap quan es va publicar, ha de dur l'any o el
// dia de la setmana: si no, un acte de l'any passat semblaria d'enguany.
export function dataDinsText(
  text: string,
  publicat: string | undefined,
  avui: string
): { data: DataText; resta: string } | null {
  const patro = new RegExp(
    `[\\s–-]*(?:\\bel (?:dia )?|\\bdia )?(?:\\b(${SETMANA.replace(/ /g, '|')}),? )?` +
      `\\b(\\d{1,2}) (?:de |d['’])?(${MESOS.replace(/ /g, '|').replace('marc', 'març')})(?!\\p{L})` +
      `(?: del? (\\d{4}))?`,
    'giu'
  )
  const trobades = [...text.matchAll(patro)].flatMap(([tros, setmana, dia, mes, any]) => {
    if (!publicat && !setmana && !any) return []
    const escrita = `${setmana ? `${setmana} ` : ''}${dia} de ${mes}${any ? ` de ${any}` : ''}`
    const [data] = datesProperes(escrita, publicat ?? avui)
    return data && data.dataInici >= (publicat ?? '') ? [{ data, tros }] : []
  })
  const [primera] = trobades
  if (!primera || trobades.some((t) => t.data.dataInici !== primera.data.dataInici)) return null
  return { data: primera.data, resta: text.replace(primera.tros, '').trim() }
}

// Horari al principi d'un text («De 18.30 a 20 h», «17 h», «18.30 i 19.15 h») i el
// que ve darrere. «24 h» és la mitjanit de l'endemà.
export function horariEnCatala(text: string): (Hores & { resta: string; endema: boolean }) | null {
  const m =
    /^(?:a partir )?(?:(?:de|a) les |de |d['’])?(\d{1,2})(?:[.:](\d\d))?(?: ?h)?(?: (a|i) (?:les )?(\d{1,2})(?:[.:](\d\d))?)? ?h\b\.?/i.exec(
      text
    )
  if (!m) return null
  const hora = (h?: string, min = '00') => (h ? horaDe(`${h.padStart(2, '0')}:${min}`) : null)
  const endema = m[1] === '24'
  const horaInici = endema ? null : hora(m[1], m[2])
  return {
    ...netejaHores(horaInici, m[3]?.toLowerCase() === 'a' ? hora(m[4], m[5]) : null, true),
    resta: text.slice(m[0].length).trim(),
    endema,
  }
}

const XIFRES = 'una dues tres quatre cinc sis set vuit nou deu onze dotze'.split(' ')

// L'horari que hi ha dins d'un text: «Dimarts 29 de desembre, de 16 a 19 hores», «18,
// 18.45 i 19.30 h», «a les cinc de la tarda». Amb més d'una franja («d'11 a 13 hores i
// de 16 a 19 hores») va de l'inici de la primera a la fi de la darrera.
export function horariDinsText(text: string): Hores | null {
  const net = normalitza(text)
    .replace(
      new RegExp(
        `(?<=\\bl(?:a|es) )(${XIFRES.join('|')}) del? (?:la )?(mati|migdia|tarda|vespre)\\b`,
        'g'
      ),
      (_, xifra: string, moment: string) => {
        const hora = XIFRES.indexOf(xifra) + 1
        return `${moment === 'mati' || hora === 12 ? hora : hora + 12} h`
      }
    )
    .replace(/\bhor(?:a|es?)\b/g, 'h')
  const HORA = '\\d{1,2}(?:[.:]\\d\\d)?'
  const ENLLAC = '(?: ?h)?(?:, (?=\\d)| i (?:(?:a |de )?les |de |d)?| a (?:les )?)'
  const franges = new RegExp(`(?<![\\d./:])${HORA}(?:${ENLLAC}${HORA})* ?h\\b`, 'g')
  for (const [tros] of net.matchAll(franges)) {
    const hores = [...tros.matchAll(/(\d{1,2})(?:[.:](\d\d))?/g)].map(([, h = '', min = '00']) =>
      horaDe(`${h.padStart(2, '0')}:${min}`)
    )
    // «Un taller de 2 hores» diu què dura, no a quina hora comença.
    if (!hores[0] || hores[0] < '07:00') continue
    // «A les 19 h i a les 21 h» són dues sessions, no una franja.
    const acaba = /(?<! i) a (?:les )?[\d.:]+ ?h$/.test(tros)
    return netejaHores(hores[0], (acaba && hores.at(-1)) || null, true)
  }
  return null
}
