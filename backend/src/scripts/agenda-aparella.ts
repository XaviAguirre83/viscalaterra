// Aparellament d'actes d'una comarca amb moltes fonts: el mateix acte pot venir
// com a rang en una i per dates en una altra, i molts títols comparteixen
// paraules sense tenir res a veure. Ho fan servir l'Alt Urgell, el Baix Camp, la
// Cerdanya i el Ripollès; amb poques fonts n'hi ha prou amb `desaContrastat` (agenda-comu.ts).

import type { PoolClient } from 'pg'
import { desaContrastat, normalitza, type EsdevenimentCru } from './agenda-comu'
import type { PendentClassificar } from './notifica-telegram'

// Paraules que no identifiquen un acte, a qualsevol comarca. Cadascuna hi afegeix
// els seus topònims i el que s'hi repeteix.
export const GENERIQUES_COMUNES = (
  'activitat activitats proposta juvenil infantil infants familiar nadal festa festes festival ' +
  'concert teatre musica espectacle exposicio collectiva temporal presentacio llibre conte taller ' +
  'xerrada sessio classes jornada companyia carrec carrer centre civic casal municipal biblioteca ' +
  'placa ciutat comarca diumenge dissabte dilluns dimarts dimecres dijous divendres desembre gener ' +
  'febrer entrades exhaurides informativa temporada popular gratuit especial espai ateneu refugi ' +
  'escola representacio capdany'
).split(' ')

export type Acte = EsdevenimentCru & {
  // La font només diu fins quan dura l'acte.
  iniciDesconegut?: boolean
  // Surt d'un programa que s'ha llegit sencer: tots els seus actes tenen un `fontId` que comença
  // així, i els d'abans que ara no hi són ja no valen.
  programa?: string
}

export interface CriterisAparellament {
  fonts: string[]
  // Paraules que comparteixen molts actes que no tenen res a veure.
  generiques: Set<string>
  // Un «lloc» que només diu la comarca no diu on és l'acte (sense espais).
  comarca: string
  // Treu del nom del recinte el que el fa diferent d'una font a l'altra.
  netejaRecinte?: (nom: string) => string
  // També són el mateix si les paraules d'un títol hi són totes a l'altre.
  titolInclos?: boolean
}

