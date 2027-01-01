// Recollida de l'Agenda en una taula intermèdia, `esdeveniments_recollits`. Hi entra tot el que
// porten les fonts d'una comarca, s'hi ajunten els actes repetits i es classifica el que les
// regles saben. La resta ho resol Claude (`resol`): llegeix els cartells i diu què és cada acte;
// el que tampoc no sap és el que es pregunta a l'usuari.
//
// No toca `esdeveniments`: publicar el que ja està net (agenda-publica.ts) i preguntar els dubtes
// (agenda-dubtes.ts) són passos a part.

import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
import { pool } from '../db'
import type { Acte } from './acte'
import { esActe, intenta, normalitza, slug } from './agenda-comu'
import { enTransaccio } from './agenda-publica'
import { posaTextos } from './agenda-textos'
import { CATALEG_AGENDA } from './cataleg-agenda'
import { classificaAgenda } from './classifica-agenda'
import { datesProperes, horariEnCatala } from './dates-catala'

export interface Comarca {
  codi: string
  fonts: [nom: string, baixa: (avui: string) => Promise<Acte[]>][]
  // Les que no tornen a portar tot el que ha de venir (el camp `font` dels seus actes): si un acte
  // hi falta, no vol dir que l'hagin tret.
  parcials: string[]
  // El poble que diu un text («Sala Polivalenta, Les») i el codi del seu municipi.
  pobleDe: (text: string) => string | null
  municipiDe: (poble: string) => string | null
  // Com s'escriu el lloc d'un acte, amb el poble quan cal.
  llocDe: (recinte: string | null, poble: string | null) => string | null
  // El títol en català i sense el poble, per a les regles i per comparar-lo.
  enCatala: (titol: string) => string
  // Mots que en aquesta comarca no distingeixen un acte d'un altre (sense accents ni plural).
  generics?: string[]
  // Les agendes amb una pàgina per acte: dues fitxes seves que no s'assemblen, o a hores diferents,
  // són dos actes.
  unActePerFitxa?: string[]
  // Negocis que les fonts anuncien com un acte més.
  privats: RegExp
}

type Decisor = 'regles' | 'agenda' | 'claude' | 'usuari'

interface Fila {
  id: number
  titol: string
  dataInici: string
  dataFi: string
  horaInici: string | null
  horaFi: string | null
  lloc: string | null
  municipi: string | null
  font: string
  fontId: string
  fontUrl: string | null
  cartell: string | null
  estat: 'nou' | 'per-llegir' | 'llegit' | 'descartat' | 'dubte' | 'classificat'
  motiu: string | null
  repetitDe: number | null
  retirat: boolean
  subtemes: string[]
  decidit: Decisor | null
  vist: string
}

const avuiISO = () => new Date().toISOString().slice(0, 10)

// --------------------------------------------------------------------------
// Recollir

// Baixa unes fonts i en torna els actes, per enviar-los a una altra màquina (`aportades`, a `recull`): hi
// ha webs que bloquegen el servidor. Del text de les fitxes només cal l'empremta.
// Si en falla una, les altres hi van igualment.
export async function baixaFonts(c: Comarca, noms: string[]): Promise<Record<string, Acte[]>> {
  const baixades: Record<string, Acte[]> = {}
  await Promise.all(
    noms.map(async (nom) => {
      const baixa = c.fonts.find(([n]) => n === nom)?.[1]
      if (!baixa) throw new Error(`cap font no es diu «${nom}»`)
      const actes = await intenta(nom, async () => posaTextos(await baixa(avuiISO())))
      if (actes?.length)
        baixades[nom] = actes.map((a) => ({ ...a, text: a.text ? empremta(a.text) : null }))
    })
  )
  if (!Object.keys(baixades).length) throw new Error('no s’ha pogut baixar cap acte')
  return baixades
}

