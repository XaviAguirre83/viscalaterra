// Tasques programades (imports periòdics). Cada tasca corre com a procés fill
// independent (execFile), amb el MATEIX binari de node amb què corre el
// servidor i el fitxer compilat del script manual corresponent — així el cron
// no comparteix pool de BD ni estat amb l'Express del servidor, i la tasca
// és exactament la mateixa que es pot llançar a mà amb
// `node dist/scripts/<fitxer>.js` (vegeu reference_staging_comandes).
//
// En arrencar el servidor, a més, s'importen les comarques que encara no tenen cap
// acte i els programes transcrits a cartells.ts: així una comarca o un cartell nous
// surten sols en desplegar-los, sense esperar dilluns.
//
// Només s'arrenca en producció (vegeu index.ts): en dev no hi ha `dist/` fiable
// i no interessa trucar llocs externs cada cop que es reinicia `tsx watch`.

import { execFile } from 'node:child_process'
import path from 'node:path'
import cron from 'node-cron'
import { pool } from '../db'
import { COMARQUES_AMB_CARTELLS } from './cartells'

interface TascaProgramada {
  nom: string // també és el començament de `esdeveniments.font` dels seus actes
  horari: string // expressió cron (hora del sistema; en producció, UTC)
  fitxer: string // relatiu a aquest directori, ja compilat (.js)
}

const TASQUES: TascaProgramada[] = [
  {
    nom: 'agenda-vall-aran',
    // Cada dilluns a les 06:00: la pàgina sembla renovar el PDF/calendari
    // setmanal durant el cap de setmana o la matinada de dilluns.
    horari: '0 6 * * 1',
    fitxer: 'importa-agenda-vall-aran.js',
  },
  {
    nom: 'agenda-alta-ribagorca',
    // Cada dilluns a les 06:10 (desplaçat 10 min respecte l'anterior perquè
    // no coincideixin): sense indici de quan es publiquen esdeveniments nous,
    // setmanal és un cicle raonable per començar.
    horari: '10 6 * * 1',
    fitxer: 'importa-agenda-alta-ribagorca.js',
  },
  {
    nom: 'agenda-pallars-sobira',
    // Cada dilluns a les 06:20 (desplaçat 10 min més): mateix raonament.
    horari: '20 6 * * 1',
    fitxer: 'importa-agenda-pallars-sobira.js',
  },
  {
    nom: 'agenda-pallars-jussa',
    horari: '30 6 * * 1',
    fitxer: 'importa-agenda-pallars-jussa.js',
  },
  {
    nom: 'agenda-alt-urgell',
    horari: '40 6 * * 1',
    fitxer: 'importa-agenda-alt-urgell.js',
  },
  {
    nom: 'agenda-baix-camp',
    horari: '50 6 * * 1',
    fitxer: 'importa-agenda-baix-camp.js',
  },
  {
    nom: 'agenda-cerdanya',
    horari: '0 7 * * 1',
    fitxer: 'importa-agenda-cerdanya.js',
  },
  {
    nom: 'agenda-ripolles',
    horari: '10 7 * * 1',
    fitxer: 'importa-agenda-ripolles.js',
  },
  {
    nom: 'agenda-maresme',
    horari: '20 7 * * 1',
    fitxer: 'importa-agenda-maresme.js',
  },
]

// Marge perquè el servidor acabi d'arrencar.
const ESPERA_ARRENCADA_MS = 60_000

const enMarxa = new Set<string>()

// Sense `fonts`, totes les de la comarca.
function executa(t: TascaProgramada, ...fonts: string[]): Promise<void> {
  if (enMarxa.has(t.nom)) return Promise.resolve()
  enMarxa.add(t.nom)
  console.log(`[programats] executant ${[t.nom, ...fonts].join(' ')}…`)
  const script = path.join(__dirname, t.fitxer)
  return new Promise((resol) => {
    execFile(process.execPath, [script, ...fonts], (err, stdout, stderr) => {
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

// No s'han de baixar d'enlloc: desar-los és qüestió de segons, i els que ja hi són no canvien.
async function importaCartells(): Promise<void> {
  for (const t of TASQUES) {
    if (COMARQUES_AMB_CARTELLS.some((comarca) => t.nom === `agenda-${comarca}`))
      await executa(t, 'cartells')
  }
}

export function iniciaTasquesProgramades(): void {
  for (const t of TASQUES) {
    cron.schedule(t.horari, () => void executa(t))
    console.log(`[programats] ${t.nom} programada (${t.horari})`)
  }
  setTimeout(() => {
    importaComarquesBuides()
      .then(importaCartells)
      .catch((err: unknown) => {
        console.error('[programats] no s’han pogut fer les importacions de l’arrencada:', err)
      })
  }, ESPERA_ARRENCADA_MS)
}
