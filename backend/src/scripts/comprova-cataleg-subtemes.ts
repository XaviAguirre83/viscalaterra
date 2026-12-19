// Comprova que tots els `subtema_codi` que els importadors del backend poden
// escriure a `llocs`/`esdeveniments_subtemes` encara existeixen al catàleg
// Què? (frontend/src/data/categories.ts). Frontend i backend són paquets npm
// independents (el backend no pot importar TS del frontend), així que els
// codis hi viuen duplicats a mà — aquest script és la xarxa de seguretat
// contra un rename al catàleg que deixi òrfens codis ja escrits en algun
// importador (vegeu infra/db/README.md).
//
// No és un test de Vitest (el backend no en té cap): és un script, com la
// resta de `comprova-*`/`importa-*`, pensat per córrer a mà o des del CI.
//
// Ús: npm run comprova-cataleg-subtemes  (dins backend/)

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAPA } from './importa-equipaments'
import { SUBTEMES_ORGANS_JUDICIALS } from './organs-judicials'
import { SUBTEMES_POLICIA_BCN } from './importa-policia-bcn'
import { SUBTEMA as SUBTEMA_MOSSOS } from './importa-mossos'

const CATEGORIES_TS = join(__dirname, '../../../frontend/src/data/categories.ts')

function codisDelCataleg(): Set<string> {
  const text = readFileSync(CATEGORIES_TS, 'utf-8')
  const codis = new Set<string>()
  for (const blocSubtemes of text.matchAll(/subtemes:\s*\[([\s\S]*?)\n\s*\],/g)) {
    for (const m of blocSubtemes[1].matchAll(/codi:\s*'([^']+)'/g)) {
      codis.add(m[1])
    }
  }
  return codis
}

function codisDelBackend(): Map<string, string> {
  const origen = new Map<string, string>()
  for (const m of MAPA) {
    for (const codi of m.subtemesGenerats ?? [m.subtema]) {
      origen.set(codi, 'importa-equipaments.ts')
    }
  }
  for (const codi of SUBTEMES_ORGANS_JUDICIALS) origen.set(codi, 'organs-judicials.ts')
  for (const codi of SUBTEMES_POLICIA_BCN) origen.set(codi, 'importa-policia-bcn.ts')
  origen.set(SUBTEMA_MOSSOS, 'importa-mossos.ts')
  return origen
}

const cataleg = codisDelCataleg()
if (cataleg.size === 0) {
  throw new Error(
    `No s'ha trobat cap subtema a ${CATEGORIES_TS} — ha canviat el format del fitxer?`
  )
}

const orfens = [...codisDelBackend()].filter(([codi]) => !cataleg.has(codi))

if (orfens.length > 0) {
  console.error(
    'Codis de subtema que el backend pot escriure i que JA NO existeixen al catàleg Què?:\n'
  )
  for (const [codi, origen] of orfens) console.error(`  · '${codi}' (${origen})`)
  console.error('\nActualitza el fitxer indicat o torna a afegir el subtema a categories.ts.')
  process.exit(1)
}

console.log(
  `✓ Els ${codisDelBackend().size} subtemes que usa el backend existeixen al catàleg Què?.`
)
