// Avís per Telegram dels esdeveniments NOUS que el classificador no ha sabut
// etiquetar amb seguretat (classifica-agenda.ts torna []). Al servidor, un
// missatge per esdeveniment amb botons per classificar-lo (els atén
// bot-telegram.ts, dins del backend). Fora de producció, només un resum: els ids
// són els de la BD local i el bot, que corre al servidor, en tocaria uns altres.
// Sense TELEGRAM_BOT_TOKEN i TELEGRAM_CHAT_ID no s'envia res. Una fallada de
// l'enviament no fa fallar mai la importació: els títols queden al log.

import { pool } from '../db'
import { missatgePendent } from './botons-agenda'
import { ES_PRIVAT } from './negocis-privats'
import { apiTelegram, configTelegram } from './telegram-api'

export interface PendentClassificar {
  id: number
  titol: string
  url: string
}

// Més missatges de cop serien una allau; la resta es demanen amb /pendents.
const MAX_AMB_BOTONS = 20

export async function avisaPendents(origen: string, pendents: PendentClassificar[]): Promise<void> {
  // Una data nova d'un acte ja marcat com a negoci privat no es torna a preguntar.
  const { rows } = await pool.query<{ id: number }>(
    `SELECT e.id FROM esdeveniments e WHERE e.id = ANY($1) AND ${ES_PRIVAT}`,
    [pendents.map((p) => p.id)]
  )
  const privats = new Set(rows.map((r) => r.id))
  // Un avís per acte: el bot classifica de cop totes les dates amb el mateix títol.
  const perAvisar = pendents.filter((p) => !privats.has(p.id))
  const actes = [...new Map(perAvisar.map((p) => [p.titol, p])).values()]
  if (actes.length === 0) return
  const linies = actes.map((p) => `• ${p.titol}\n${p.url}`)
  console.log(`  · ${actes.length} esdeveniments nous sense subtema:\n${linies.join('\n')}`)

  const config = configTelegram()
  if (!config) {
    console.log('  · Telegram no configurat: no s’envia cap avís')
    return
  }

  const api = apiTelegram(config.token)
  const capcalera = `${origen}: ${actes.length} esdeveniments sense classificar`
  try {
    if (process.env.NODE_ENV === 'production') {
      for (const p of actes.slice(0, MAX_AMB_BOTONS)) {
        await api('sendMessage', { chat_id: config.chatId, ...missatgePendent(p, origen) })
        // Telegram limita a un missatge per segon i xat.
        await new Promise((resol) => setTimeout(resol, 1100))
      }
      const resta = actes.length - MAX_AMB_BOTONS
      if (resta > 0) {
        await api('sendMessage', {
          chat_id: config.chatId,
          text: `${origen}: en queden ${resta} més. Escriu /pendents per veure'ls.`,
        })
      }
    } else {
      // Telegram rebutja els missatges de més de 4096 caràcters.
      const text = `${capcalera}\n\n${linies.join('\n\n')}`.slice(0, 4000)
      await api('sendMessage', { chat_id: config.chatId, text })
    }
    console.log('  ✓ Avís enviat per Telegram')
  } catch (err) {
    console.error(`  ✗ No s'ha pogut enviar l'avís per Telegram: ${(err as Error).message}`)
  }
}
