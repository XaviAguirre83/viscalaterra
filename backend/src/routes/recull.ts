import { execFile } from 'node:child_process'
import { createHash, timingSafeEqual } from 'node:crypto'
import path from 'node:path'
import { json, Router } from 'express'

// Porta per fer la recollida de l'Agenda des de fora del servidor (scripts/recull-agenda.ts). La fa
// servir Claude, des de l'ordinador de l'usuari o des del núvol, que només pot sortir per HTTPS.
//
//   POST /api/recull/:comarca/:ordre   (estat, recull, resol, publica o pregunta)
//
// Respon el que escriu l'ordre quan acaba: `recull` triga prop d'un minut. A `resol`, el cos és el
// JSON de les decisions; a `recull` pot portar les fonts que bloquegen el servidor, ja baixades. Qui
// té la clau no pot fer res més al servidor.

const router = Router()

// Sense clau, o amb una de curta, la porta no existeix.
const CLAU = process.env.AGENDA_CLAU ?? ''
const CLAU_MINIMA = 32

const ORDRES = new Set(['estat', 'recull', 'resol', 'publica', 'pregunta'])
// El mateix programa que es llança a mà: compilat al servidor, amb tsx en local.
const PROGRAMA = path.join(__dirname, `../scripts/recull-agenda${path.extname(__filename)}`)
const TEMPS_MAXIM_MS = 10 * 60_000

const empremta = (text: string) => createHash('sha256').update(text).digest()

// La clau no va a Authorization perquè, amb staging tancat, és la capçalera de la seva porta.
router.use((req, res, next) => {
  if (CLAU.length < CLAU_MINIMA) return next('router')
  if (timingSafeEqual(empremta(req.get('x-agenda-clau') ?? ''), empremta(CLAU))) return next()
  res.status(401).type('text').send('La clau no és bona.\n')
})

// Les fonts que ha baixat el portàtil passen dels 100 kB de la resta de l'API.
router.use(json({ limit: '2mb', inflate: false }))

let enMarxa = false

router.post('/:comarca/:ordre', (req, res, next) => {
  const { comarca, ordre } = req.params
  if (!ORDRES.has(ordre)) return next()
  if (enMarxa) {
    res.status(409).type('text').send('Ja hi ha una ordre en marxa.\n')
    return
  }
  const amb = JSON.stringify(req.body ?? {})
  const opcions = ordre !== 'recull' ? [`--${ordre}`] : amb === '{}' ? [] : ['--aporta']
  enMarxa = true
  console.log(`[recull] ${comarca}: ${ordre}`)
  const proces = execFile(
    process.execPath,
    [...process.execArgv, PROGRAMA, comarca, ...opcions],
    { timeout: TEMPS_MAXIM_MS },
    (err, stdout, stderr) => {
      enMarxa = false
      const aturada = err?.killed ? '  ✗ aturada: durava massa\n' : ''
      res
        .status(err ? 500 : 200)
        .type('text')
        .send(aturada + stderr + stdout)
    }
  )
  // Si el programa acaba sense llegir-ho, no és cap error del servidor.
  proces.stdin?.on('error', () => {})
  proces.stdin?.end(
    ordre === 'resol' || opcions[0] === '--aporta' ? JSON.stringify(req.body) : undefined
  )
})

export default router
