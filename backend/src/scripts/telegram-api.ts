// Crida mínima a l'API de bots de Telegram. Els errors no porten mai l'adreça,
// que conté el token.

export type ApiTelegram = <T = unknown>(metode: string, cos: object) => Promise<T>

// En local el bot és un altre, de proves. El del servidor només el pot atendre un procés, i els
// botons porten els ids de la BD d'on surt l'avís: contestats al servidor, tocarien uns altres
// actes.
export function configTelegram(): { token: string; chatId: string } | null {
  const { NODE_ENV, TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_TOKEN_PROVES } = process.env
  const token = NODE_ENV === 'production' ? TELEGRAM_BOT_TOKEN : TELEGRAM_BOT_TOKEN_PROVES
  const chatId = process.env.TELEGRAM_CHAT_ID
  return token && chatId ? { token, chatId } : null
}

export function apiTelegram(token: string): ApiTelegram {
  return async <T>(metode: string, cos: object): Promise<T> => {
    for (let intent = 1; ; intent++) {
      const res = await fetch(`https://api.telegram.org/bot${token}/${metode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cos),
        // Per sobre dels 50 s del long polling de getUpdates.
        signal: AbortSignal.timeout(65_000),
      })
      const dades = (await res.json()) as {
        ok: boolean
        result: T
        description?: string
        parameters?: { retry_after?: number }
      }
      if (dades.ok) return dades.result
      const espera = dades.parameters?.retry_after
      if (!espera || intent >= 3) {
        throw new Error(`Telegram ${metode}: ${res.status} ${dades.description ?? ''}`)
      }
      await new Promise((resol) => setTimeout(resol, espera * 1000))
    }
  }
}
