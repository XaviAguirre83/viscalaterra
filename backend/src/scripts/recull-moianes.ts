// Les fonts de l'agenda del Moianès, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Agenda Cultural del Moianès (Moianès Turisme): The Events Calendar, amb actes de tota la comarca. L'API
//    no és a l'arrel del web, sinó a /agendacultural. Gairebé tot són classes de cada setmana, a més d'un any
//    vista: se'n queden fora, menys les activitats obertes d'OBERTES, i només es demanen els propers mesos.
//  - Vuit webs de la Diputació de Barcelona: agenda (`baixaWebDiba`) i notícies (canal RSS). L'Estany no té
//    canal de notícies.
//  - Moià: WordPress sense agenda. Els programes són PDF enllaçats a les notícies.
//  - Sant Quirze Safaja: Joomla (RSEvents), amb iCal, i notícies en RSS.
//  - Museu de Moià i Coves del Toll: les entrades del seu WordPress, amb la data dins del text.
//  - Consell Comarcal: notícies. Hi ha els cicles que es fan a tots els municipis.
//  - Dades obertes de la Diputació (turisme i biblioteques), Generalitat, Cicle Gaudí, femturisme i Surt
//    de Casa.
//
// El servidor de staging no arriba a res del que allotja la Diputació, i Sant Quirze Safaja i femturisme el
// bloquegen: aquestes fonts, i Surt de Casa, les baixa l'ordinador de l'usuari (recull.sh).

import type { Acte } from './acte'
import { baixaCicleGaudi, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import { baixaPlone, esActe, normalitza, type MunicipiPlone } from './agenda-comu'
import { baixaGeneralitat, baixaTribe, nomAjuntament } from './agenda-connectors'
import { baixaDadesDiba, baixaWebDiba } from './agenda-connectors-barcelona'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesRss,
  suma,
  TRAMITS,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { horaDesDeUtc } from './hores'
import {
  llocMoianes,
  municipiDelTextMoianes,
  municipiMoianes,
  MUNICIPIS_MOIANES,
  nomMoianes,
  pobleMoianes,
} from './pobles-moianes'

const CODI = 'moianes'
const FONT = `agenda-${CODI}`
const ESTANY = '080790'
const MOIA = '081385'

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomMoianes(codi),
  base,
})

// El nom de cada una és també el de la seva font.
const AMB_DIBA: Record<string, MunicipiPlone> = {
  calders: municipi('080348', 'https://www.calders.cat'),
  castellcir: municipi('080556', 'https://www.castellcir.cat'),
  castelltercol: municipi('080641', 'https://www.castelltersol.cat'),
  collsuspina: municipi('080706', 'https://www.collsuspina.cat'),
  estany: municipi(ESTANY, 'https://www.estany.cat'),
  granera: municipi('080958', 'https://www.granera.cat'),
  monistrol: municipi('081287', 'https://www.monistroldecalders.cat'),
  olo: municipi('082589', 'https://www.olo.cat'),
}
const SANT_QUIRZE: MunicipiPlone = {
  ...municipi('082397', 'https://www.santquirzesafaja.cat'),
  ical: 'https://www.santquirzesafaja.cat/actualitat/agenda?format=raw&type=ical',
}

// El que no és cap acte: serveis, i classes i grups de cada setmana.
const SERVEIS =
  /\bbibliobus\b|oficina mobil|unitat mobil|caixer mobil|deixalleria|^(horari )?consultori\b|^classes? de\b|^curs de\b|^ple (municipal|ordinari|extraordinari|de l)|\btancat\b|^canvi d.?horari|^(obertes les )?(pre)?inscripcio|^recollida d|^taller de manualitats per a|^taller d.?activitat fisica|^grup (se |de )?suport emocional|cataleg de cursos/

const { directesOFitxes } = filtreDeFitxes({ serveis: SERVEIS, municipiDe: municipiMoianes })

// --------------------------------------------------------------------------
// Agenda Cultural del Moianès

const DIES_TURISME = 120

// Les activitats periòdiques que sí que hi van: són obertes a tothom, i no una classe.
const OBERTES = /^caminades a l.?entorn de castellcir|^bingo a |^taller i ballades de sardanes/
// Un curs setmanal que hi surt com a activitat solta.
const CURSOS = /^taller de pessebres artistics/

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const actes = await baixaTribe(
    {
      base: 'https://moianesturisme.cat/agendacultural',
      font: `${FONT}-turisme`,
      fontNom: 'Agenda Cultural del Moianès',
      municipi: ({ city = '', venue = '' }, organitzador) =>
        municipiMoianes(city) ??
        municipiDelTextMoianes(venue) ??
        municipiDelTextMoianes(organitzador),
      abansDe: suma(avui, DIES_TURISME),
      vol: (titol, categories) =>
        !CURSOS.test(normalitza(titol)) &&
        (!categories.includes('activitats-periodiques') || OBERTES.test(normalitza(titol))),
    },
    avui
  )
  return directesOFitxes(
    actes.map((a) => {
      // Cada data d'una repetició acaba el mateix dia; algunes hi porten la fi de tota la temporada.
      const dataFi = /\/\d{4}-\d\d-\d\d\/$/.test(a.fontUrl) ? a.dataInici : a.dataFi
      // Les sardanes només diuen on es fan al text.
      const cine = !a.lloc && /Local Social El Cine/.test(a.text ?? '')
      return {
        ...a,
        dataFi,
        lloc: cine ? 'Local Social El Cine' : a.lloc,
        municipiCodi: a.municipiCodi ?? (cine ? ESTANY : null) ?? municipiDelTextMoianes(a.titol),
      }
    })
  )
}

