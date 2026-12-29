// El que ni les regles ni Claude no saben decidir de la recollida de l'Agenda (agenda-recull.ts)
// es pregunta a l'usuari per Telegram: un missatge per acte amb tot el que se'n sap, perquè no hagi
// d'obrir cap cartell. Contesta amb els botons de sempre (bot-telegram.ts); la resposta es desa a
// la taula intermèdia i es publica al moment.

import { pool } from '../db'
import { enTransaccio, publica } from './agenda-publica'
import { missatgePendent, type ActePerClassificar, type Pendent } from './botons-agenda'
import { apiTelegram, configTelegram } from './telegram-api'

// Les files `o` que són el mateix acte que `r`, potser en una altra data: una sola pregunta.
const MATEIX_ACTE = `(o.comarca, o.titol) = (r.comarca, r.titol) AND o.cartell IS NULL
  AND (o.municipi_codi, o.lloc_nom, o.motiu)
      IS NOT DISTINCT FROM (r.municipi_codi, r.lloc_nom, r.motiu)`

const DIA = new Intl.DateTimeFormat('ca', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

interface Data {
  inici: string
  fi: string
  hores: string
}
function quan({ inici, fi, hores }: Data): string {
  const dies = [...new Set([inici, fi])].map((dia) => DIA.format(new Date(dia))).join(' – ')
  return [`📅 ${dies}`, hores].filter(Boolean).join(' · ')
}

interface Dubte extends Pendent {
  fila: number
}

// Amb `nousDe`, només els d'aquesta comarca que encara no s'han preguntat.
export async function dubtes(nousDe: string | null = null): Promise<Dubte[]> {
  const { rows } = await pool.query<{
    fila: number
    titol: string
    pregunta: string | null
    lloc: string | null
    origen: string | null
    url: string | null
    dates: Data[]
  }>(
    `SELECT min(r.id) AS fila, r.titol, r.motiu AS pregunta, COALESCE(r.lloc_nom, m.nom) AS lloc,
            min(r.font_nom) AS origen, min(r.font_url) AS url,
            json_agg(json_build_object('inici', r.data_inici, 'fi', r.data_fi, 'hores',
              concat_ws('–', to_char(r.hora_inici, 'HH24:MI'), to_char(r.hora_fi, 'HH24:MI')))
              ORDER BY r.data_inici, r.hora_inici) AS dates
     FROM esdeveniments_recollits r LEFT JOIN municipis m ON m.codi = r.municipi_codi
     WHERE r.estat = 'dubte' AND r.repetit_de IS NULL AND NOT r.retirat
       AND r.data_fi >= CURRENT_DATE
       AND ($1::text IS NULL OR (r.comarca = $1 AND r.preguntat_at IS NULL))
     GROUP BY r.comarca, r.titol, r.motiu, r.municipi_codi, r.lloc_nom, m.nom
     ORDER BY min(r.data_inici), min(r.id)`,
    [nousDe]
  )
  return rows.map(({ fila, titol, pregunta, lloc, origen, url, dates }) => ({
    fila,
    id: `r${fila}`,
    titol,
    detalls: [
      ...dates.map(quan),
      ...(lloc ? [`📍 ${lloc}`] : []),
      ...(pregunta ? [`❓ ${pregunta}`] : []),
    ],
    origen,
    // El que un PDF diu de l'acte ja és al missatge.
    url: url && /\.pdf\b/i.test(url) ? null : url,
  }))
}

// Cada dubte s'envia una sola vegada; els que no es contesten surten amb /pendents.
export async function pregunta(comarca: string): Promise<void> {
  const nous = await dubtes(comarca)
  const config = configTelegram()
  if (!nous.length || !config) {
    console.log(`  · ${nous.length} dubtes per preguntar${config ? '' : ' (sense Telegram)'}`)
    return
  }
  const api = apiTelegram(config.token)
  for (const d of nous) {
    await api('sendMessage', { chat_id: config.chatId, ...missatgePendent(d) })
    await pool.query(
      `UPDATE esdeveniments_recollits o SET preguntat_at = now()
       FROM esdeveniments_recollits r WHERE r.id = $1 AND ${MATEIX_ACTE}`,
      [d.fila]
    )
    // Telegram limita a un missatge per segon i xat.
    await new Promise((resol) => setTimeout(resol, 1100))
  }
  console.log(`  ✓ ${nous.length} dubtes enviats per Telegram`)
}

// L'acte d'una fila de la taula, per als botons.
export async function acteRecollit(fila: number): Promise<ActePerClassificar | null> {
  const triats = async () => {
    const { rows } = await pool.query<{ subtemes: string[] }>(
      'SELECT subtemes FROM esdeveniments_recollits WHERE id = $1',
      [fila]
    )
    return rows[0]?.subtemes
  }
  // Sense cap etiqueta torna a ser un dubte: la pregunta es queda a `motiu`.
  const decideix = (estat: 'classificat' | 'descartat' | 'dubte', subtemes: string[]) =>
    enTransaccio(async (client) => {
      const { rows } = await client.query<{ id: number; comarca: string }>(
        `UPDATE esdeveniments_recollits o SET estat = $2, subtemes = $3, decidit_per = $4
         FROM esdeveniments_recollits r WHERE r.id = $1 AND ${MATEIX_ACTE}
         RETURNING o.id, o.comarca`,
        [fila, estat, subtemes, estat === 'dubte' ? 'claude' : 'usuari']
      )
      const files = rows.map((r) => r.id)
      if (rows[0]) await publica(client, rows[0].comarca, files)
    })

  if (!(await triats())) return null
  return {
    id: `r${fila}`,
    subtemes: async () => (await triats()) ?? [],
    etiqueta: async (codi, posa) => {
      const nous = new Set(await triats())
      if (posa) nous.add(codi)
      else nous.delete(codi)
      await decideix(nous.size ? 'classificat' : 'dubte', [...nous])
    },
    marcaPrivat: (privat) => decideix(privat ? 'descartat' : 'dubte', []),
  }
}