export async function recull(
  c: Comarca,
  noms: string[],
  aportades: Record<string, Acte[]> = {}
): Promise<void> {
  for (const [nom, actes] of Object.entries(aportades)) {
    if (!c.fonts.some(([n]) => n === nom)) throw new Error(`cap font no es diu «${nom}»`)
    // Una llista buida faria sortir de l'Agenda tot el que ha portat la font.
    if (!Array.isArray(actes) || !actes.length) throw new Error(`«${nom}» no porta cap acte`)
    if (!actes.every((a) => a.font?.startsWith(`agenda-${c.codi}`)))
      throw new Error(`els actes de «${nom}» no són de la comarca`)
  }
  const avui = avuiISO()
  const fonts = c.fonts.filter(([nom]) => !noms.length || noms.includes(nom))
  if (!fonts.length)
    throw new Error(`cap font no es diu així; hi ha ${c.fonts.map(([nom]) => nom).join(', ')}`)
  const baixades = await Promise.all(
    fonts.map(async ([nom, baixa]) => ({
      nom,
      actes: Object.hasOwn(aportades, nom)
        ? aportades[nom]!
        : await intenta(nom, async () => posaTextos(await baixa(avui))),
    }))
  )
  await enTransaccio(async (client) => {
    const passats = await client.query(
      'DELETE FROM esdeveniments_recollits WHERE comarca = $1 AND data_fi < $2',
      [c.codi, avui]
    )
    console.log(`  − ${passats.rowCount} actes que ja han passat`)
    for (const { nom, actes } of baixades) {
      if (!actes) continue // l'error ja és al registre
      const vigents = actes.filter((a) => a.dataFi >= avui)
      let nous = 0
      for (const a of vigents) if (await desa(client, c.codi, a)) nous++
      console.log(`  ✓ ${nom}: ${vigents.length} (${nous} de nous)`)
    }
    // Els actes d'un cartell hi són mentre hi sigui la seva fitxa.
    await client.query(
      `UPDATE esdeveniments_recollits a SET vist_at = now()
       FROM esdeveniments_recollits f
       WHERE f.comarca = $1 AND f.cartell IS NOT NULL AND f.vist_at = now()
         AND a.font = f.font AND starts_with(a.font_id, f.font_id || '/')`,
      [c.codi]
    )
    await endreca(client, c)
  })
  await resum(c.codi)
}

// El que diu el text d'una fitxa, en una sola paraula. Les majúscules i els espais no compten.
const empremta = (text: string) => createHash('md5').update(normalitza(text)).digest('hex')

// Torna si l'acte és nou.
async function desa(client: PoolClient, comarca: string, a: Acte): Promise<boolean> {
  const { rows } = await client.query<{ nou: boolean }>(
    `INSERT INTO esdeveniments_recollits AS r
       (comarca, titol, data_inici, data_fi, hora_inici, hora_fi, lloc_nom, municipi_codi,
        font, font_id, font_nom, font_url, cartell, empremta)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $15)
     ON CONFLICT (font, font_id) DO UPDATE SET
       titol = EXCLUDED.titol, data_fi = EXCLUDED.data_fi,
       -- Sense inici a la font, es manté el de la primera vegada.
       data_inici = CASE WHEN $14 THEN LEAST(r.data_inici, EXCLUDED.data_fi)
                         ELSE EXCLUDED.data_inici END,
       -- La que ha dit l'usuari val mentre la font no en digui cap.
       hora_inici = CASE WHEN EXCLUDED.hora_inici IS NULL AND r.decidit_per = 'usuari'
                         THEN r.hora_inici ELSE EXCLUDED.hora_inici END,
       hora_fi = CASE WHEN EXCLUDED.hora_inici IS NULL AND r.decidit_per = 'usuari'
                      THEN r.hora_fi ELSE EXCLUDED.hora_fi END,
       lloc_nom = EXCLUDED.lloc_nom, municipi_codi = EXCLUDED.municipi_codi,
       font_nom = EXCLUDED.font_nom, font_url = EXCLUDED.font_url,
       cartell = EXCLUDED.cartell, vist_at = now(),
       -- Si avui no s'ha pogut llegir el text, val l'última empremta que se'n té.
       empremta = COALESCE(EXCLUDED.empremta, r.empremta),
       -- Una fitxa que ha canviat s'ha de tornar a llegir.
       estat = CASE WHEN r.estat = 'llegit' AND ((r.titol, r.data_fi, r.cartell)
                         IS DISTINCT FROM (EXCLUDED.titol, EXCLUDED.data_fi, EXCLUDED.cartell)
                         OR COALESCE(r.empremta <> EXCLUDED.empremta, false))
                    THEN 'per-llegir' ELSE r.estat END
     RETURNING (xmax = 0) AS nou`,
    [
      comarca,
      a.titol,
      a.dataInici,
      a.dataFi,
      a.horaInici,
      a.horaFi,
      a.lloc,
      a.municipiCodi,
      a.font,
      a.fontId,
      a.fontNom,
      a.fontUrl,
      a.cartell ?? null,
      a.iniciDesconegut ?? false,
      a.cartell && typeof a.text === 'string' ? empremta(a.text) : null,
    ]
  )
  return rows[0]?.nou ?? false
}

