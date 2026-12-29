// Passa a l'Agenda (`esdeveniments`) el que a la taula intermèdia ja està net (agenda-recull.ts).
// L'Agenda queda com diu la taula: hi entren els actes classificats, s'hi canvia el que ha
// canviat i en surten els que la taula ja no dona per bons. Els que ja han passat no es toquen.
//
// Els negocis privats que ha marcat l'usuari també hi van, amb la marca que fa que no surtin
// enlloc (negocis-privats.ts): la taula es buida cada setmana, i així no se li torna a preguntar.

import type { PoolClient } from 'pg'
import { pool } from '../db'

export async function enTransaccio<T>(fes: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // D'una en una: dues recollides alhora no veurien els repetits l'una de l'altra.
    await client.query('LOCK TABLE esdeveniments_recollits IN SHARE ROW EXCLUSIVE MODE')
    const resultat = await fes(client)
    await client.query('COMMIT')
    return resultat
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

// El que hi ha d'haver a l'Agenda, de la comarca $1 i, si se'n diuen, només de les files $2.
// Descartar un acte per negoci privat ho fa l'usuari, ara o en una altra data ('agenda').
const BONS = `SELECT r.*, r.estat = 'descartat' AS privat
  FROM esdeveniments_recollits r
  WHERE r.comarca = $1 AND ($2::int[] IS NULL OR r.id = ANY($2::int[]))
    AND r.repetit_de IS NULL AND NOT r.retirat
    AND (r.estat = 'classificat'
         OR (r.estat = 'descartat' AND r.decidit_per IN ('agenda', 'usuari')))`
const PUBLICATS = `esdeveniments e JOIN (${BONS}) b ON b.font = e.font AND b.font_id = e.font_id`

interface Publicacio {
  actes: number
  nous: number
  trets: { titol: string; data: string }[]
}

// Amb `files` (ids de la taula) només es toquen aquestes. Sense, tota la comarca: també surten de
// l'Agenda els actes que hi havia i que la taula no porta.
export async function publica(
  client: PoolClient,
  comarca: string,
  files: number[] | null = null
): Promise<Publicacio> {
  const params = [comarca, files]
  const { rows: trets } = await client.query<Publicacio['trets'][number]>(
    `DELETE FROM esdeveniments e
     WHERE starts_with(e.font, 'agenda-' || $1) AND e.data_fi >= CURRENT_DATE
       AND ($2::int[] IS NULL OR EXISTS (
         SELECT 1 FROM esdeveniments_recollits r
         WHERE r.id = ANY($2::int[]) AND r.font = e.font AND r.font_id = e.font_id))
       AND NOT EXISTS (
         SELECT 1 FROM (${BONS}) b WHERE b.font = e.font AND b.font_id = e.font_id)
       -- La marca de negoci privat només se'n va si l'usuari la desfà.
       AND (NOT e.negoci_privat OR EXISTS (
         SELECT 1 FROM esdeveniments_recollits r
         WHERE r.font = e.font AND r.font_id = e.font_id AND r.estat = 'dubte'))
     RETURNING e.titol, to_char(e.data_inici, 'YYYY-MM-DD') AS data`,
    params
  )
  const { rows: posats } = await client.query<{ nou: boolean; privat: boolean }>(
    `INSERT INTO esdeveniments AS e
       (titol, data_inici, data_fi, hora_inici, hora_fi, lloc_nom, municipi_codi,
        font, font_id, font_nom, font_url, negoci_privat)
     SELECT titol, data_inici, data_fi, hora_inici, hora_fi, lloc_nom, municipi_codi,
            font, font_id, font_nom, font_url, privat
     FROM (${BONS}) b
     ON CONFLICT (font, font_id) DO UPDATE SET
       titol = EXCLUDED.titol, data_inici = EXCLUDED.data_inici, data_fi = EXCLUDED.data_fi,
       hora_inici = EXCLUDED.hora_inici, hora_fi = EXCLUDED.hora_fi,
       lloc_nom = EXCLUDED.lloc_nom, municipi_codi = EXCLUDED.municipi_codi,
       font_nom = EXCLUDED.font_nom, font_url = EXCLUDED.font_url,
       negoci_privat = EXCLUDED.negoci_privat, actualitzat_at = now()
     RETURNING (xmax = 0) AS nou, e.negoci_privat AS privat`,
    params
  )
  await client.query(
    `DELETE FROM esdeveniments_subtemes s USING ${PUBLICATS}
     WHERE s.esdeveniment_id = e.id AND s.subtema_codi <> ALL (b.subtemes)`,
    params
  )
  await client.query(
    `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
     SELECT e.id, unnest(b.subtemes) FROM ${PUBLICATS}
     ON CONFLICT DO NOTHING`,
    params
  )
  // Les altres fonts que porten el mateix acte.
  await client.query(
    `DELETE FROM esdeveniments_fonts f USING ${PUBLICATS} WHERE f.esdeveniment_id = e.id`,
    params
  )
  await client.query(
    `INSERT INTO esdeveniments_fonts (esdeveniment_id, nom, url)
     SELECT e.id, r.font_nom, r.font_url
     FROM ${PUBLICATS}
     JOIN esdeveniments_recollits r ON r.repetit_de = b.id AND NOT r.retirat
     WHERE r.font_url <> e.font_url
     ON CONFLICT DO NOTHING`,
    params
  )
  const actes = posats.filter((p) => !p.privat)
  return { actes: actes.length, nous: actes.filter((p) => p.nou).length, trets }
}

export async function publicaComarca(comarca: string): Promise<void> {
  const { actes, nous, trets } = await enTransaccio(async (client) => {
    const { rows } = await client.query<{ recollits: number; pendents: number }>(
      `SELECT count(*)::int AS recollits,
              (count(*) FILTER (WHERE estat IN ('nou', 'per-llegir')
                                  AND repetit_de IS NULL AND NOT retirat))::int AS pendents
       FROM esdeveniments_recollits WHERE comarca = $1`,
      [comarca]
    )
    const { recollits, pendents } = rows[0]!
    // Si es publiqués a mitges, sortirien de l'Agenda actes que encara no s'han mirat.
    if (!recollits) throw new Error(`no hi ha res recollit de «${comarca}»`)
    if (pendents) throw new Error(`no es publica res: files per llegir o decidir, ${pendents}`)
    return publica(client, comarca)
  })
  for (const { titol, data } of trets) console.log(`  − surt de l'Agenda: «${titol}» (${data})`)
  console.log(`  ✓ ${actes} actes a l'Agenda (${nous} de nous) i ${trets.length} de trets`)
}
