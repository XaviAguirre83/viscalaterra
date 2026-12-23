// Avís per Telegram dels esdeveniments NOUS que el classificador no ha sabut
// etiquetar amb seguretat (classifica-agenda.ts torna []): s'envien en un sol
// missatge per execució perquè es classifiquin a mà. Sense TELEGRAM_BOT_TOKEN i
// TELEGRAM_CHAT_ID no s'envia res. Una fallada de l'enviament no fa fallar mai
// la importació: els títols queden igualment al log.

import { fetchAmbReintents } from './xarxa'

export interface PendentClassificar {
  titol: string
  url: string
}

// Telegram rebutja els missatges de més de 4096 caràcters.
const MAX_MISSATGE = 4000

function trosseja(capcalera: string, linies: string[]): string[] {
  const missatges: string[] = []
  let actual = capcalera
  for (const linia of linies) {
    if (actual.length + linia.length + 2 > MAX_MISSATGE) {
      missatges.push(actual)
      actual = linia
    } else {
      actual += `\n\n${linia}`
    }
  }
  missatges.push(actual)
  return missatges
}

export async function avisaPendents(origen: string, pendents: PendentClassificar[]): Promise<void> {
  if (pendents.length === 0) return
  const linies = pendents.map((p) => `• ${p.titol}\n${p.url}`)
  console.log(`  · ${pendents.length} esdeveniments nous sense subtema:\n${linies.join('\n')}`)

  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  if (!token || !chatId) {
    console.log('  · Telegram no configurat: no s’envia cap avís')
    return
  }

  const capcalera = `${origen}: ${pendents.length} esdeveniments sense classificar`
  try {
    for (const text of trosseja(capcalera, linies)) {
      const res = await fetchAmbReintents(`https://api.telegram.org/bot${token}/sendMessage`, 3, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      })
      if (!res.ok) throw new Error(`Telegram respon ${res.status}`)
    }
    console.log('  ✓ Avís enviat per Telegram')
  } catch (err) {
    console.error(`  ✗ No s'ha pogut enviar l'avís per Telegram: ${(err as Error).message}`)
  }
}
