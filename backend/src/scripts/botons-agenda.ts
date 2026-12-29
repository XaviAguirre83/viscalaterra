// Teclats del bot per classificar un esdeveniment: tema → subtema, se'n poden
// marcar uns quants. `callback_data` (màx. 64 bytes): «acció:id[:codi]», amb l'id de
// `esdeveniments` o, amb una «r» al davant, el de la taula intermèdia (agenda-dubtes.ts).
//   h:id       llista de temes          a:id:codi  afegeix el subtema
//   t:id:tema  subtemes d'un tema       d:id:codi  el treu
//   f:id       fet (o saltar)
//   p:id       negoci privat: fora de l'Agenda      r:id   l'hi torna

import { CATALEG_AGENDA } from './cataleg-agenda'

export interface Boto {
  text: string
  callback_data: string
}
export interface Teclat {
  inline_keyboard: Boto[][]
}

type IdActe = number | string

// El que diu el missatge d'un acte per classificar.
export interface Pendent {
  id: IdActe
  titol: string
  // Una línia cadascun: les dates, el lloc, la pregunta…
  detalls?: string[]
  origen: string | null
  url: string | null
}

// El que en poden fer els botons.
export interface ActePerClassificar {
  id: IdActe
  subtemes: () => Promise<string[]>
  etiqueta: (codi: string, posa: boolean) => Promise<void>
  marcaPrivat: (privat: boolean) => Promise<void>
}

function deDosEnDos(botons: Boto[]): Boto[][] {
  const files: Boto[][] = []
  for (let i = 0; i < botons.length; i += 2) files.push(botons.slice(i, i + 2))
  return files
}

export function teclatTemes(id: IdActe, triats: string[]): Teclat {
  const temes = CATALEG_AGENDA.map((t) => ({ text: t.nom, callback_data: `t:${id}:${t.codi}` }))
  const privat = { text: '🚫 Negoci privat', callback_data: `p:${id}` }
  const final = { text: triats.length > 0 ? '✅ Fet' : 'Saltar', callback_data: `f:${id}` }
  return { inline_keyboard: [...deDosEnDos(temes), [privat], [final]] }
}

export function teclatPrivat(id: IdActe): Teclat {
  return { inline_keyboard: [[{ text: '↩️ Desfés', callback_data: `r:${id}` }]] }
}

export function teclatSubtemes(id: IdActe, codiTema: string, triats: string[]): Teclat | null {
  const tema = CATALEG_AGENDA.find((t) => t.codi === codiTema)
  if (!tema) return null
  // L'últim botó desa el TEMA sencer (convenció de categories.ts).
  const opcions = [...tema.subtemes, { codi: tema.codi, nom: `Només «${tema.nom}»` }]
  const botons = opcions.map((o) => {
    const triat = triats.includes(o.codi)
    return {
      text: triat ? `✓ ${o.nom}` : o.nom,
      callback_data: `${triat ? 'd' : 'a'}:${id}:${o.codi}`,
    }
  })
  const peu: Boto[] = [{ text: '« Temes', callback_data: `h:${id}` }]
  if (triats.length > 0) peu.push({ text: '✅ Fet', callback_data: `f:${id}` })
  return { inline_keyboard: [...deDosEnDos(botons), peu] }
}

// El tema on s'ha de tornar a pintar el teclat després de marcar `codi`.
export function temaDe(codi: string): string | null {
  const tema = CATALEG_AGENDA.find(
    (t) => t.codi === codi || t.subtemes.some((s) => s.codi === codi)
  )
  return tema?.codi ?? null
}

export function nomDe(codi: string): string {
  for (const t of CATALEG_AGENDA) {
    if (t.codi === codi) return t.nom
    const s = t.subtemes.find((sub) => sub.codi === codi)
    if (s) return s.nom
  }
  return codi
}

export function missatgePendent(p: Pendent): { text: string; reply_markup: Teclat } {
  return {
    text: [p.titol, ...(p.detalls ?? []), p.origen, p.url].filter(Boolean).join('\n'),
    reply_markup: teclatTemes(p.id, []),
  }
}