// --------------------------------------------------------------------------
// Endreçar: què és cada acte i quins són el mateix. Es pot repetir tantes vegades com calgui: el
// que surt de les regles es torna a calcular i el que han decidit Claude o l'usuari es queda.

// Paraules que no distingeixen un acte d'un altre del mateix poble i dia. D'exposicions n'hi pot
// haver més d'una alhora, i no solen dir l'hora.
const GENERIQUES = new Set(
  'activitat exposicio nadal infantil gratuit gratuita dels dies dera deth quinto quina quines aportacio voluntaria'.split(
    ' '
  )
)
const RECINTES_GENERICS = new Set(
  'sala placa esglesia palau palai centre social sociau polivalent polivalenta municipal'.split(' ')
)
const FORCA: Record<Decisor, number> = { regles: 1, agenda: 2, claude: 3, usuari: 4 }

const minuts = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))
// «80280/2026-12-30-corsa» → «80280».
const fitxaDe = (f: Fila) => (f.fontId.includes('/') ? f.fontId.split('/')[0] : null)

const CAMPS = `id, titol, to_char(data_inici, 'YYYY-MM-DD') AS "dataInici",
  to_char(data_fi, 'YYYY-MM-DD') AS "dataFi", to_char(hora_inici, 'HH24:MI') AS "horaInici",
  to_char(hora_fi, 'HH24:MI') AS "horaFi", lloc_nom AS lloc, municipi_codi AS municipi, font,
  font_id AS "fontId", font_url AS "fontUrl", cartell, estat, motiu, repetit_de AS "repetitDe",
  retirat, subtemes, decidit_per AS decidit, vist_at::text AS vist`

async function endreca(client: PoolClient, c: Comarca): Promise<void> {
  const { rows: files } = await client.query<Fila>(
    `SELECT ${CAMPS} FROM esdeveniments_recollits WHERE comarca = $1 ORDER BY id`,
    [c.codi]
  )
  const abans = new Map(files.map((f) => [f.id, JSON.stringify(f)]))
  const jaSabut = await decisionsDeLAgenda(client, c, files)
  for (const f of files) decideix(f, c, jaSabut(f))
  const antics = marcaRetirats(files, c)
  ajuntaRepetits(files, c, antics)
  apartaImprecisos(files)
  for (const f of files) {
    if (JSON.stringify(f) === abans.get(f.id)) continue
    await client.query(
      `UPDATE esdeveniments_recollits
       SET estat = $2, motiu = $3, repetit_de = $4, retirat = $5, subtemes = $6, decidit_per = $7
       WHERE id = $1`,
      [f.id, f.estat, f.motiu, f.repetitDe, f.retirat, f.subtemes, f.decidit]
    )
  }
}

interface Decisio {
  privat: boolean
  subtemes: string[]
}