const pla = (text: string) => normalitza(text.replace(/-/g, ' '))
const senseArticles = (text: string) => text.replace(/\b[dl]['’]/gi, '')
// «Cap d'Any» és una sola paraula: per separat, «cap» i «any» no diuen res.
const mots = (text: string) =>
  pla(senseArticles(text.replace(/\bcap d['’]any\b/gi, 'capdany'))).split(/[^a-z0-9]+/)

interface ActeDesat {
  id: number
  titol: string
  dataInici: string
  dataFi: string
  horaInici: string | null
  horaFi: string | null
  lloc: string | null
  fontNom: string
  fontUrl: string
  municipi: string
}

const web = (url: string) => /^https?:\/\/(?:www\.)?([^/]+)/.exec(url)?.[1] ?? url
// «programa.pdf#page=3&acte=…»: un acte d'un programa que en porta molts.
const esDePrograma = (url: string) => url.includes('&acte=')
// De quina font és una adreça: la web o, si n'és un acte, el programa.
const fontDe = (url: string) => (esDePrograma(url) ? url.split('#')[0] : web(url))
// Llegit del PDF per programa-pdf/. Un programa es tanca setmanes abans: afegeix actes, però no
// canvia el que ja en diu una altra font.
const dePdf = (a: Acte) => a.fontId.startsWith('pdf-')

const minuts = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))
const distancia = (a: Acte, b: ActeDesat) =>
  a.horaInici && b.horaInici ? Math.abs(minuts(a.horaInici) - minuts(b.horaInici)) : null

const CAMPS = `e.id, e.titol, e.lloc_nom AS lloc, e.font_nom AS "fontNom", e.font_url AS "fontUrl",
  m.nom AS municipi, to_char(e.data_inici, 'YYYY-MM-DD') AS "dataInici",
  to_char(e.data_fi, 'YYYY-MM-DD') AS "dataFi", to_char(e.hora_inici, 'HH24:MI') AS "horaInici",
  to_char(e.hora_fi, 'HH24:MI') AS "horaFi"`

async function cita(client: PoolClient, id: number, nom: string, url: string): Promise<void> {
  await client.query(
    `INSERT INTO esdeveniments_fonts (esdeveniment_id, nom, url)
     VALUES ($1, $2, $3) ON CONFLICT (esdeveniment_id, url) DO NOTHING`,
    [id, nom, url]
  )
}

// Sense cap altra font, `desaContrastat` només desa i classifica. Una data nova
// d'un acte ja classificat n'hereta les etiquetes.
async function desaFila(client: PoolClient, a: Acte, pendents: PendentClassificar[]) {
  await desaContrastat(client, a, '', pendents)
  await client.query(
    `INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
     SELECT DISTINCT e.id, s.subtema_codi
     FROM esdeveniments e
     JOIN esdeveniments o ON o.font = e.font AND o.titol = e.titol
     JOIN esdeveniments_subtemes s ON s.esdeveniment_id = o.id
     WHERE e.font = $1 AND e.font_id = $2
       AND NOT EXISTS (SELECT 1 FROM esdeveniments_subtemes WHERE esdeveniment_id = e.id)
     ON CONFLICT DO NOTHING`,
    [a.font, a.fontId]
  )
}

export function aparellador(c: CriterisAparellament) {
  const significatives = (titol: string) =>
    new Set(mots(titol).filter((p) => p.length >= 5 && !/^\d+$/.test(p) && !c.generiques.has(p)))

  function comunes(a: string, b: string): number {
    const deB = significatives(b)
    return [...significatives(a)].filter((p) => deB.has(p)).length
  }

  // Totes les paraules d'un títol (com a mínim dues) són a l'altre. «Dels» no
  // compta: «Cavalcada dels Reis» i «Cavalcada de Reis» són la mateixa.
  function inclos(a: string, b: string): boolean {
    const paraules = (t: string) =>
      new Set(mots(t).filter((p) => p.length >= 4 && !/^(\d+|[dp]els)$/.test(p)))
    const x = paraules(a)
    const y = paraules(b)
    const [petit, gran] = x.size <= y.size ? [x, y] : [y, x]
    return petit.size >= 2 && [...petit].every((p) => gran.has(p))
  }

  // «Parc de Nadal» diu què és; «Nadal a Cambrils», no.
  const diuQueEs = (titol: string) =>
    mots(titol).some((p) => p.length >= 4 && !/^\d+$/.test(p) && !c.generiques.has(p))

  // Un «lloc» que només repeteix el municipi no diu on és l'acte.
  function llocConcret(lloc: string | null, municipi: string): string | null {
    const net = (s: string) => mots(s.replace(/^(el|la|els|les) /i, '')).join('')
    return lloc && net(lloc) !== net(municipi) && net(lloc) !== c.comarca ? lloc : null
  }

  // «Sala Sant Domènec de la Seu d'Urgell» → sala, sant, domenec.
  function recinte(lloc: string | null): string[] {
    const nom = (lloc ?? '').replace(/\([^)]*\)/g, ' ').split(/[.,]/)[0] ?? ''
    return mots(c.netejaRecinte?.(nom) ?? nom).filter((p) => p.length > 2)
  }

  function mateixRecinte(a: Acte, b: ActeDesat): boolean {
    const x = recinte(llocConcret(a.lloc, b.municipi))
    const y = recinte(llocConcret(b.lloc, b.municipi))
    const dins = (petit: string[], gran: string[]) =>
      petit.length >= 2 && petit.every((p) => gran.includes(p))
    if (x.length && y.length) return dins(x, y) || dins(y, x) || x.join() === y.join()
    // Hi ha fonts sense camp de lloc: el recinte va escrit al títol.
    return x.length ? dins(x, mots(b.titol)) : dins(y, mots(a.titol))
  }

  // Una sessió forma part d'un rang que la resumeix si comparteixen dues paraules,
  // o l'única que té el títol de la sessió.
  function resumit(rang: string, sessio: string): boolean {
    const n = comunes(rang, sessio)
    return n >= 2 || (n === 1 && significatives(sessio).size === 1)
  }

  function mateixActe(a: Acte, b: ActeDesat): boolean {
    const diversosDies = a.dataInici !== a.dataFi && b.dataInici !== b.dataFi
    // El Parc de Nadal pot ser un sol acte de diversos dies al programa i un per dia a la web.
    const algunRang = a.dataInici !== a.dataFi || b.dataInici !== b.dataFi
    if (dePdf(a) && algunRang && [a.titol, b.titol].every(diuQueEs) && inclos(a.titol, b.titol))
      return true
    // Una exposició o un programa de Nadal pot sortir amb un inici diferent a
    // cada font.
    if (a.dataInici !== b.dataInici) {
      if (!diversosDies) return false
      if (comunes(a.titol, b.titol) >= 2) return true
      return !!c.titolInclos && a.dataFi === b.dataFi && inclos(a.titol, b.titol)
    }
    // Un programa diu l'hora exacta: la cavalcada de Mont-roig, a les 18 h, no és la de Miami
    // Platja, a les 19 h.
    const programa = esDePrograma(a.fontUrl) || esDePrograma(b.fontUrl)
    const d = distancia(a, b)
    if (d !== null && d > (programa ? 30 : 90) && !diversosDies) return false
    if (comunes(a.titol, b.titol) > 0) return true
    if (c.titolInclos && inclos(a.titol, b.titol)) return true
    // El programa i l'agenda de qui el fa: a la mateixa hora i al mateix lloc és el mateix acte,
    // encara que es digui diferent («Sopar i ball amb l'Orquestra Montgrins», «Festa de Cap d'Any»).
    const mateixaWeb = programa && d !== null && web(a.fontUrl) === web(b.fontUrl)
    if (mateixaWeb && comunes(a.lloc ?? '', b.lloc ?? '') > 0) return true
    return a.dataFi === b.dataFi && (d === null || d <= 30) && mateixRecinte(a, b)
  }

  // Files del mateix municipi i dates que encara no citen la font d'aquest acte
  // (una font no s'aparella dues vegades amb la mateixa fila).
  async function candidats(client: PoolClient, a: Acte): Promise<ActeDesat[]> {
    if (!a.municipiCodi) return []
    const { rows } = await client.query<ActeDesat & { cites: string[] }>(
      `SELECT ${CAMPS}, ARRAY(SELECT f.url FROM esdeveniments_fonts f
                              WHERE f.esdeveniment_id = e.id) AS cites
       FROM esdeveniments e
       JOIN municipis m ON m.codi = e.municipi_codi
       WHERE e.font = ANY($1) AND e.municipi_codi = $2 AND e.data_inici <= $3 AND e.data_fi >= $4
       ORDER BY e.id`,
      [c.fonts, a.municipiCodi, a.dataFi, a.dataInici]
    )
    const font = fontDe(a.fontUrl)
    return rows.filter((f) => ![f.fontUrl, ...f.cites].some((url) => fontDe(url) === font))
  }

  async function desa(
    client: PoolClient,
    a: Acte,
    pendents: PendentClassificar[]
  ): Promise<'desat' | 'repetit'> {
    const propi = await client.query<{ inici: string }>(
      `SELECT to_char(data_inici, 'YYYY-MM-DD') AS inici FROM esdeveniments
       WHERE font = $1 AND font_id = $2`,
      [a.font, a.fontId]
    )
    if (propi.rows[0]) {
      // Sense inici a la font, es manté el de la primera vegada.
      if (a.iniciDesconegut) a.dataInici = propi.rows[0].inici
      await desaFila(client, a, pendents)
      return 'desat'
    }

    // Si ja consta com a citació, la decisió d'aparellament es manté.
    const { rows: citat } = await client.query<ActeDesat>(
      `SELECT ${CAMPS}
       FROM esdeveniments_fonts f
       JOIN esdeveniments e ON e.id = f.esdeveniment_id
       JOIN municipis m ON m.codi = e.municipi_codi
       WHERE f.url = $1 AND e.font = ANY($2)`,
      [a.fontUrl, c.fonts]
    )
    // Citat en més d'una fila: és el resum d'uns quants actes que ja hi són.
    if (citat.length > 1) return 'repetit'

    let altre = citat[0]
    if (!altre) {
      const files = await candidats(client, a)
      const sessions = files.filter((f) => f.dataInici === f.dataFi && resumit(a.titol, f.titol))
      // Un rang que resumeix actes que ja hi són un per data: només els cita.
      if (a.dataInici !== a.dataFi && sessions.length > 1) {
        console.log(`  ⇄ «${a.titol}» (${a.fontNom}) resumeix ${sessions.length} dates ja desades`)
        for (const f of sessions) await cita(client, f.id, a.fontNom, a.fontUrl)
        return 'repetit'
      }
      // Amb més d'un candidat, primer el del mateix recinte i després el d'hora
      // més propera.
      altre = files
        .filter((f) => mateixActe(a, f))
        .sort(
          (x, y) =>
            Number(mateixRecinte(a, y)) - Number(mateixRecinte(a, x)) ||
            (distancia(a, x) ?? 999) - (distancia(a, y) ?? 999)
        )[0]
    }
    if (!altre) {
      await desaFila(client, a, pendents)
      return 'desat'
    }

    // El contrast queda al registre, amb les dades que no coincideixen.
    console.log(`  ⇄ «${a.titol}» (${a.fontNom}) = «${altre.titol}» (${altre.fontNom})`)
    const camps = [
      ['hora d’inici', a.horaInici, altre.horaInici],
      ['hora de fi', a.horaFi, altre.horaFi],
      ['data d’inici', a.iniciDesconegut ? null : a.dataInici, altre.dataInici],
      ['data de fi', a.dataFi, altre.dataFi],
    ] as const
    for (const [camp, nou, desat] of camps) {
      if (nou && desat && nou !== desat)
        console.log(`    ⚠ ${camp} no coincideix: ${nou} / ${desat}`)
    }
    const completesa = (x: Acte | ActeDesat) =>
      [x.horaInici, x.horaFi, llocConcret(x.lloc, altre.municipi)].filter(Boolean).length
    if (dePdf(a) || completesa(a) <= completesa(altre)) {
      await cita(client, altre.id, a.fontNom, a.fontUrl)
      return 'repetit'
    }
    // Aquesta font és més completa: passa a ser la de la fila (que conserva l'id
    // i la classificació) i la que hi havia queda com a citació.
    if (a.iniciDesconegut && altre.dataInici < a.dataFi) a.dataInici = altre.dataInici
    await client.query('UPDATE esdeveniments SET font = $2, font_id = $3 WHERE id = $1', [
      altre.id,
      a.font,
      a.fontId,
    ])
    await desaFila(client, a, pendents)
    await client.query('DELETE FROM esdeveniments_fonts WHERE esdeveniment_id = $1 AND url = $2', [
      altre.id,
      a.fontUrl,
    ])
    await cita(client, altre.id, altre.fontNom, altre.fontUrl)
    return 'repetit'
  }

  return { desa }
}