// --------------------------------------------------------------------------
// Sant Quirze Safaja: l'iCal porta les hores en UTC.

async function baixaSantQuirze(): Promise<Acte[]> {
  const actes = await baixaPlone(SANT_QUIRZE, `${FONT}-sant-quirze`)
  const hora = (dia: string, utc: string | null) => utc && horaDesDeUtc(`${dia} ${utc}:00`)
  return directesOFitxes(
    actes.map((a) => ({
      ...a,
      horaInici: hora(a.dataInici, a.horaInici),
      horaFi: hora(a.dataFi, a.horaFi),
    }))
  )
}

// --------------------------------------------------------------------------
// Notícies

const web = (codi: string, fontNom: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom,
  baixa,
})
const rss = ({ codi, nom, base }: MunicipiPlone) =>
  web(codi, nomAjuntament(nom), () => noticiesRss(`${base}/rss/11/0/`))

// Notes del ple i del Consell, i cròniques d'actes que ja s'han fet.
const NO_NOTICIA =
  /^(ple |comissi[oó] de govern|convocat[oòó]ria|aprovaci[oó]|resultats eleccions|selecci[oó] de personal|proc[eé]s selectiu)|\bajuts?\b|ordenances/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui)).filter(
    // «Agenda de gener a Castellcir» no és un acte, però porta el cartell del mes.
    (n) =>
      (esActe(n) || /^agenda de /i.test(n.titol)) &&
      !TRAMITS.test(n.titol) &&
      !NO_NOTICIA.test(n.titol)
  )

// --------------------------------------------------------------------------

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_MOIANES }))

export const MOIANES: Comarca = {
  codi: CODI,
  fonts: [
    ['turisme', baixaTurisme],
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      async () => directesOFitxes(await baixaWebDiba(m, `${FONT}-${nom}`)),
    ]),
    ['sant-quirze', baixaSantQuirze],
    [
      'noticies',
      (avui) =>
        noticies(
          [
            web(MOIA, nomAjuntament('Moià'), (des) =>
              entradesWordPress('https://www.moia.cat/web', 'posts', des)
            ),
            web('museu', 'Museu de Moià i Coves del Toll', (des) =>
              entradesWordPress('https://covesdeltoll.com', 'posts', des)
            ),
          ],
          `${FONT}-noticies`,
          avui
        ),
    ],
    [
      'noticies-portatil',
      (avui) =>
        noticies(
          [
            ...Object.values(AMB_DIBA)
              .filter(({ codi }) => codi !== ESTANY)
              .map(rss),
            web('consell', 'Consell Comarcal del Moianès', () =>
              noticiesRss('https://www.ccmoianes.cat/rss/11/0/')
            ),
            web(SANT_QUIRZE.codi, nomAjuntament(SANT_QUIRZE.nom), () =>
              noticiesRss(`${SANT_QUIRZE.base}/actualitat/not%C3%ADcies?format=feed&type=rss`)
            ),
          ],
          `${FONT}-noticies-portatil`,
          avui
        ),
    ],
    ['biblioteques', (avui) => deLaDiputacio('biblioteques', `${FONT}-biblioteques`, avui)],
    ['diputacio', (avui) => deLaDiputacio('turisme', `${FONT}-diputacio`, avui)],
    [
      'generalitat',
      async (avui) =>
        directesOFitxes(
          await baixaGeneralitat({
            comarca: CODI,
            font: `${FONT}-generalitat`,
            avui,
            municipiDe: municipiMoianes,
          })
        ),
    ],
    [
      'gaudi',
      async () =>
        (
          await Promise.all([
            baixaCicleGaudi({
              sala: 'castelltercol',
              font: `${FONT}-gaudi`,
              municipiCodi: '080641',
              lloc: 'Centre Espai Escènic',
            }),
            baixaCicleGaudi({
              sala: 'santa-maria-dolo',
              font: `${FONT}-gaudi`,
              municipiCodi: '082589',
              lloc: 'Espai Hemalosa',
            }),
          ])
        ).flat(),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiMoianes,
            ubicacions: [CODI],
          })
        ),
    ],
    [
      'surtdecasa',
      (avui) =>
        baixaSurtdecasa({
          font: `${FONT}-surtdecasa`,
          avui,
          municipiDe: municipiMoianes,
          edicio: 'centre',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-portatil`],
  pobleDe: pobleMoianes,
  municipiDe: municipiMoianes,
  llocDe: llocMoianes,
  enCatala: normalitza,
  // A Moià hi ha dues exposicions de pessebres alhora.
  generics:
    'anys biblioteca cicle cinema club concert conte espectacle espai exposicio familia festa hora lectura llibre museu nadal pessebre presentacio reial sessio taller teatre visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
