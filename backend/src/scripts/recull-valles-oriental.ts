// Les fonts de l'agenda del Vallès Oriental, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Trenta-dues webs de la Diputació de Barcelona: agenda (`baixaWebDiba`) i, on l'agenda és pobra, notícies
//    (canal RSS). Aiguafreda, Sant Fost, Sant Pere de Vilamajor, Santa Maria de Martorelles i Vilalba
//    Sasserra la tenen buida, i ho posen tot a les notícies. La Garriga no diu mai el lloc en un camp propi. La
//    Roca només respon per http.
//  - Granollers: llista de Drupal, amb una fitxa per data. Hi ha també el Cinema Edison i els mercats.
//  - Mollet: iCal de Plone. Gairebé cap acte no hi porta el lloc: és a la fitxa.
//  - Sant Celoni: `agenda.php` amb una plantilla pròpia, en una taula; cada dia és una fila.
//  - Bigues i Riells: gestor propi, amb un calendari per mes. La data d'un acte de més d'un dia és l'última. Una
//    capçalera mal feta fa que `fetch` no l'entengui: es baixa amb `https` i l'analitzador tolerant.
//  - Cinema Esbarjo (Cardedeu): entrades de WordPress; les sessions són al text, sense l'any.
//  - Campins i Tagamanent: només les notícies del WordPress. Gualba no publica res enlloc.
//  - Programes en PDF que Montmeló, Vallromanes i la Llagosta enllacen a la portada.
//  - Parcs Naturals de la Diputació (Montseny, Montnegre, Serralada Litoral), dades obertes de la Diputació
//    (turisme i biblioteques), Generalitat, Cicle Gaudí, femturisme i Surt de Casa.
//
// El servidor de staging no arriba a res del que allotja la Diputació, i Mollet i femturisme el bloquegen:
// aquestes fonts, i Surt de Casa, les baixa l'ordinador de l'usuari (recull.sh).

import type { ClientRequest } from 'node:http'
import { get } from 'node:https'

import type { Acte } from './acte'
import { baixaCicleGaudi, baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import {
  baixaPlone,
  espera,
  esActe,
  intenta,
  limitaRepetits,
  normalitza,
  slug,
  type MunicipiPlone,
} from './agenda-comu'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
  unAnyDespres,
} from './agenda-connectors'
import { baixaDadesDiba, baixaWebDiba } from './agenda-connectors-barcelona'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  entradesWordPress,
  noticiesRss,
  perLlegir,
  suma,
  TRAMITS,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { datesProperes, horariDinsText, horariEnCatala, MESOS } from './dates-catala'
import { horaDe, netejaHores } from './hores'
import {
  llocVallesOriental,
  municipiVallesOriental,
  MUNICIPIS_VALLES_ORIENTAL,
  nomVallesOriental,
  pobleVallesOriental,
} from './pobles-valles-oriental'
import { fetchAmbReintents } from './xarxa'

const CODI = 'valles-oriental'
const FONT = `agenda-${CODI}`
const BIGUES = '080235'
const CALDES = '080333'
const CARDEDEU = '080462'
const GRANOLLERS = '080961'
const MOLLET = '081249'
const SANT_CELONI = '082021'

const municipi = (codi: string, base: string): MunicipiPlone => ({
  codi,
  nom: nomVallesOriental(codi),
  base,
})

