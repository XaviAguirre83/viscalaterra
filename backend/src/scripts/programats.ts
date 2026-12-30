// Tasques programades (imports periòdics). Cada tasca corre com a procés fill
// independent (execFile), amb el MATEIX binari de node amb què corre el
// servidor i el fitxer compilat del script manual corresponent — així el cron
// no comparteix pool de BD ni estat amb l'Express del servidor, i la tasca
// és exactament la mateixa que es pot llançar a mà amb
// `node dist/scripts/<fitxer>.js` (vegeu reference_staging_comandes).
//
// En arrencar el servidor, a més, s'importen les comarques que encara no tenen cap
// acte: així una comarca nova surt sola en desplegar-la, sense esperar dilluns.
//
// Només s'arrenca en producció (vegeu index.ts): en dev no hi ha `dist/` fiable
// i no interessa trucar llocs externs cada cop que es reinicia `tsx watch`.

import { execFile } from 'node:child_process'
import path from 'node:path'
import cron from 'node-cron'
import { pool } from '../db'

interface TascaProgramada {
  nom: string // també és el començament de `esdeveniments.font` dels seus actes
  horari: string // expressió cron (hora del sistema; en producció, UTC)
  fitxer: string // relatiu a aquest directori, ja compilat (.js)
}

// Els dilluns; si n'hi ha més d'una, separades 10 minuts perquè no coincideixin.
//
// La Val d'Aran, els dos Pallars, l'Alta Ribagorça, l'Alt Urgell, la Cerdanya, el Ripollès i el
// Baix Camp no hi són: es recullen amb recull-agenda.ts, que no es pot programar aquí perquè els
// cartells els ha de llegir Claude.
const TASQUES: TascaProgramada[] = [
  {
    nom: 'agenda-maresme',
    horari: '20 7 * * 1',
    fitxer: 'importa-agenda-maresme.js',
  },
]

// Marge perquè el servidor acabi d'arrencar.
const ESPERA_ARRENCADA_MS = 60_000

const enMarxa = new Set<string>()

function executa(t: TascaProgramada): Promise<void> {
  if (enMarxa.has(t.nom)) return Promise.resolve()
  enMarxa.add(t.nom)
  console.log(`[programats] executant ${t.nom}…`)
  const script = path.join(__dirname, t.fitxer)
  return new Promise((resol) => {
    execFile(process.execPath, [script], (err, stdout, stderr) => {
      enMarxa.delete(t.nom)
      if (stdout.trim()) console.log(`[programats:${t.nom}] ${stdout.trim()}`)
      if (stderr.trim()) console.error(`[programats:${t.nom}] ${stderr.trim()}`)
      if (err) console.error(`[programats] ${t.nom} ha fallat:`, err.message)
      resol()
    })
  })
}

// D'una en una. Si una falla i no desa res, es torna a provar a la propera arrencada.
async function importaComarquesBuides(): Promise<void> {
  for (const t of TASQUES) {
    const { rowCount } = await pool.query(
      "SELECT 1 FROM esdeveniments WHERE font = $1 OR font LIKE $1 || '-%' LIMIT 1",
      [t.nom]
    )
    if (rowCount) continue
    console.log(`[programats] ${t.nom} encara no té cap acte`)
    await executa(t)
  }
}

export function iniciaTasquesProgramades(): void {
  for (const t of TASQUES) {
    cron.schedule(t.horari, () => void executa(t))
    console.log(`[programats] ${t.nom} programada (${t.horari})`)
  }
  setTimeout(() => {
    importaComarquesBuides().catch((err: unknown) => {
      console.error('[programats] no s’han pogut fer les importacions de l’arrencada:', err)
    })
  }, ESPERA_ARRENCADA_MS)
}
