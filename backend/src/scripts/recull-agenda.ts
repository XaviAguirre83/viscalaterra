// L'agenda d'una comarca, pas a pas, amb la taula intermèdia (vegeu agenda-recull.ts):
//
//   npm run recull-agenda -- vall-aran                    recull totes les fonts
//   npm run recull-agenda -- vall-aran activitats bausen  només aquestes
//   npm run recull-agenda -- cerdanya --baixa turisme     escriu els actes d'unes fonts, en JSON
//   npm run recull-agenda -- cerdanya --aporta < f.json   recull, i aquelles fonts les treu del fitxer
//   npm run recull-agenda -- vall-aran --resol < f.json   desa els cartells llegits i les decisions
//   npm run recull-agenda -- vall-aran --publica          passa a l'Agenda el que ja està net
//   npm run recull-agenda -- vall-aran --pregunta         envia els dubtes nous per Telegram
//   npm run recull-agenda -- vall-aran --estat            com està la taula, sense tocar res
//
// Des de fora del servidor, el mateix es fa amb routes/recull.ts.

import { pool } from '../db'
import type { Acte } from './acte'
import { pregunta } from './agenda-dubtes'
import { publicaComarca } from './agenda-publica'
import { baixaFonts, recull, resol, resum, type Resolucio } from './agenda-recull'
import { ALT_URGELL } from './recull-alt-urgell'
import { ALTA_RIBAGORCA } from './recull-alta-ribagorca'
import { BAGES } from './recull-bages'
import { BAIX_CAMP } from './recull-baix-camp'
import { BERGUEDA } from './recull-bergueda'
import { CERDANYA } from './recull-cerdanya'
import { GARROTXA } from './recull-garrotxa'
import { LLUCANES } from './recull-llucanes'
import { MARESME } from './recull-maresme'
import { MOIANES } from './recull-moianes'
import { OSONA } from './recull-osona'
import { PALLARS_JUSSA } from './recull-pallars-jussa'
import { PALLARS_SOBIRA } from './recull-pallars-sobira'
import { PLA_ESTANY } from './recull-pla-estany'
import { RIPOLLES } from './recull-ripolles'
import { SOLSONES } from './recull-solsones'
import { VALL_ARAN } from './recull-vall-aran'
import { VALLES_OCCIDENTAL } from './recull-valles-occidental'
import { VALLES_ORIENTAL } from './recull-valles-oriental'

const COMARQUES = [
  VALL_ARAN,
  PALLARS_JUSSA,
  ALTA_RIBAGORCA,
  PALLARS_SOBIRA,
  ALT_URGELL,
  CERDANYA,
  RIPOLLES,
  BAIX_CAMP,
  MARESME,
  BERGUEDA,
  SOLSONES,
  GARROTXA,
  MOIANES,
  LLUCANES,
  VALLES_ORIENTAL,
  OSONA,
  BAGES,
  VALLES_OCCIDENTAL,
  PLA_ESTANY,
]

async function textDeLEntrada(): Promise<string> {
  let text = ''
  for await (const tros of process.stdin.setEncoding('utf8')) text += tros
  return text
}

async function main() {
  const [codi, ...resta] = process.argv.slice(2)
  const comarca = COMARQUES.find((c) => c.codi === codi)
  if (!comarca) throw new Error(`cal dir una comarca: ${COMARQUES.map((c) => c.codi).join(', ')}`)
  if (resta[0] === '--resol') await resol(comarca, JSON.parse(await textDeLEntrada()) as Resolucio)
  else if (resta[0] === '--aporta')
    await recull(comarca, [], JSON.parse(await textDeLEntrada()) as Record<string, Acte[]>)
  else if (resta[0] === '--baixa') {
    console.log = console.error // a la sortida, només el JSON
    process.stdout.write(JSON.stringify(await baixaFonts(comarca, resta.slice(1))))
  } else if (resta[0] === '--publica') await publicaComarca(comarca.codi)
  else if (resta[0] === '--pregunta') await pregunta(comarca.codi)
  else if (resta[0] === '--estat') await resum(comarca.codi)
  else await recull(comarca, resta)
}

main()
  .catch((err: Error) => {
    console.error(`  ✗ ${err.message}`)
    process.exitCode = 1
  })
  .finally(() => pool.end())