// El nom de cada una és també el de la seva font. `cami`: el de l'agenda, si no és /actualitat/agenda.
const AMB_DIBA: Record<string, MunicipiPlone & { cami?: string }> = {
  aiguafreda: municipi('080142', 'https://www.aiguafreda.cat'),
  ametlla: municipi('080057', 'https://www.ametlla.cat'),
  caldes: municipi(CALDES, 'https://www.caldesdemontbui.cat'),
  canovelles: municipi('080410', 'https://www.canovelles.cat'),
  canoves: {
    ...municipi('080425', 'https://www.canovesisamalus.cat'),
    cami: '/actualitat/agenda-municipal',
  },
  cardedeu: municipi(CARDEDEU, 'https://www.cardedeu.cat'),
  figaro: municipi('081347', 'https://www.figaro-montmany.cat'),
  fogars: municipi('080811', 'https://www.fogarsdemontclus.cat'),
  franqueses: {
    ...municipi('080863', 'https://www.lesfranqueses.cat'),
    cami: '/actualitat/agenda/agenda-dactivitats',
  },
  garriga: municipi('080885', 'https://www.lagarriga.cat'),
  llagosta: municipi('081056', 'https://www.llagosta.cat'),
  'llica-amunt': municipi('081075', 'https://www.llicamunt.cat'),
  'llica-vall': {
    ...municipi('081081', 'https://www.llissadevall.cat'),
    cami: '/actualitat/lagenda-web',
  },
  llinars: municipi('081069', 'https://www.llinarsdelvalles.cat'),
  martorelles: { ...municipi('081154', 'https://www.martorelles.cat'), cami: '/informat/agenda' },
  montmelo: municipi('081350', 'https://www.montmelo.cat'),
  montornes: {
    ...municipi('081363', 'https://www.montornes.cat'),
    cami: '/actualitat/agenda-dactivitats',
  },
  montseny: municipi('081379', 'https://www.montseny.cat'),
  parets: municipi('081593', 'https://www.parets.cat'),
  roca: {
    ...municipi('081810', 'http://www.laroca.cat'),
    cami: '/actualitat/que-esta-passant/agenda',
  },
  'santa-eulalia': municipi('082482', 'https://www.ser.cat'),
  'sant-antoni': municipi('081982', 'https://www.santantonidevilamajor.cat'),
  'sant-esteve': municipi('082074', 'https://www.santestevedepalautordera.cat'),
  'sant-feliu': municipi('082107', 'https://www.santfeliudecodines.cat'),
  'sant-fost': municipi('082093', 'https://www.santfost.cat'),
  'sant-pere': municipi('082346', 'https://www.vilamajor.cat'),
  'sm-martorelles': municipi('082567', 'https://www.santamariademartorelles.cat'),
  'sm-palautordera': municipi('082592', 'https://www.smpalautordera.cat'),
  vallgorguina: municipi('082943', 'https://www.vallgorguina.cat'),
  vallromanes: municipi('082969', 'https://www.vallromanes.cat'),
  vilalba: municipi('083067', 'https://www.vilalbasasserra.cat'),
  vilanova: municipi('089024', 'https://www.vilanovadelvalles.cat'),
}

// El que no és cap acte: serveis, i classes i grups de cada setmana.
const SERVEIS =
  /\bbiblio ?bus\b|oficina mobil|unitat mobil|caixer mobil|\bbanca\b|\bitv\b|\bdni\b|deixalleria|^classes? de\b|^curs (de|d)\b|^ple\b|^(sessio|convocatoria) (de|del) ple|audiencia publica|\b(tancat|tancada|tancats)\b|^canvi (d.?)?hor|^(obertes les )?(pre)?inscripcio|periode d.?inscripcio|^data limit|^recollida |^petit oller\b|^cuidar tambe es cuidar-?te|^taller setmanal de descripcio|^grup (de documentacio|de crianca|(se |de )?suport emocional)/

// El calendari de Santa Eulàlia de Ronçana porta també els dies assenyalats, i l'inici i la fi dels cursos.
const DIA_ASSENYALAT =
  /^(cap d.?any|fi d.?any|reis|nadal|sant (esteve|joan|cristofol)|(primavera|estiu|tardor|hivern)|dijous (gras|sant)|divendres sant|dimecres de cendra|diumenge de (rams|pasqua)|pasqua (florida|granada)|dia (de|del) .*|festa (local|del treball)|tots sants|(la )?immaculada.*|l?.?assumpcio|patrona de catalunya|els sants innocents|eleccions .*|inici (de|del|d.?|horari|\d).*|ultim dia .*|\d+e aniversari de canal set)$/
