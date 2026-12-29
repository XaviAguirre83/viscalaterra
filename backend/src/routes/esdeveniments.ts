import { Router } from 'express'
import { pool } from '../db'
import { ES_PRIVAT } from '../scripts/negocis-privats'

const router = Router()

// Mateix límit defensiu que `llocs` (947 municipis a tot Catalunya).
const MAX_MUNICIPIS = 1000
// Mateix límit que `llocs` (vegeu el seu comentari): marcar tot el Què? de
// l'Agenda són uns 60 subtemes + temes sencers; 500 hi queda folgat.
const MAX_SUBTEMES = 500

function arrayDeCodis(valor: unknown, max: number): string[] | null {
  if (!Array.isArray(valor) || valor.length > max) return null
  const codis: string[] = []
  for (const v of valor) {
    if (typeof v !== 'string') return null
    const net = v.trim()
    if (!net || net.length > 64) return null
    codis.push(net)
  }
  return codis
}

// 'YYYY-MM-DD', tal com surt d'un <input type="date"> i de SeleccioTemporal.
const RE_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/
function dataIsoOCap(valor: unknown): string | null | undefined {
  if (valor === undefined || valor === null) return null
  return typeof valor === 'string' && RE_DATA_ISO.test(valor) ? valor : undefined
}

/**
 * POST /api/esdeveniments/cerca
 *
 * Cos: { municipis?: string[], dataInici?: string, dataFi?: string|null, subtemes?: string[] }
 *   - municipis: codis de municipi que delimiten el On?. Omès o buit ⇒ tot
 *     l'àmbit on hi ha dades (de moment, només la Val d'Aran).
 *   - dataInici/dataFi: rang del Quan? en mode 'dates' (únic mode que filtra
 *     de moment — 'YYYY-MM-DD'). dataFi pot faltar (rang obert des de
 *     dataInici). Els altres 3 modes de Quan? (permanent/setmanal/mensual)
 *     encara no filtren res: estan pensats per a la disponibilitat recurrent
 *     d'un lloc, no per a la data fixa d'un esdeveniment — decidir-ho és
 *     feina pendent, no cosa d'aquest endpoint.
 *   - subtemes: catàleg Què? de l'Agenda. Omès o buit ⇒ sense filtre de
 *     categoria (a diferència de Llocs, aquí és opcional: vegeu memòria
 *     agenda-cultural-concepte, "Què? buit = tot"). Cada codi pot ser un
 *     subtema concret o el codi d'un TEMA sencer (convenció a
 *     frontend/src/data/categories.ts, per a esdeveniments que no encaixen en
 *     cap subtema però sí en tot el tema).
 *
 * Els esdeveniments passats NO s'esborren mai (vegeu la migració): aquesta
 * consulta és qui els filtra de la vista (data_fi >= avui, sempre,
 * independentment del Quan? triat). Els de negocis privats tampoc no surten.
 */
router.post('/cerca', async (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>

  let municipis: string[] | null = null
  if (body.municipis !== undefined && body.municipis !== null) {
    municipis = arrayDeCodis(body.municipis, MAX_MUNICIPIS)
    if (!municipis) {
      res.status(400).json({ error: 'La llista de municipis no és vàlida.' })
      return
    }
    if (municipis.length === 0) municipis = null
  }

  let subtemes: string[] | null = null
  if (body.subtemes !== undefined && body.subtemes !== null) {
    subtemes = arrayDeCodis(body.subtemes, MAX_SUBTEMES)
    if (!subtemes) {
      res.status(400).json({ error: 'La llista de subtemes no és vàlida.' })
      return
    }
    if (subtemes.length === 0) subtemes = null
  }

  const dataInici = dataIsoOCap(body.dataInici)
  const dataFi = dataIsoOCap(body.dataFi)
  if (dataInici === undefined || dataFi === undefined) {
    res.status(400).json({ error: 'El rang de dates no és vàlid.' })
    return
  }

  try {
    const { rows } = await pool.query(
      `SELECT e.id, e.titol, e.data_inici, e.data_fi,
              to_char(e.hora_inici, 'HH24:MI') AS hora_inici,
              to_char(e.hora_fi, 'HH24:MI') AS hora_fi, e.lloc_nom,
              e.municipi_codi, m.nom AS municipi_nom, m.comarca_codi, p.nom AS provincia_nom,
              e.font_nom, e.font_url,
              COALESCE(
                (SELECT array_agg(es2.subtema_codi ORDER BY es2.subtema_codi)
                 FROM esdeveniments_subtemes es2 WHERE es2.esdeveniment_id = e.id),
                '{}'
              ) AS subtemes
       FROM esdeveniments e
       LEFT JOIN municipis m ON m.codi = e.municipi_codi
       LEFT JOIN provincies p ON p.codi = m.provincia_codi
       WHERE e.data_fi >= CURRENT_DATE
         AND NOT ${ES_PRIVAT}
         AND ($1::char(6)[] IS NULL OR e.municipi_codi = ANY($1::char(6)[]))
         AND ($2::date IS NULL OR e.data_fi >= $2::date)
         AND ($3::date IS NULL OR e.data_inici <= $3::date)
         AND (
           $4::text[] IS NULL
           OR EXISTS (
             SELECT 1 FROM esdeveniments_subtemes es
             WHERE es.esdeveniment_id = e.id AND es.subtema_codi = ANY($4::text[])
           )
         )
       ORDER BY e.data_inici, m.nom NULLS LAST, e.hora_inici NULLS LAST, e.titol`,
      [municipis, dataInici, dataFi, subtemes]
    )

    const esdeveniments = rows.map((r) => ({
      id: r.id as number,
      titol: r.titol as string,
      dataInici: r.data_inici as string,
      dataFi: r.data_fi as string,
      horaInici: r.hora_inici as string | null,
      horaFi: r.hora_fi as string | null,
      llocNom: r.lloc_nom as string | null,
      municipiCodi: (r.municipi_codi as string | null)?.trim() ?? null,
      municipiNom: r.municipi_nom as string | null,
      comarcaCodi: (r.comarca_codi as string | null)?.trim() ?? null,
      provinciaNom: r.provincia_nom as string | null,
      fontNom: r.font_nom as string | null,
      fontUrl: r.font_url as string | null,
      subtemes: r.subtemes as string[],
    }))

    res.json({ total: esdeveniments.length, esdeveniments })
  } catch (err) {
    next(err)
  }
})

export default router
