// Baixa un PDF i en treu el text, amb la posició, la mida i la lletra de cada tros. Tot passa
// en memòria: el PDF no es desa enlloc.

import { getDocumentProxy } from 'unpdf'
import { UA_NAVEGADOR } from '../agenda-comu'
import { fetchAmbReintents } from '../xarxa'
import type { PaginaPdf } from './linies'

// L'adreça i el fitxer venen d'una web de fora: tot té un límit.
const MAX_BYTES = 40 * 1024 * 1024
const MAX_PAGINES = 80
const MAX_REDIRECCIONS = 5
const TERMINI_BAIXADA_MS = 90_000
const TERMINI_LECTURA_MS = 60_000

// Només https i un nom públic: ni una IP ni res de la xarxa interna del servidor.
const esPublica = (url: URL) =>
  url.protocol === 'https:' &&
  !url.port &&
  /\.[a-z][a-z0-9-]+$/.test(url.hostname) &&
  !/\.(?:local|localhost|internal|lan)$/.test(url.hostname)

// «drive.google.com/file/d/ID/view» és la pàgina que l'ensenya, no el fitxer.
const directa = (url: string) =>
  url.replace(
    /^https:\/\/drive\.google\.com\/file\/d\/([\w-]+).*$/,
    'https://drive.google.com/uc?export=download&id=$1'
  )

async function baixa(adreca: string): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(TERMINI_BAIXADA_MS)
  let url = new URL(directa(adreca.replace(/^http:/, 'https:')))
  for (let salts = 0; salts <= MAX_REDIRECCIONS; salts++) {
    if (!esPublica(url)) throw new Error(`adreça no permesa (${url.host})`)
    const res = await fetchAmbReintents(url.href, 2, {
      headers: { 'User-Agent': UA_NAVEGADOR },
      redirect: 'manual',
      signal,
    })
    const desti = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && desti) {
      await res.body?.cancel()
      url = new URL(desti, url)
      continue
    }
    if (!res.ok || !res.body) throw new Error(`error ${res.status} de ${url.host}`)
    const trossos: Uint8Array[] = []
    let bytes = 0
    for await (const tros of res.body) {
      bytes += tros.length
      if (bytes > MAX_BYTES) throw new Error('el fitxer pesa massa')
      trossos.push(tros)
    }
    const dades = Buffer.concat(trossos)
    if (!dades.subarray(0, 1024).includes('%PDF-')) throw new Error('no és un PDF')
    // pdf.js no vol un Buffer.
    return new Uint8Array(dades)
  }
  throw new Error('massa redireccions')
}

type Document = Awaited<ReturnType<typeof getDocumentProxy>>
type Pagina = Awaited<ReturnType<Document['getPage']>>

const rodo = (n: number) => Math.round(n * 10) / 10

async function textDeLaPagina(pagina: Pagina): Promise<PaginaPdf> {
  // Carrega les lletres: sense això no se'n sap el nom.
  await pagina.getOperatorList().catch(() => null)
  const { items } = await pagina.getTextContent()
  const [x0 = 0, , , y1 = 0] = pagina.view
  const noms = new Map<string, string>()
  const lletra = (id: string) => {
    const conegut = noms.get(id)
    if (conegut !== undefined) return conegut
    const font: unknown = pagina.commonObjs.has(id) ? pagina.commonObjs.get(id) : null
    const nom = (font as { name?: string } | null)?.name ?? ''
    // «ABCDEF+Gotham-Bold»: el prefix no diu res.
    noms.set(id, nom.replace(/^[A-Z]{6}\+/, ''))
    return noms.get(id)!
  }
  const trossos: PaginaPdf['trossos'] = []
  let espai = false
  for (const item of items) {
    if (!('str' in item)) continue
    if (item.str.trim()) {
      const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = item.transform as number[]
      trossos.push({
        text: item.str,
        x: rodo(x - x0),
        y: rodo(y1 - y),
        ample: rodo(item.width),
        mida: rodo(Math.hypot(c, d)),
        angle: Math.round((Math.atan2(b, a) * 180) / Math.PI),
        lletra: lletra(item.fontName),
        espai,
      })
    }
    espai = /\s$/.test(item.str) || item.hasEOL
  }
  pagina.cleanup()
  return { trossos }
}

export async function textDelPdf(dades: Uint8Array): Promise<PaginaPdf[]> {
  // Amb `maxImageSize` no es descodifica cap imatge: només se'n vol el text.
  const pdf = await getDocumentProxy(dades, {
    verbosity: 0,
    maxImageSize: 1,
    fontExtraProperties: true,
  })
  try {
    if (pdf.numPages > MAX_PAGINES) throw new Error(`té ${pdf.numPages} pàgines`)
    const limit = performance.now() + TERMINI_LECTURA_MS
    const pagines: PaginaPdf[] = []
    for (let n = 1; n <= pdf.numPages; n++) {
      if (performance.now() > limit) throw new Error('costa massa de llegir')
      pagines.push(await textDeLaPagina(await pdf.getPage(n)))
    }
    return pagines
  } finally {
    await pdf.loadingTask.destroy()
  }
}

export const baixaPdf = async (url: string): Promise<PaginaPdf[]> => textDelPdf(await baixa(url))