// El que ja s'ha decidit a l'Agenda d'aquest mateix acte o, si no hi és, d'un altre amb el mateix
// títol («Te condi un conde» surt cada setmana). Per ser un negoci privat també ha de ser al mateix
// lloc: «Festa de Cap d'Any» n'hi ha a molts pobles.
//
// El que hi han posat les regles des d'aquesta mateixa taula no és cap decisió: si es corregeixen,
// l'etiqueta ha de canviar.
async function decisionsDeLAgenda(
  client: PoolClient,
  c: Comarca,
  files: Fila[]
): Promise<(f: Fila) => Decisio | undefined> {
  type Decidit = Decisio & Pick<Fila, 'font' | 'fontId' | 'titol' | 'municipi' | 'lloc'>
  const { rows } = await client.query<Decidit>(
    `SELECT e.font, e.font_id AS "fontId", e.titol, e.municipi_codi AS municipi,
            e.lloc_nom AS lloc, e.negoci_privat AS privat,
            ARRAY(SELECT s.subtema_codi FROM esdeveniments_subtemes s
                  WHERE s.esdeveniment_id = e.id ORDER BY 1) AS subtemes
     FROM esdeveniments e LEFT JOIN esdeveniments_recollits r USING (font, font_id)
     WHERE starts_with(e.font, 'agenda-' || $1) AND r.decidit_per IS DISTINCT FROM 'regles'
     ORDER BY e.data_inici, e.id`,
    [c.codi]
  )
  const decidits = rows.filter((r) => r.privat || r.subtemes.length)
  const perId = new Map(decidits.map((r) => [`${r.font} ${r.fontId}`, r]))
  const lloc = (x: Pick<Fila, 'titol' | 'municipi' | 'lloc'>) =>
    [c.enCatala(x.titol), x.municipi, x.lloc].join(' | ')
  const privats = new Map(decidits.filter((r) => r.privat).map((r) => [lloc(r), r]))
  const perTitol = new Map(decidits.filter((r) => !r.privat).map((r) => [c.enCatala(r.titol), r]))
  // El que diu l'Agenda d'una fitxa només val per al seu acte si no en té cap altre.
  const titols = new Map<string, Set<string>>()
  for (const f of files) {
    const fitxa = `${f.font} ${fitxaDe(f)}`
    titols.set(fitxa, (titols.get(fitxa) ?? new Set()).add(f.titol))
  }
  return (f) => {
    const fitxa = `${f.font} ${fitxaDe(f)}`
    return (
      perId.get(`${f.font} ${f.fontId}`) ??
      (titols.get(fitxa)?.size === 1 ? perId.get(fitxa) : undefined) ??
      privats.get(lloc(f)) ??
      perTitol.get(c.enCatala(f.titol))
    )
  }
}

// Un repetit posat a mà: les dades bones són les de l'altre, encara que aquest en digui tantes.
const repetitAMa = (f: Fila) => f.estat === 'descartat' && f.repetitDe !== null

function decideix(f: Fila, c: Comarca, jaSabut: Decisio | undefined): void {
  if (repetitAMa(f)) return
  f.repetitDe = null
  if (f.estat === 'llegit' || f.decidit === 'claude' || f.decidit === 'usuari') return
  f.motiu = null
  f.subtemes = []
  f.decidit = null
  if (jaSabut?.privat || c.privats.test(`${f.titol} ${f.lloc ?? ''}`)) {
    f.estat = 'descartat'
    f.motiu = 'Negoci privat'
    f.decidit = jaSabut?.privat ? 'agenda' : 'regles'
  } else if (f.cartell) {
    // També si el títol no és cap acte: «Agenda de gener» en porta uns quants a dins.
    f.estat = 'per-llegir'
  } else if (!esActe(f)) {
    f.estat = 'descartat'
    f.motiu = 'No és un acte'
    f.decidit = 'regles'
  } else {
    f.subtemes = jaSabut?.subtemes ?? classificaAgenda(c.enCatala(f.titol))
    f.estat = f.subtemes.length ? 'classificat' : 'nou'
    if (f.subtemes.length) f.decidit = jaSabut ? 'agenda' : 'regles'
  }
}

// La font mateixa diu que encara no ho sap: «Sala por confirmar».
const imprecis = (f: Fila) =>
  /\b(per|por|a) (confirmar|concretar|determinar|definir)\b/i.test(`${f.titol} ${f.lloc ?? ''}`)

// Criteri de l'usuari del 29-des-2026: un acte que encara no se sap on es fa no va a l'Agenda. Quan
// la font ho digui hi entrarà sol, perquè el que surt de les regles es torna a calcular.
function apartaImprecisos(files: Fila[]): void {
  for (const f of files) {
    if (f.repetitDe !== null || !['nou', 'classificat'].includes(f.estat) || !imprecis(f)) continue
    if (f.decidit === 'claude' || f.decidit === 'usuari') continue
    f.estat = 'descartat'
    f.motiu = 'Imprecís: la font té dades per confirmar'
    f.subtemes = []
    f.decidit = 'regles'
  }
}

