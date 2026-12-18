import { Router } from 'express'
import { pool } from '../db'

const router = Router()

// Mateix límit defensiu que `llocs` (947 municipis a tot Catalunya).
const MAX_MUNICIPIS = 1000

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

/**
 * POST /api/esdeveniments/cerca
 *
 * Cos: { municipis?: string[] }
 *   - municipis: codis de municipi que delimiten el On?. Omès o buit ⇒ tot
 *     l'àmbit on hi ha dades (de moment, només la Val d'Aran).
 *
 * Encara NOMÉS filtra per On? i per vigència (data_fi >= avui): el Què? no té
 * columna de categoria a `esdeveniments` (la taxonomia de la Agenda segueix en
 * discussió) i el Quan? de 4 modes és per a disponibilitat recurrent d'un
 * lloc, no per a la data fixa d'un esdeveniment — aplicar-lo de debò és una
 * decisió de disseny pendent. Els esdeveniments passats NO s'esborren mai
 * (vegeu la migració): aquesta consulta és qui els filtra de la vista.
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

  try {
    const { rows } = await pool.query(
      `SELECT e.id, e.titol, e.data_inici, e.data_fi,
              e.municipi_codi, m.nom AS municipi_nom, m.comarca_codi, p.nom AS provincia_nom,
              e.font_nom, e.font_url
       FROM esdeveniments e
       LEFT JOIN municipis m ON m.codi = e.municipi_codi
       LEFT JOIN provincies p ON p.codi = m.provincia_codi
       WHERE e.data_fi >= CURRENT_DATE
         AND ($1::char(6)[] IS NULL OR e.municipi_codi = ANY($1::char(6)[]))
       ORDER BY e.data_inici, m.nom NULLS LAST, e.titol`,
      [municipis]
    )

    const esdeveniments = rows.map((r) => ({
      id: r.id as number,
      titol: r.titol as string,
      dataInici: r.data_inici as string,
      dataFi: r.data_fi as string,
      municipiCodi: (r.municipi_codi as string | null)?.trim() ?? null,
      municipiNom: r.municipi_nom as string | null,
      comarcaCodi: (r.comarca_codi as string | null)?.trim() ?? null,
      provinciaNom: r.provincia_nom as string | null,
      fontNom: r.font_nom as string | null,
      fontUrl: r.font_url as string | null,
    }))

    res.json({ total: esdeveniments.length, esdeveniments })
  } catch (err) {
    next(err)
  }
})

export default router