// Els de més endavant encara no diuen ni l'hora ni el lloc: ja hi entraran.
const DIES_SANTA_EULALIA = 90

async function baixaSantaEulalia(avui: string): Promise<Acte[]> {
  const actes = await baixaWebDiba(AMB_DIBA['santa-eulalia']!, `${FONT}-santa-eulalia`)
  const limit = suma(avui, DIES_SANTA_EULALIA)
  return directesOFitxes(
    actes.filter(
      (a) => a.lloc || (a.dataInici <= limit && !DIA_ASSENYALAT.test(normalitza(a.titol)))
    )
  )
}

const { directesOFitxes } = filtreDeFitxes({
  serveis: SERVEIS,
  municipiDe: municipiVallesOriental,
})

// Bigues i Sant Celoni encara serveixen les pàgines en ISO-8859-1.
const LLATI = new TextDecoder('windows-1252')

// «gen.», «febr.», «març», «25 jun»: el número del mes, amb dues xifres.
const mesDe = (nom: string) => {
  const net = normalitza(nom).replace('.', '')
  const i = net.length < 2 ? -1 : MESOS.split(' ').findIndex((m) => m.startsWith(net))
  return i < 0 ? null : String(i + 1).padStart(2, '0')
}

// --------------------------------------------------------------------------
// Granollers

const WEB_GRANOLLERS = 'https://www.granollers.cat'
const MAX_PAGINES = 60

// Cada mercat és una fitxa nova, i la llista no en diu el lloc.
const LLOCS_GRANOLLERS: [RegExp, string][] = [
  [/^mercat setmanal de can bassa/, "Carrer d'Esteve Terrades"],
]

async function baixaGranollers(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  const limit = unAnyDespres(avui)
  for (let pagina = 0; pagina < MAX_PAGINES; pagina++) {
    const html = await baixaText(`${WEB_GRANOLLERS}/agenda?page=${pagina}`, NAVEGADOR)
    for (const fila of html.split('<li class="views-row').slice(1)) {
      const [, dia = '', mes = '', any = '', hora = ''] =
        /class="date-day">\s*(\d{1,2}) (\S+) (\d{4})(?: - (\d\d:\d\d)h)?/.exec(fila) ?? []
      const [, cami = '', titol = '', resta = ''] =
        /<h3><a href="(\/agenda\/[^"]+)">([\s\S]*?)<\/a><\/h3>([\s\S]*?)(?=<div style="clear|<\/li>)/.exec(
          fila
        ) ?? []
      const numMes = mesDe(mes)
      if (!cami || !numMes) continue
      const data = `${any}-${numMes}-${dia.padStart(2, '0')}`
      // Una fitxa vella porta l'any 2036.
      if (data > limit) continue
      const nom = textPla(titol)
      const recinte = textPla(/<h4>([\s\S]*?)<\/h4>/.exec(resta)?.[1] ?? '')
      // «De 17 a 20 h», a sota del títol.
      const horari = horariEnCatala(textPla(resta.replace(/<h4>[\s\S]*/, '')))
      const horaInici = horaDe(hora)
      const id = slug(decodeURIComponent(cami.replace('/agenda/', '')))
      actes.set(`${id}-${data}`, {
        // La cartellera de l'Edison només porta el nom de la pel·lícula.
        titol: recinte === 'Cinema Edison' ? `Cinema: ${nom}` : nom,
        dataInici: data,
        dataFi: data,
        ...netejaHores(
          horaInici,
          horaInici === horari?.horaInici ? (horari?.horaFi ?? null) : null,
          true
        ),
        lloc: recinte || (LLOCS_GRANOLLERS.find(([re]) => re.test(normalitza(nom)))?.[1] ?? null),
        municipiCodi: GRANOLLERS,
        font: `${FONT}-granollers`,
        fontId: `gr-${id}-${data}`,
        fontNom: nomAjuntament('Granollers'),
        fontUrl: `${WEB_GRANOLLERS}${cami}`,
      })
    }
    if (!html.includes(`/agenda?page=${pagina + 1}"`)) break
  }
  if (!actes.size) throw new Error('cap acte a la llista (ha canviat la pàgina?)')
  return directesOFitxes(limitaRepetits([...actes.values()], avui))
}