const comencaExposicio = (f: Fila) => /^\W*exposici/i.test(f.titol)

// L'última lectura d'una font no el portava, i sí que en portava de més tard. El PDF d'activitats
// només diu les de la setmana: els de més endavant que ja hi van sortir continuen valent.
//
// Torna tots els que l'última lectura no portava, retirats o no.
function marcaRetirats(files: Fila[], c: Comarca): Set<Fila> {
  const lectures = new Map<string, { vist: string; fins: string }>()
  for (const f of files.filter((f) => !fitxaDe(f))) {
    const l = lectures.get(f.font)
    if (!l || f.vist > l.vist) lectures.set(f.font, { vist: f.vist, fins: f.dataInici })
    else if (f.vist === l.vist && f.dataInici > l.fins) l.fins = f.dataInici
  }
  const fitxes = new Map(files.filter((f) => f.cartell).map((f) => [`${f.font} ${f.fontId}`, f]))
  const antics = new Set<Fila>()
  for (const f of files) {
    // El d'un cartell va amb la seva fitxa, mentre hi sigui.
    const origen = fitxaDe(f) ? fitxes.get(`${f.font} ${fitxaDe(f)}`) : f
    const lectura = origen && lectures.get(origen.font)
    f.retirat = false
    if (!lectura || origen.vist === lectura.vist) continue
    antics.add(f)
    f.retirat = !c.parcials.includes(f.font) && origen.dataInici <= lectura.fins
  }
  return antics
}

