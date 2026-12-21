// Classifica retroactivament per Què? els esdeveniments que encara no tenen
// cap subtema (norma 22-dic-2026 — vegeu classifica-agenda.ts). Fa falta
// perquè els importadors nous ja classifiquen en desar, però no toquen els
// esdeveniments que ja hi eren (ni els del mecanisme comarcal del Pallars
// Sobirà, que no torna a mirar els que ja coneix). També útil per rellançar
// a mà quan s'amplien les paraules clau del classificador.
//
// Ús: npm run classifica-esdeveniments-existents

import { pool } from '../db'
import { classificaAgenda, desaSubtemes } from './classifica-agenda'

async function main() {
  const client = await pool.connect()
  try {
    const { rows } = await client.query<{ id: number; titol: string }>(
      `SELECT e.id, e.titol FROM esdeveniments e
       WHERE NOT EXISTS (
         SELECT 1 FROM esdeveniments_subtemes es WHERE es.esdeveniment_id = e.id
       )`
    )
    console.log(`${rows.length} esdeveniments sense cap subtema`)

    let classificats = 0
    for (const ev of rows) {
      const codis = classificaAgenda(ev.titol)
      if (codis.length === 0) continue
      await desaSubtemes(client, ev.id, codis)
      classificats++
    }
    console.log(
      `✓ ${classificats} esdeveniments classificats (${rows.length - classificats} sense cap paraula clau coneguda)`
    )
  } finally {
    client.release()
  }
}

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err)
    void pool.end().finally(() => process.exit(1))
  })
