// Atén els botons de classificació (vegeu botons-agenda.ts) i l'ordre /pendents.
// Long polling: el backend pregunta a Telegram, no cal obrir res cap enfora.
// Només UN procés per bot pot preguntar: s'arrenca només en producció. Només
// obeeix el xat TELEGRAM_CHAT_ID.
//
// Un acte amb diverses dates són diverses files amb la mateixa font i el mateix
// títol: aquí compten com un de sol i es classifiquen d'un sol cop. «Negoci privat»
// és més estricte amb quin acte és: vegeu negocis-privats.ts.

import { pool } from '../db'
import {
  missatgePendent,
  nomDe,
  teclatPrivat,
  teclatSubtemes,
  teclatTemes,
  temaDe,
} from './botons-agenda'
import { ES_PRIVAT, marcaPrivat } from './negocis-privats'
import { apiTelegram, configTelegram, type ApiTelegram } from './telegram-api'

export interface Update {
  update_id: number
  message?: { chat: { id: number }; text?: string }
  callback_query?: {
    id: string
    data?: string
    from: { id: number }
    message?: { message_id: number; chat: { id: number }; text?: string }
  }
}

const PENDENTS_PER_TANDA = 5
const AJUDA = 'Escriu /pendents per veure els actes que falten per classificar.'

// Totes les dates de l'acte de la fila $1, ella inclosa.
const DATES_DE_LACTE = `SELECT o.id FROM esdeveniments e
  JOIN esdeveniments o ON o.font = e.font AND o.titol = e.titol
  WHERE e.id = $1`

async function subtemesDe(id: number): Promise<string[]> {
  const { rows } = await pool.query<{ subtema_codi: string }>(
    'SELECT subtema_codi FROM esdeveniments_subtemes WHERE esdeveniment_id = $1 ORDER BY 1',
    [id]
  )
  return rows.map((r) => r.subtema_codi)
}

// `saltats` recorda els ja ensenyats perquè /pendents avanci (fins al reinici).
async function enviaPendents(api: ApiTelegram, chatId: string, saltats: Set<number>) {
  const { rows } = await pool.query<{
    id: number
    titol: string
    url: string | null
    origen: string | null
  }>(
    // Un per acte: la primera data vigent que encara no té classificació.
    `SELECT id, titol, url, origen
     FROM (
       SELECT DISTINCT ON (e.font, e.titol)
              e.id, e.titol, e.font_url AS url, e.font_nom AS origen, e.data_inici
       FROM esdeveniments e
       WHERE e.data_fi >= CURRENT_DATE
         AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes s WHERE s.esdeveniment_id = e.id)
         AND NOT ${ES_PRIVAT}
       ORDER BY e.font, e.titol, e.data_inici, e.id
     ) actes
     ORDER BY data_inici, id`
  )
  let tanda = rows.filter((r) => !saltats.has(r.id))
  if (tanda.length === 0) {
    saltats.clear()
    tanda = rows
  }
  for (const ev of tanda.slice(0, PENDENTS_PER_TANDA)) {
    saltats.add(ev.id)
    await api('sendMessage', { chat_id: chatId, ...missatgePendent(ev, ev.origen ?? '') })
  }
  await api('sendMessage', {
    chat_id: chatId,
    text:
      rows.length === 0
        ? 'No queda cap esdeveniment vigent sense classificar.'
        : `${rows.length} sense classificar. Escriu /pendents per veure'n més.`,
  })
}

export async function tractaUpdate(
  update: Update,
  api: ApiTelegram,
  chatId: string,
  saltats: Set<number> = new Set()
): Promise<void> {
  const { message, callback_query: clic } = update
  if (message) {
    if (String(message.chat.id) !== chatId) return
    // Escrita a mà, l'ordre pot sortir «/Pendents», «pendents» o «/pendientes». A la resta es
    // respon amb l'ajuda: en buidar el xat se'n perd l'enllaç, i el silenci sembla una avaria.
    if (/^\/?pend/i.test(message.text ?? '')) await enviaPendents(api, chatId, saltats)
    else await api('sendMessage', { chat_id: chatId, text: AJUDA })
    return
  }
  if (!clic?.message || String(clic.from.id) !== chatId) return

  const [accio, idText, codi] = (clic.data ?? '').split(':')
  const id = Number(idText)
  if (!Number.isInteger(id) || id <= 0) return
  const resposta = (text?: string) =>
    api('answerCallbackQuery', { callback_query_id: clic.id, text }).catch(() => undefined)

  const { rowCount } = await pool.query('SELECT 1 FROM esdeveniments WHERE id = $1', [id])
  if (!rowCount) {
    await resposta('Aquest esdeveniment ja no existeix')
    return
  }

  const xat = { chat_id: chatId, message_id: clic.message.message_id }
  const base = (clic.message.text ?? '').split('\n\n→')[0]

  if (accio === 'p' || accio === 'r') {
    const privat = accio === 'p'
    await marcaPrivat(id, privat)
    await resposta(privat ? "Fora de l'Agenda" : "Torna a l'Agenda")
    await api('editMessageText', {
      ...xat,
      text: privat ? `${base}\n\n→ Negoci privat: fora de l'Agenda` : base,
      reply_markup: privat ? teclatPrivat(id) : teclatTemes(id, await subtemesDe(id)),
    })
    return
  }

  if ((accio === 'a' || accio === 'd') && codi && temaDe(codi)) {
    await pool.query(
      accio === 'a'
        ? `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
           SELECT d.id, $2::text FROM (${DATES_DE_LACTE}) d ON CONFLICT DO NOTHING`
        : `DELETE FROM esdeveniments_subtemes
           WHERE subtema_codi = $2 AND esdeveniment_id IN (${DATES_DE_LACTE})`,
      [id, codi]
    )
  }

  const triats = await subtemesDe(id)
  await resposta(accio === 'a' ? 'Desat' : accio === 'd' ? 'Tret' : undefined)

  if (accio === 'f') {
    const resum = triats.length > 0 ? triats.map(nomDe).join(', ') : 'sense classificar'
    await api('editMessageText', { ...xat, text: `${base}\n\n→ ${resum}` })
    return
  }
  const codiTema = accio === 't' ? codi : codi ? temaDe(codi) : null
  const teclat = (codiTema ? teclatSubtemes(id, codiTema, triats) : null) ?? teclatTemes(id, triats)
  await api('editMessageReplyMarkup', { ...xat, reply_markup: teclat })
}

export function iniciaBotTelegram(): void {
  const config = configTelegram()
  if (!config) return
  const api = apiTelegram(config.token)
  const saltats = new Set<number>()

  void (async () => {
    let offset = 0
    console.log('[bot] escoltant Telegram')
    // El botó «Menú» del xat: l'ordre hi és encara que se'n buidi l'historial.
    await api('setMyCommands', {
      commands: [{ command: 'pendents', description: 'Actes per classificar' }],
      scope: { type: 'chat', chat_id: config.chatId },
    }).catch((err: Error) => console.error(`[bot] ${err.message}`))
    for (;;) {
      try {
        const updates = await api<Update[]>('getUpdates', {
          offset,
          timeout: 50,
          allowed_updates: ['message', 'callback_query'],
        })
        for (const update of updates) {
          offset = update.update_id + 1
          // Un update que falla no atura els altres ni es torna a demanar.
          await tractaUpdate(update, api, config.chatId, saltats).catch((err: Error) =>
            console.error(`[bot] ${err.message}`)
          )
        }
      } catch (err) {
        console.error(`[bot] ${(err as Error).message}`)
        await new Promise((resol) => setTimeout(resol, 10_000))
      }
    }
  })()
}