function ajuntaRepetits(files: Fila[], c: Comarca, antics: Set<Fila>): void {
  const mots = (text: string) =>
    new Set(
      c
        .enCatala(text)
        .split(/[^a-z0-9]+/)
        // Els apòstrofs ja no hi són: «d'Aran» arriba com a «daran».
        .map((m) => m.replace(/^d(?=.{4})/, (d) => (c.codi.includes(m.slice(1)) ? '' : d)))
        .filter((m) => m.length >= 4 && !c.codi.includes(m) && !c.municipiDe(m))
        .filter((m) => !GENERIQUES.has(m))
        .map((m) => m.replace(/s$/, ''))
        .filter((m) => !GENERIQUES.has(m) && !c.generics?.includes(m))
    )
  const dades = new Map(
    files.map((f) => [
      f,
      {
        poble: (f.lloc && c.pobleDe(f.lloc)) ?? c.pobleDe(f.titol),
        titol: mots(f.titol),
        // Un lloc que només és el poble no diu on es fa.
        lloc: mots(f.lloc ?? ''),
      },
    ])
  )

  function mateixLloc(a: Set<string>, b: Set<string>): boolean {
    const [petit, gran] = a.size <= b.size ? [a, b] : [b, a]
    if (!petit.size || ![...petit].every((m) => gran.has(m))) return false
    // «Glèisa» i «Plaça dera Glèisa» no són el mateix lloc.
    return petit.size === gran.size || [...petit].some((m) => !RECINTES_GENERICS.has(m))
  }

  function esDUnaExposicio(expo: Fila, f: Fila): boolean {
    if (expo.dataFi === expo.dataInici || f.dataFi !== f.dataInici) return false
    return /inaugura/i.test(f.titol) || (comencaExposicio(expo) && !comencaExposicio(f))
  }

  function mateixActe(a: Fila, b: Fila): boolean {
    if (!a.municipi || a.municipi !== b.municipi) return false
    if (a.dataInici > b.dataFi || b.dataInici > a.dataFi) return false
    // El que es fa un sol dia mentre dura una exposició no és l'exposició, encara que en parli: la
    // inauguració i la visita guiada tenen el seu dia i la seva hora.
    if (esDUnaExposicio(a, b) || esDUnaExposicio(b, a)) return false
    // Els actes d'un mateix cartell són tots diferents.
    if (a.font === b.font && fitxaDe(a) && fitxaDe(a) === fitxaDe(b)) return false
    const [x, y] = [dades.get(a)!, dades.get(b)!]
    if (x.poble && y.poble && x.poble !== y.poble) return false
    const distancia =
      a.horaInici && b.horaInici ? Math.abs(minuts(a.horaInici) - minuts(b.horaInici)) : null
    if (distancia !== null && distancia > 90) return false
    // Tampoc dos actes que una mateixa agenda anuncia a hores diferents («Cavalcada de Reis» i «Quinto
    // de la Nit de Reis»).
    if (distancia && mateixaAgenda(a, b)) return false
    if (titolComu(a, b)) return true
    // Dos títols que no s'assemblen a la mateixa agenda són dos actes, encara que coincideixin.
    if (mateixaAgenda(a, b)) return false
    // Títols que no s'assemblen («Pellicula gratuïta», «Solo en casa»).
    return distancia !== null && distancia <= 30 && mateixLloc(x.lloc, y.lloc)
  }

  const mateixaAgenda = (a: Fila, b: Fila) =>
    a.font === b.font && ((!fitxaDe(a) && !fitxaDe(b)) || !!c.unActePerFitxa?.includes(a.font))

  const titolComu = (a: Fila, b: Fila) =>
    [...dades.get(a)!.titol].some((m) => dades.get(b)!.titol.has(m))

  const completesa = (f: Fila) =>
    [f.horaInici, f.horaFi, dades.get(f)!.lloc.size].filter(Boolean).length
  // Primer els descartats: el que s'hi assembla tampoc no es publica. Els imprecisos, al final: si
  // una altra font ho concreta, mana ella. Entre la resta, criteri del 24-des-2026: mana la font que
  // en diu més coses, sense barrejar els camps de l'una i l'altra. Si en diuen les mateixes, la que
  // encara el porta i, després, el títol més llarg. No pot dependre de quina s'ha llegit més tard:
  // una font que falla un dia faria canviar els actes que ja són a l'Agenda.
  const actes = files
    .filter((f) => !f.cartell && !f.retirat && !repetitAMa(f))
    .sort(
      (a, b) =>
        Number(b.estat === 'descartat') - Number(a.estat === 'descartat') ||
        Number(imprecis(a)) - Number(imprecis(b)) ||
        completesa(b) - completesa(a) ||
        Number(antics.has(a)) - Number(antics.has(b)) ||
        b.titol.length - a.titol.length ||
        a.id - b.id
    )
  const principals: Fila[] = []
  for (const f of actes) {
    const iguals = principals.filter((p) => mateixActe(p, f))
    // El que també s'hi assembla pel títol, abans que el que només coincideix d'hora i de lloc.
    const p = iguals.find((p) => titolComu(p, f)) ?? iguals[0]
    if (!p) {
      principals.push(f)
      continue
    }
    f.repetitDe = p.id
    // El que se sap d'un val per a l'altre.
    const forca = (x: Fila) => (x.decidit ? FORCA[x.decidit] : 0)
    if (p.estat !== 'descartat' && forca(f) > forca(p)) {
      const { estat, motiu, subtemes, decidit } = f
      Object.assign(p, { estat, motiu, subtemes, decidit })
    }
  }
}

// --------------------------------------------------------------------------
// Resoldre: els cartells que s'han llegit i el que s'ha decidit de cada acte.

export interface Resolucio {
  per?: 'claude' | 'usuari'
  lectures?: {
    fitxa: string
    // Una línia per acte: dia | hora | recinte, poble | títol | etiquetes (codis del Què?, si el
    // títol no diu què és). El recinte, tal com ho diu el cartell, també si és «per confirmar».
    // El que no és d'un sol poble hi porta «tota la comarca». Una fitxa sense cap acte vigent es
    // passa amb la llista buida.
    actes: string[]
  }[]
  // `acte` és el `font_id`, i porta una d'aquestes quatre coses.
  decisions?: {
    acte: string
    subtemes?: string[]
    // Amb `subtemes`: l'hora que ha dit l'usuari i la font no diu («de 18:00 a 20:00»).
    hora?: string
    // La pregunta per a l'usuari, amb tot el que li cal per contestar sense obrir res: qui
    // l'organitza (o que no ho diu), el preu i el que hi falta.
    dubte?: string
    // Per què no va a l'Agenda.
    descartat?: string
    // El `font_id` de l'acte que té les dades bones.
    repetitDe?: string
  }[]
}