// --------------------------------------------------------------------------
// Mollet del Vallès

const AGENDA_MOLLET = 'https://www.molletvalles.cat/ca/actualitat/agenda'

async function baixaMollet(): Promise<Acte[]> {
  const ical = `${AGENDA_MOLLET}/@@event_listing_ical?mode=future`
  const actes = await baixaPlone({ ...municipi(MOLLET, AGENDA_MOLLET), ical }, `${FONT}-mollet`)
  const resultats: Acte[] = []
  for (const a of actes) {
    if (a.lloc) {
      resultats.push(a)
      continue
    }
    const fitxa = (await baixaFitxa(a.fontUrl)) ?? ''
    const lloc = textPla(
      /class="event-location[^"]*">([\s\S]*?)<\/li>/.exec(fitxa)?.[1] ?? ''
    ).replace(/^(?:lloc|ubicaci[oó]):? */i, '')
    const text = /<h1 class="documentFirstHeading">[\s\S]*?(?=<div id="viewlet-below-content-body")/
    resultats.push({ ...a, lloc: lloc || null, text: textNet(text.exec(fitxa)?.[0] ?? '') || null })
  }
  return directesOFitxes(resultats)
}

// --------------------------------------------------------------------------
// Sant Celoni

const WEB_SANT_CELONI = 'https://santceloni.cat'

