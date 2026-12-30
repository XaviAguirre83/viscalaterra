// Les fonts de l'agenda de l'Alta Ribagorça, per a la recollida en la taula intermèdia
// (agenda-recull.ts). N'hi ha pocs actes i cap font no és completa: gairebé totes van per llegir.
//
//  - turismealtaribagorca.cat (Patronat de Turisme): EventPrime. Porta gairebé tota la comarca, però
//    les hores del calendari no són de fiar i sovint només les diu el text.
//  - vallboi.cat (turisme de l'Ajuntament de la Vall de Boí): Drupal. La data és text lliure, sense
//    any. També hi anuncien els guies i les empreses de la vall.
//  - Consell Comarcal i els tres ajuntaments, amb Plone: iCal i notícies. Els calendaris del Pont de
//    Suert i de Vilaller fa anys que són buits.
//  - ciclegaudi.cat: el dia i l'hora de cada pel·lícula a Barruera. Turisme només diu «d'octubre a
//    juny».
//  - Pirineja, Surt de Casa i Generalitat. Femturisme no porta res de la comarca.

import type { Acte } from './agenda-aparella'
import { baixaPlone, netejaTitol, normalitza, slug, type MunicipiPlone } from './agenda-comu'
import { baixaPirineja, baixaSurtdecasa } from './agenda-agregadors'
import { baixaGeneralitat, baixaText, NAVEGADOR, nomAjuntament, textPla } from './agenda-connectors'
import { baixaNoticies, noticiesPlone, perLlegir, type WebNoticies } from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesProperes } from './dates-catala'
import { horaDe } from './hores'
import {
  llocRibagorca,
  municipiDelText,
  municipiRibagorca,
  pobleRibagorca,
} from './pobles-ribagorca'

const CODI = 'alta-ribagorca'
const FONT = `agenda-${CODI}`

// El nom de cada un és també el de la seva font.
const AMB_PLONE: Record<string, MunicipiPlone & { fontNom: string }> = {
  consell: {
    codi: 'consell',
    nom: "l'Alta Ribagorça",
    base: 'https://www.xn--altaribagora-udb.cat', // altaribagorça.cat
    fontNom: "Consell Comarcal de l'Alta Ribagorça",
  },
  'pont-de-suert': {
    codi: '251734',
    nom: 'el Pont de Suert',
    base: 'https://www.elpontdesuert.cat',
    fontNom: nomAjuntament('el Pont de Suert'),
  },
  'vall-de-boi': {
    codi: '250432',
    nom: 'la Vall de Boí',
    base: 'https://www.ajuntamentvalldeboi.cat',
    fontNom: nomAjuntament('la Vall de Boí'),
  },
  vilaller: {
    codi: '252458',
    nom: 'Vilaller',
    base: 'https://www.ajuntamentdevilaller.cat',
    fontNom: nomAjuntament('Vilaller'),
  },
}

// --------------------------------------------------------------------------
// Turisme. El calendari es demana amb una crida interna, amb el codi que porta la pàgina. Només
// respon bé per anys naturals sencers: amb qualsevol altre rang, en falten.

const TURISME = 'https://www.turismealtaribagorca.cat'