const CODIS = new Set(CATALEG_AGENDA.flatMap((t) => [t.codi, ...t.subtemes.map((s) => s.codi)]))
function comprovaCodis(codis: string[]): string[] {
  const dolents = codis.filter((codi) => !CODIS.has(codi))
  if (dolents.length) throw new Error(`etiquetes que no són al catàleg: ${dolents.join(', ')}`)
  return codis
}

export async function resol(c: Comarca, r: Resolucio): Promise<void> {
  const per = r.per ?? 'claude'
  await enTransaccio(async (client) => {
    for (const { fitxa, actes } of r.lectures ?? []) await desaLectura(client, c, per, fitxa, actes)
    for (const d of r.decisions ?? []) {
      const estat = d.subtemes ? 'classificat' : d.dubte ? 'dubte' : 'descartat'
      const horari = d.hora ? horariEnCatala(`${d.hora} h`) : null
      if (d.hora && !(horari?.horaInici && d.subtemes && per === 'usuari'))
        throw new Error(`«${d.acte}»: l'hora «${d.hora}» no s'entén o no és de l'usuari`)
      const { rows } = await client.query<{ id: number }>(
        'SELECT id FROM esdeveniments_recollits WHERE comarca = $1 AND font_id = ANY($2)',
        [c.codi, [d.acte, d.repetitDe].filter(Boolean)]
      )
      if (rows.length !== (d.repetitDe ? 2 : 1))
        throw new Error(`«${d.acte}» no és cap acte de la taula, o n'és més d'un`)
      await client.query(
        `UPDATE esdeveniments_recollits
         SET estat = $3, motiu = $4, subtemes = $5, decidit_per = $6,
             hora_inici = CASE WHEN $8::time IS NULL THEN hora_inici ELSE $8 END,
             hora_fi = CASE WHEN $8::time IS NULL THEN hora_fi ELSE $9::time END,
             repetit_de = (SELECT id FROM esdeveniments_recollits WHERE comarca = $1 AND font_id = $7)
         WHERE comarca = $1 AND font_id = $2`,
        [
          c.codi,
          d.acte,
          estat,
          d.dubte ?? d.descartat ?? null,
          comprovaCodis(d.subtemes ?? []),
          per,
          d.repetitDe ?? null,
          horari?.horaInici ?? null,
          horari?.horaFi ?? null,
        ]
      )
    }
    await endreca(client, c)
  })
  await resum(c.codi)
}

async function desaLectura(
  client: PoolClient,
  c: Comarca,
  per: Decisor,
  fitxa: string,
  linies: string[]
): Promise<void> {
  const { rows } = await client.query<{ font: string; fontNom: string; fontUrl: string }>(
    `UPDATE esdeveniments_recollits SET estat = 'llegit', motiu = NULL, decidit_per = $3
     WHERE comarca = $1 AND font_id = $2 AND cartell IS NOT NULL
     RETURNING font, font_nom AS "fontNom", font_url AS "fontUrl"`,
    [c.codi, fitxa, per]
  )
  const [origen] = rows
  if (!origen) throw new Error(`«${fitxa}» no és cap fitxa amb cartell`)
  const avui = avuiISO()
  const ids: string[] = []
  for (const linia of linies) {
    const [dia = '', hora = '', on = '', titol = '', etiquetes = ''] = linia
      .split('|')
      .map((camp) => camp.trim())
    const dates = datesProperes(dia, avui)
    const horari = hora ? horariEnCatala(`${hora} h`) : null
    const [, recinte = null, darrer = on] = /^(.*), ([^,]+)$/.exec(on) ?? []
    const poble = c.municipiDe(darrer) ? darrer : c.pobleDe(on)
    const arreu = on === 'tota la comarca'
    if (!titol || !(poble || arreu) || !dates.length || (hora && !horari?.horaInici))
      throw new Error(`${fitxa}: no s'entén «${linia}»`)
    for (const { dataInici, dataFi } of dates) {
      if (dataFi < avui) continue
      const fontId = `${fitxa}/${slug([dataInici, titol, poble].join(' '))}`
      if (ids.includes(fontId)) throw new Error(`${fitxa}: «${linia}» hi és dues vegades`)
      ids.push(fontId)
      await desa(client, c.codi, {
        ...origen,
        titol,
        dataInici,
        dataFi,
        horaInici: horari?.horaInici ?? null,
        horaFi: horari?.horaFi ?? null,
        lloc: arreu ? null : c.llocDe(c.municipiDe(darrer) ? recinte : on, poble),
        municipiCodi: poble && c.municipiDe(poble),
        fontId,
      })
      const subtemes = etiquetes.split(',').flatMap((codi) => codi.trim() || [])
      if (subtemes.length)
        await client.query(
          `UPDATE esdeveniments_recollits
           SET subtemes = $3, estat = 'classificat', motiu = NULL, decidit_per = $4
           WHERE font = $1 AND font_id = $2 AND decidit_per IS DISTINCT FROM 'usuari'`,
          [origen.font, fontId, comprovaCodis(subtemes), per]
        )
    }
  }
  // Els que hi havia a la versió anterior del cartell i ara no hi són.
  await client.query(
    `DELETE FROM esdeveniments_recollits
     WHERE font = $1 AND starts_with(font_id, $2 || '/') AND font_id <> ALL($3)`,
    [origen.font, fitxa, ids]
  )
}

