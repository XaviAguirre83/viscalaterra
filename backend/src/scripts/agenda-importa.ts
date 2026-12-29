// El que fan igual els importadors d'agenda amb moltes fonts: baixar-les totes,
// netejar els actes, aparellar-los, desar-los i avisar dels que no s'han pogut
// classificar. El fan servir el Baix Camp, la Cerdanya i el
// Ripollès.

import type { PoolClient } from 'pg'
import { aparellador, type Acte, type CriterisAparellament } from './agenda-aparella'
import { decodeEntitats, esActe, fontsDemanades, intenta, normalitza } from './agenda-comu'
import { endema } from './dates-catala'
import { avisaPendents, type PendentClassificar } from './notifica-telegram'
import { pool } from '../db'

// Dates publicades malament, comprovades a la web de l'acte, per font_id. Sense
// dies, no s'agafa.
export type Correccions = Record<string, { dies: string[]; horaInici?: string; horaFi?: string }>

export interface Importacio {
  // De la comarca, per als missatges («Baix Camp»).
  nom: string
  avui: string
  // Les fonts amb una fila per data van davant de les que les resumeixen en rangs.
  fonts: [nom: string, baixa: () => Promise<Acte[]>][]
  criteris: CriterisAparellament
  correccions?: Correccions
  // Actes que no són per a l'Agenda (p. ex. els d'un negoci).
  descarta?: (a: Acte) => boolean
}

function corregeix(a: Acte, correccions: Correccions): Acte[] {
  const c = correccions[a.fontId]
  if (!c) return [a]
  return c.dies.map((dia) => ({
    ...a,
    dataInici: dia,
    dataFi: dia,
    horaInici: c.horaInici ?? null,
    horaFi: c.horaFi ?? null,
    fontId: `${a.fontId}-${dia}`,
    fontUrl: `${a.fontUrl}#${dia}`,
  }))
}

// «Revetlla de Cap d'Any, 31 de desembre a les 00.30 h» ja és del dia 1.
function capDany(a: Acte): Acte {
  const matinada =
    a.dataInici.endsWith('-12-31') &&
    a.dataFi === a.dataInici &&
    !!a.horaInici &&
    a.horaInici < '06:00' &&
    /\bcap d['’]any\b/i.test(a.titol)
  return matinada ? { ...a, dataInici: endema(a.dataInici), dataFi: endema(a.dataFi) } : a
}

// Si el programa ha canviat, o ara es llegeix millor, es treuen els actes que ja no diu. El que
// també anuncia una altra font es queda.
async function treuAntics(client: PoolClient, actes: Acte[], avui: string): Promise<void> {
  const ids = actes.map((a) => a.fontId)
  for (const programa of new Set(actes.map((a) => a.programa))) {
    if (!programa) continue
    const { rows } = await client.query<{ titol: string; data: string }>(
      `DELETE FROM esdeveniments e
       WHERE starts_with(e.font_id, $1) AND e.data_fi >= $2 AND NOT e.font_id = ANY($3)
         AND NOT EXISTS (SELECT 1 FROM esdeveniments_fonts WHERE esdeveniment_id = e.id)
       RETURNING e.titol, to_char(e.data_inici, 'YYYY-MM-DD') AS data`,
      [programa, avui, ids]
    )
    for (const { titol, data } of rows) console.log(`  − ja no hi és: «${titol}» (${data})`)
  }
}

export async function importaAgenda(o: Importacio): Promise<void> {
  // Les descàrregues van fora de la transacció: triguen uns quants minuts.
  const lots: [string, Acte[]][] = []
  for (const [nom, baixa] of fontsDemanades(o.fonts)) {
    const rebuts = await intenta(nom, baixa)
    if (!rebuts) continue
    const vistos = new Set<string>()
    const nets = rebuts
      .flatMap((a) => corregeix(a, o.correccions ?? {}))
      .map((a) => capDany({ ...a, lloc: a.lloc ? decodeEntitats(a.lloc) : null }))
      .filter((a) => a.dataFi >= o.avui && esActe(a) && !o.descarta?.(a))
      // Una mateixa font de vegades anuncia dues vegades el mateix acte.
      .filter((a) => {
        const clau = [normalitza(a.titol), a.municipiCodi, a.dataInici, a.horaInici].join('|')
        if (vistos.has(clau)) return false
        vistos.add(clau)
        return true
      })
    console.log(`  · ${nom}: ${nets.length} actes vigents de ${rebuts.length}`)
    lots.push([nom, nets])
  }

  const { desa } = aparellador(o.criteris)
  const pendents: PendentClassificar[] = []
  const { rows } = await pool.query<{ titol: string }>(
    'SELECT DISTINCT titol FROM esdeveniments WHERE font = ANY($1)',
    [o.criteris.fonts]
  )
  const coneguts = new Set(rows.map((r) => r.titol))

  for (const [nom, actes] of lots) {
    if (!actes.length) continue
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      let repetits = 0
      for (const a of actes) {
        if ((await desa(client, a, pendents)) === 'repetit') repetits++
      }
      await treuAntics(client, actes, o.avui)
      await client.query('COMMIT')
      const sense = actes.filter((a) => !a.municipiCodi).length
      console.log(
        `  ✓ ${nom}: ${actes.length} actes (${repetits} repetits, ${sense} sense municipi)`
      )
    } catch (err) {
      await client.query('ROLLBACK')
      console.error(`  ✗ ${nom}: ${(err as Error).message}`)
      process.exitCode = 1
    } finally {
      client.release()
    }
  }

  // La fila pot haver passat a una font més completa: l'avís porta el que hi ha
  // ara. D'un títol que ja hi era no es torna a avisar.
  const { rows: finals } = await pool.query<PendentClassificar>(
    `SELECT id, titol, font_url AS url FROM esdeveniments e WHERE id = ANY($1)
     AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes WHERE esdeveniment_id = e.id)
     ORDER BY data_inici, id`,
    [pendents.map((p) => p.id)]
  )
  await avisaPendents(
    `Agenda ${o.nom}`,
    finals.filter((p) => !coneguts.has(p.titol))
  )
}