interface ActeEventPrime {
  event_id: number
  title: string
  start: string
  end: string
  image?: string
  event_url: string
}

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${TURISME}/agenda/`, NAVEGADOR)
  const nonce = /em_front_event_object\s*=\s*\{"_nonce":"([a-f0-9]+)"/.exec(html)?.[1]
  const opcions = /"event_attributes":(\{[^}]*\})/.exec(html)?.[1]
  if (!nonce || !opcions) throw new Error('no hi ha la configuració del calendari')
  const any = Number(avui.slice(0, 4))
  const perTitol = new Map<string, ActeEventPrime[]>()
  for (const a of [any, any + 1]) {
    const resposta = JSON.parse(
      await baixaText(`${TURISME}/wp-admin/admin-ajax.php`, {
        method: 'POST',
        headers: { ...NAVEGADOR.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          action: 'ep_get_calendar_event',
          security: nonce,
          start: `${a}-01-01`,
          end: `${a}-12-31`,
          args: opcions,
          search_param: '',
        }).toString(),
      })
    ) as { data?: ActeEventPrime[] }
    if (!resposta.data) throw new Error('el calendari no torna cap llista')
    for (const acte of resposta.data) {
      const titol = netejaTitol(acte.title)
      perTitol.set(titol, [...(perTitol.get(titol) ?? []), acte])
    }
  }
  // Una visita de cada setmana hi té una fitxa per data, amb el mateix cartell: se'n fa una de sola,
  // amb totes les dates al títol. Si n'hi afegeixen cap, es torna a llegir.
  return [...perTitol].map(([titol, actes]) => {
    actes.sort((a, b) => a.start.localeCompare(b.start) || a.event_id - b.event_id)
    const dies = [...new Set(actes.map((a) => a.start.slice(0, 10)))]
    const darrer = actes.at(-1)!
    return perLlegir({
      titol: dies.length > 1 ? `${titol} (${dies.join(', ')})` : titol,
      dataInici: dies[0]!,
      dataFi: actes
        .map((a) => a.end.slice(0, 10))
        .sort()
        .at(-1)!,
      font: FONT,
      fontId: `turisme-${slug(titol)}`,
      fontNom: 'Turisme Alta Ribagorça',
      fontUrl: darrer.event_url,
      cartell: darrer.image || null,
    })
  })
}

// --------------------------------------------------------------------------
// La Vall de Boí: un llistat amb tot el que és vigent.

const VALL_DE_BOI = 'https://www.vallboi.cat'

// «Tots els dies de Nadal»: sense cap data, la fitxa es queda fins a final de temporada.
const fiTemporada = (avui: string) => {
  const any = Number(avui.slice(0, 4))
  return avui.slice(5) <= '06-30' ? `${any}-06-30` : `${any + 1}-06-30`
}

async function baixaVallDeBoi(avui: string): Promise<Acte[]> {
  const html = await baixaText(`${VALL_DE_BOI}/ca/agenda`, NAVEGADOR)
  const targetes = html.split(/(?=<div data-history-node-id="\d+" class="node node--type-event)/)
  const resultats = targetes.slice(1).flatMap((targeta) => {
    const id = /^<div data-history-node-id="(\d+)"/.exec(targeta)?.[1]
    const [, cami, titol = ''] = /<h5>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(targeta) ?? []
    if (!id || !cami) return []
    const quan = textPla(/field--name-field-dates [^>]*>([\s\S]*?)<\/div>/.exec(targeta)?.[1] ?? '')
    const dates = datesProperes(quan, avui)
    const fi = dates
      .map((d) => d.dataFi)
      .sort()
      .at(-1)
    return [
      perLlegir({
        // Si en canvien les dates, es torna a llegir.
        titol: `${textPla(titol)} (${quan})`,
        dataInici: dates[0]?.dataInici ?? avui,
        dataFi: fi && fi >= avui ? fi : fiTemporada(avui),
        font: `${FONT}-vallboi`,
        fontId: `vallboi-${id}`,
        fontNom: 'Vall de Boí (vallboi.cat)',
        fontUrl: new URL(cami, VALL_DE_BOI).href,
      }),
    ]
  })
  if (!resultats.length) throw new Error('cap acte al llistat (ha canviat la pàgina?)')
  return resultats
}

// --------------------------------------------------------------------------
// El Cicle Gaudí: cada sala té una pàgina amb les properes sessions, una per mes.

const SALA_GAUDI = 'https://ciclegaudi.cat/sales/vall-de-boi/'

async function baixaCicleGaudi(): Promise<Acte[]> {
  const html = await baixaText(SALA_GAUDI, NAVEGADOR)
  const programa = html.split('Programació i horaris')[1]
  if (!programa) throw new Error('la pàgina de la sala no porta el programa (ha canviat?)')
  // Cada sessió comença amb el títol de la pel·lícula en un <h5>.
  return programa.split(/(?=<h5\b)/).flatMap((tros) => {
    const titol = netejaTitol(textPla(/^<h5\b[^>]*>([\s\S]*?)<\/h5>/.exec(tros)?.[1] ?? ''))
    const quan = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,2}:\d{2})\s*h/.exec(textPla(tros))
    if (!titol || !quan) return []
    const [, dia, mes, any, hora] = quan
    const data = `${any}-${mes}-${dia}`
    return [
      {
        titol: `Cinema: ${titol} (Cicle Gaudí)`,
        dataInici: data,
        dataFi: data,
        horaInici: horaDe(hora!.padStart(5, '0')),
        horaFi: null,
        municipiCodi: '250432',
        lloc: "Sala d'actes de l'Ajuntament, Barruera",
        font: `${FONT}-cicle-gaudi`,
        fontId: `gaudi-${data}-${slug(titol)}`,
        fontNom: 'Cicle Gaudí',
        fontUrl: SALA_GAUDI,
      },
    ]
  })
}

// --------------------------------------------------------------------------

const NOTICIES: WebNoticies[] = Object.values(AMB_PLONE).map(({ codi, fontNom, base }) => ({
  codi,
  fontNom,
  baixa: () => noticiesPlone(base),
}))

export const ALTA_RIBAGORCA: Comarca = {
  codi: CODI,
  fonts: [
    ['turisme', baixaTurisme],
    ['vallboi', baixaVallDeBoi],
    ...Object.entries(AMB_PLONE).map(([nom, web]): Comarca['fonts'][number] => [
      nom,
      async () => {
        const actes = await baixaPlone(web, `${FONT}-${nom}`)
        // El calendari només dona la propera data dels que es repeteixen: totes són a la fitxa.
        return actes.map((a) =>
          perLlegir({ ...a, dataFi: a.repetitFins ?? a.dataFi, fontNom: web.fontNom })
        )
      },
    ]),
    ['cicle-gaudi', baixaCicleGaudi],
    ['noticies', (avui) => baixaNoticies(NOTICIES, `${FONT}-noticies`, avui)],
    [
      'generalitat',
      (avui) =>
        baixaGeneralitat({
          font: `${FONT}-generalitat`,
          avui,
          municipiDe: municipiDelText,
          comarca: CODI,
        }),
    ],
    [
      'pirineja',
      async (avui) => {
        const actes = await baixaPirineja({
          font: `${FONT}-pirineja`,
          avui,
          municipiDe: municipiDelText,
          comarca: CODI,
        })
        return actes.map(perLlegir)
      },
    ],
    [
      'surtdecasa',
      async (avui) => {
        // El poble hi va en un camp propi i n'hi ha de tot el Pirineu: ha de ser exacte.
        const actes = await baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiRibagorca,
          edicio: 'pirineus',
        })
        return actes.map(perLlegir)
      },
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleRibagorca,
  municipiDe: municipiRibagorca,
  llocDe: llocRibagorca,
  enCatala: (titol) =>
    normalitza(titol)
      .replace(
        / (?:(?:a|de) la |al |del |de l|a l)?(?:vall de boi|pont de suert|alta ribagorca)\b/g,
        ''
      )
      .trim(),
  // Les excursions d'un guia i les classes d'un centre de benestar, que vallboi.cat torna a anunciar
  // cada temporada.
  privats:
    /\bpuja un cim amb raquetes|\braquetes de neu: l.hora m[àa]gica|\braquetes (de neu )?i telecadira|\braquetes de neu o altres activitats|\bart balance\b/i,
}