async function baixaSantCeloni(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  const limit = unAnyDespres(avui)
  let galeta = ''
  for (let pagina = 0; pagina < MAX_PAGINES; pagina++) {
    // Sense la galeta de sessió, totes les pàgines són la primera.
    const url = `${WEB_SANT_CELONI}/agenda.php${pagina ? `?pag=${pagina}` : ''}`
    const res = await fetchAmbReintents(url, 3, {
      headers: { ...NAVEGADOR.headers, ...(galeta ? { Cookie: galeta } : {}) },
    })
    if (!res.ok) throw new Error(`Error ${res.status} baixant ${url}`)
    galeta ||= res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ')
    const html = LLATI.decode(await res.arrayBuffer())
    if (!html.includes('id="ACTESAGENDA"') && !pagina) throw new Error('la pàgina ha canviat')
    const abans = actes.size
    for (const fila of html.split("<tr class='TR ACTE'>").slice(1)) {
      const camp = (nom: string) =>
        textPla(new RegExp(`class='da ${nom}'>([\\s\\S]*?)</div>`).exec(fila)?.[1] ?? '')
      const detall = (nom: string) =>
        textPla(
          new RegExp(
            `detall-${nom}'>[\\s\\S]*?<span class='dada_detallagenda'>([\\s\\S]*?)</span>`
          ).exec(fila)?.[1] ?? ''
        )
      const [, id = '', titol = ''] =
        /class="eltitol" href='(\d+)'>([\s\S]*?)<\/a>/.exec(fila) ?? []
      const mes = mesDe(camp('mes'))
      if (!id || !mes) continue
      const data = `${camp('any')}-${mes}-${camp('dia').padStart(2, '0')}`
      const horaInici = horaDe(camp('hora').replace(/ ?h$/, '').padStart(5, '0'))
      const durada = horariEnCatala(detall('durada'))
      actes.set(`${id}-${data}`, {
        titol: textPla(titol),
        dataInici: data,
        dataFi: data,
        ...netejaHores(
          horaInici,
          horaInici === durada?.horaInici ? (durada?.horaFi ?? null) : null,
          true
        ),
        lloc: detall('lloc') || null,
        municipiCodi: SANT_CELONI,
        font: `${FONT}-sant-celoni`,
        fontId: `php-${id}-${data}`,
        fontNom: nomAjuntament('Sant Celoni'),
        fontUrl: `${WEB_SANT_CELONI}/${id}#${data}`,
      })
    }
    const ultima = [...actes.values()].at(-1)?.dataInici ?? ''
    if (actes.size === abans || ultima > limit) break
    await espera(150)
  }
  return Promise.all(
    directesOFitxes(limitaRepetits([...actes.values()], avui)).map(async (a) => {
      if (!a.cartell) return a
      const res = await fetchAmbReintents(a.fontUrl.replace(/#.*/, ''), 3, NAVEGADOR)
      const cos = /<div class="cos" id="cos">[\s\S]*?(?=<div id="COLUMNA2")/.exec(
        res.ok ? LLATI.decode(await res.arrayBuffer()) : ''
      )?.[0]
      return { ...a, text: cos ? textNet(cos) : null }
    })
  )
}

// --------------------------------------------------------------------------
// Bigues i Riells del Fai

const WEB_BIGUES = 'https://www.biguesiriells.cat/ca/actualitat-2'
const MESOS_BIGUES = 4

// La política de seguretat de la web ocupa unes quantes línies, i una capçalera n'ha de ser una de sola.
// L'analitzador tolerant només canvia això: el certificat es comprova igualment.
const baixaDeBigues = (url: string): Promise<string> =>
  new Promise((resol, rebutja) => {
    get(url, { ...NAVEGADOR, insecureHTTPParser: true, timeout: 30_000 }, (res) => {
      const trossos: Buffer[] = []
      res.on('data', (tros: Buffer) => trossos.push(tros))
      res.on('error', rebutja)
      res.on('end', () =>
        res.statusCode === 200
          ? resol(LLATI.decode(Buffer.concat(trossos)))
          : rebutja(new Error(`Error ${res.statusCode} baixant ${url}`))
      )
    })
      .on('error', rebutja)
      .on('timeout', function (this: ClientRequest) {
        this.destroy(new Error(`${url} no respon`))
      })
  })

async function baixaBigues(avui: string): Promise<Acte[]> {
  const fitxes = new Map<string, string>()
  for (let i = 0; i < MESOS_BIGUES; i++) {
    const mes = Number(avui.slice(5, 7)) + i
    const any = Number(avui.slice(0, 4)) + Math.floor((mes - 1) / 12)
    const html = await baixaDeBigues(
      `${WEB_BIGUES}/agenda-1.htm?mes=${((mes - 1) % 12) + 1}&any=${any}`
    )
    if (!html.includes('calendariGestio')) throw new Error('el calendari ha canviat')
    for (const [url, id = ''] of html.matchAll(
      /https:\/\/www\.biguesiriells\.cat\/ca\/actualitat-2\/agenda-1\/[^"' >]*?-(\d+)\.htm/g
    ))
      fitxes.set(id, url)
  }
  const actes: Acte[] = []
  for (const [id, url] of fitxes) {
    const html = await baixaDeBigues(url)
    const cos = /<h1 class="titol-familia"[\s\S]*?(?=<footer)/.exec(html)?.[0] ?? ''
    const camp = (nom: string) =>
      textPla(new RegExp(`<b>${nom}</b>\\s*:([\\s\\S]*?)(?:<br|</div>)`).exec(cos)?.[1] ?? '')
    const dates = [...camp('Data').matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map(
      ([, d = '', m = '', a]) => `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    )
    const [dataInici, dataFi = dataInici] = dates
    if (!dataInici || !dataFi) continue
    const horari = horariEnCatala(camp('Horari')) ?? horariDinsText(camp('Horari'))
    const titol = textPla(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(cos)?.[1] ?? '')
    actes.push({
      titol,
      dataInici,
      dataFi,
      horaInici: horari?.horaInici ?? null,
      horaFi: horari?.horaFi ?? null,
      // «Biblioteca municipal (inscripció prèvia gratuïta)».
      lloc:
        camp('Lloc')
          .replace(/\s*\([^)]*(?:inscripci|entrada)[^)]*\)?$/i, '')
          .replace(/^\p{Ll}/u, (lletra) => lletra.toUpperCase()) || null,
      municipiCodi: BIGUES,
      font: `${FONT}-bigues`,
      fontId: `bigues-${id}`,
      fontNom: nomAjuntament('Bigues i Riells del Fai'),
      fontUrl: url,
      text: textNet(cos) || null,
    })
  }
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Cinema Esbarjo: «Dijous 7 de gener a les 20h Divendres 8 de gener a les 20h».

const NOMS_MES = MESOS.replace('marc', 'març').replace(/ /g, '|')
const SESSIO = new RegExp(
  `((?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge),? \\d{1,2} (?:de |d['’])(?:${NOMS_MES})) a les (\\d{1,2})(?:[:.](\\d\\d))? ?h`,
  'gi'
)

async function baixaEsbarjo(avui: string): Promise<Acte[]> {
  const entrades = await entradesWordPress('https://www.cinemaesbarjo.cat', 'posts', '2020-01-01')
  if (!entrades.length) throw new Error('cap pel·lícula (ha canviat la web?)')
  return directesOFitxes(
    entrades.flatMap(({ id, titol, url, text = '' }) => {
      // «Blue Heron: 7, 8, 9 i 10 de gener».
      const nom = titol.replace(
        new RegExp(
          `:?\\s+\\d{1,2}(?:(?:, ?| i )\\d{1,2})*\\s+(?:de |d['’])(?:${NOMS_MES}).*$`,
          'i'
        ),
        ''
      )
      return [...text.matchAll(SESSIO)].flatMap(([, dia = '', h = '', min = '00']): Acte[] => {
        const data = datesProperes(dia, avui)[0]?.dataInici
        const hora = horaDe(`${h.padStart(2, '0')}:${min}`)
        if (!data || !hora) return []
        return [
          {
            titol: `Cinema: ${nom}`,
            dataInici: data,
            dataFi: data,
            horaInici: hora,
            horaFi: null,
            lloc: 'Cinema Esbarjo',
            municipiCodi: CARDEDEU,
            font: `${FONT}-esbarjo`,
            fontId: `esbarjo-${id}-${data}-${slug(hora)}`,
            fontNom: 'Cinema Esbarjo',
            fontUrl: `${url}#${data}-${slug(hora)}`,
          },
        ]
      })
    })
  )
}

// --------------------------------------------------------------------------
// Programes en PDF, enllaçats a la portada.

const AMB_PROGRAMA = ['montmelo', 'vallromanes', 'llagosta']
const DIES_PROGRAMA = 120

async function baixaProgrames(avui: string): Promise<Acte[]> {
  const fitxes: Acte[] = []
  for (const nom of AMB_PROGRAMA) {
    const { codi, nom: poble, base } = AMB_DIBA[nom]!
    await intenta(`programes (${poble})`, async () => {
      const html = await baixaText(`${base}/`, NAVEGADOR)
      const pdfs = [...html.matchAll(/href="([^"]+\.pdf)"/gi)]
        .map(([, cami = '']) => new URL(cami, base).href)
        .filter((url) => /agenda|programa/i.test(url.split('/').at(-1)!))
      for (const pdf of new Set(pdfs)) {
        const res = await fetchAmbReintents(pdf, 3, { ...NAVEGADOR, method: 'HEAD' })
        const penjat = res.headers.get('last-modified')
        if (!res.ok || !penjat) continue
        const dia = new Date(penjat).toISOString().slice(0, 10)
        if (suma(dia, DIES_PROGRAMA) < avui) continue
        fitxes.push(
          perLlegir({
            titol: `Programa de ${poble}`,
            dataInici: dia,
            dataFi: suma(dia, DIES_PROGRAMA),
            font: `${FONT}-programes`,
            fontId: `programa-${codi}-${slug(pdf.split('/').at(-1)!)}`,
            fontNom: nomAjuntament(poble),
            fontUrl: `${base}/`,
            cartell: pdf,
            text: null,
          })
        )
      }
    })
  }
  return fitxes
}

// --------------------------------------------------------------------------
// Parcs de la Diputació de Barcelona

const PARCS = 'https://parcs.diba.cat'

async function baixaParcs(): Promise<Acte[]> {
  const html = await baixaText(`${PARCS}/ca/web/agenda`, NAVEGADOR)
  const trossos = html.split('<div class="titol-activitat">').slice(1)
  if (!trossos.length) throw new Error('cap activitat (ha canviat la pàgina?)')
  return directesOFitxes(
    trossos.flatMap((tros): Acte[] => {
      const [, cami = '', titol = ''] = /href="([^"]+)">([\s\S]*?)<\/a>/.exec(tros) ?? []
      const camp = (nom: string) =>
        new RegExp(`<div class="${nom} [^"]*">([\\s\\S]*?)</div>`).exec(tros)?.[1] ?? ''
      // «Pàrquing Les Ferreres <br> Montseny<br>».
      const llocs = camp('lloc')
        .split(/<br\s*\/?>/)
        .map(textPla)
        .filter(Boolean)
      const municipiCodi = municipiVallesOriental(llocs.at(-1) ?? '')
      const dates = [...camp('data').matchAll(/(\d\d)\/(\d\d)\/(\d{4})/g)].map(
        ([, d, m, a]) => `${a}-${m}-${d}`
      )
      const [dataInici, dataFi = dataInici] = dates
      if (!municipiCodi || !dataInici || !dataFi) return []
      const horari = horariEnCatala(textPla(camp('horari')))
      return [
        {
          titol: textPla(titol),
          dataInici,
          dataFi,
          horaInici: horari?.horaInici ?? null,
          horaFi: horari?.horaFi ?? null,
          lloc: (llocs.length > 1 && llocs[0]) || null,
          municipiCodi,
          font: `${FONT}-parcs`,
          fontId: `parcs-${cami.split('/').at(-1)}-${dataInici}`,
          fontNom: 'Parcs Naturals (Diputació de Barcelona)',
          fontUrl: new URL(cami, PARCS).href,
          text: textNet(tros.slice(0, tros.indexOf('</article>'))),
        },
      ]
    })
  )
}

// --------------------------------------------------------------------------
// Notícies: només dels pobles que tenen poca agenda. Els altres ja hi posen tots els actes.

const web = (codi: string, fontNom: string, baixa: WebNoticies['baixa']): WebNoticies => ({
  codi,
  fontNom,
  baixa,
})

const AMB_NOTICIES = [
  ...['aiguafreda', 'ametlla', 'figaro', 'fogars', 'llica-vall', 'llinars', 'montmelo'],
  ...['montornes', 'montseny', 'sant-esteve', 'sant-fost', 'sant-pere', 'sm-martorelles'],
  ...['vallgorguina', 'vallromanes', 'vilalba'],
]

// Notes de govern i cròniques del que ja s'ha fet.
const NO_NOTICIA =
  /^(ple |comissi[oó] de govern|aprovaci[oó]|selecci[oó] de personal|proc[eé]s selectiu|resultats? )|\b(ajuts?|beques|licitaci[oó]|contractaci[oó]|ordenan[cç]a|ordenances|pressupost|plens?|borsa de treball|DNI)\b|\bobres\b/i

const noticies = async (webs: WebNoticies[], font: string, avui: string) =>
  (await baixaNoticies(webs, font, avui))
    // Sant Fost escriu els titulars amb lletres decoratives («𝗙𝗲𝘀𝘁𝗮»).
    .map((n) => ({ ...n, titol: n.titol.normalize('NFKC') }))
    .filter(
      // «Agenda de gener» no és un acte, però porta el cartell del mes.
      (n) =>
        (esActe(n) || /^l?['’]?agenda /i.test(n.titol)) &&
        !TRAMITS.test(n.titol) &&
        !NO_NOTICIA.test(n.titol)
    )

// --------------------------------------------------------------------------

// El nom de la sala a ciclegaudi.cat, el municipi i el recinte. Martorelles hi surt, però sense sessions.
const SALES_GAUDI: [sala: string, municipiCodi: string, lloc: string][] = [
  ['bigues-i-riells-del-fai', BIGUES, 'Teatre Auditori Polivalent'],
  ['caldes-de-montbui', CALDES, 'Centre, Ateneu Democràtic i Progressista'],
  ['cinema-esbarjo-cardedeu', CARDEDEU, 'Cinema Esbarjo'],
  ['granollers', GRANOLLERS, 'Cinema Edison'],
  ['gualba', '080977', 'Sala Gorg Negre'],
  ['parets-del-valles', '081593', 'Teatre Can Rajoler'],
  ['santa-eulalia-de-roncana', '082482', 'Centre Cultural La Fàbrica'],
  ['vilanova-del-valles', '089024', 'Teatre Auditori del Centre Cultural'],
]

const deLaDiputacio = async (conjunt: 'turisme' | 'biblioteques', font: string, avui: string) =>
  directesOFitxes(
    await baixaDadesDiba({ conjunt, font, avui, municipis: MUNICIPIS_VALLES_ORIENTAL })
  )

export const VALLES_ORIENTAL: Comarca = {
  codi: CODI,
  fonts: [
    ...Object.entries(AMB_DIBA).map(([nom, m]): Comarca['fonts'][number] => [
      nom,
      nom === 'santa-eulalia'
        ? baixaSantaEulalia
        : async () => directesOFitxes(await baixaWebDiba(m, `${FONT}-${nom}`, m.cami)),
    ]),
    ['granollers', baixaGranollers],
    ['mollet', baixaMollet],
    ['sant-celoni', baixaSantCeloni],
    ['bigues', baixaBigues],
    ['esbarjo', baixaEsbarjo],
    ['programes', baixaProgrames],
    [
      'noticies',
      (avui) =>
        noticies(
          [
            web('080399', nomAjuntament('Campins'), (des) =>
              entradesWordPress('https://campins.cat', 'posts', des)
            ),
            web('082763', nomAjuntament('Tagamanent'), (des) =>
              entradesWordPress('https://tagamanent.cat', 'posts', des)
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
          AMB_NOTICIES.map((nom) => AMB_DIBA[nom]!).map(({ codi, nom, base }) =>
            web(codi, nomAjuntament(nom), () => noticiesRss(`${base}/rss/11/0/`))
          ),
          `${FONT}-noticies-portatil`,
          avui
        ),
    ],
    ['parcs', baixaParcs],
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
            municipiDe: municipiVallesOriental,
          })
        ),
    ],
    [
      'gaudi',
      async () =>
        (
          await Promise.all(
            SALES_GAUDI.map(async ([sala, municipiCodi, lloc]) =>
              // La mateixa pel·lícula es pot fer el mateix dia a dues sales.
              (await baixaCicleGaudi({ sala, font: `${FONT}-gaudi`, municipiCodi, lloc })).map(
                (a) => ({ ...a, fontId: `${a.fontId}-${municipiCodi}` })
              )
            )
          )
        ).flat(),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiVallesOriental,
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
          municipiDe: municipiVallesOriental,
          edicio: 'barcelona',
          perLlegir: true,
        }),
    ],
  ],
  // Només les que han sortit fa poc.
  parcials: [`${FONT}-noticies`, `${FONT}-noticies-portatil`],
  unActePerFitxa: [...Object.keys(AMB_DIBA), 'mollet', 'sant-celoni', 'bigues'].map(
    (nom) => `${FONT}-${nom}`
  ),
  pobleDe: pobleVallesOriental,
  municipiDe: municipiVallesOriental,
  llocDe: llocVallesOriental,
  enCatala: normalitza,
  // Cada dia n'hi ha uns quants.
  generics:
    'adult angle anys biblioteca carrec cicle cinema club companyia concert conferencia conte conversa dansa espectacle espai familia festa festival fira grup hora infantil itinerari jove lectura llibre mercat museu musica pai pessebre piano presentacio reial ruta sessio sortida taller tarda teatre trobada visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