// --------------------------------------------------------------------------

const quan = (f: Fila) =>
  `${f.dataInici}${f.dataFi > f.dataInici ? `→${f.dataFi}` : ''} ${f.horaInici ?? '--:--'}`

export async function resum(comarca: string): Promise<void> {
  const { rows } = await pool.query<Fila>(
    `SELECT ${CAMPS} FROM esdeveniments_recollits
     WHERE comarca = $1 ORDER BY data_inici, hora_inici, id`,
    [comarca]
  )
  const perId = new Map(rows.map((f) => [f.id, f]))
  const vius = rows.filter((f) => !f.retirat)
  const actes = vius.filter((f) => f.repetitDe === null)
  const de = (estat: Fila['estat']) => actes.filter((f) => f.estat === estat)
  console.log(
    `\n  ${de('classificat').length} actes a punt per publicar · ` +
      `${vius.length - actes.length} repetits · ${de('descartat').length} descartats · ` +
      `${de('llegit').length} fitxes llegides`
  )
  const llista = (titol: string, files: Fila[], detall: (f: Fila) => string | null) => {
    if (files.length) console.log(`\n  ${titol} (${files.length}):`)
    for (const f of files)
      console.log(`    ${f.fontId} | ${quan(f)} | ${f.titol} | ${f.lloc ?? '—'} | ${detall(f)}`)
  }
  // La fitxa també: si la imatge només és una foto, el que cal saber és al text.
  llista('Cartells per llegir', de('per-llegir'), (f) =>
    [...new Set([f.cartell, f.fontUrl])].join(' · ')
  )
  llista('Per decidir', de('nou'), (f) => f.fontUrl)
  llista('Dubtes per a l’usuari', de('dubte'), (f) => f.motiu)
  llista(
    'Sense municipi',
    actes.filter((f) => !f.municipi && ['nou', 'dubte', 'classificat'].includes(f.estat)),
    (f) => f.fontUrl
  )
  llista(
    'La seva font ja no els porta',
    rows.filter((f) => f.retirat),
    (f) => f.fontUrl
  )
  llista(
    'No surten perquè s’assemblen a un de descartat',
    vius.filter((f) => f.repetitDe !== null && perId.get(f.repetitDe)?.estat === 'descartat'),
    (f) => `«${perId.get(f.repetitDe!)!.titol}»: ${perId.get(f.repetitDe!)!.motiu}`
  )
  // El contrast: el que dues fonts diuen diferent del mateix acte.
  const discrepen = vius.filter((f) => {
    const p = f.repetitDe === null ? undefined : perId.get(f.repetitDe)
    if (!p || p.estat === 'descartat') return false
    return (f.horaInici && p.horaInici && f.horaInici !== p.horaInici) || f.dataFi !== p.dataFi
  })
  llista('Repetits que no diuen el mateix', discrepen, (f) => {
    const p = perId.get(f.repetitDe!)!
    return `mana «${p.titol}» (${p.fontId}), ${quan(p)}`
  })
}
