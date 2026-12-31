// Les fonts de l'agenda de la Garrotxa, per a la recollida en la taula intermèdia (agenda-recull.ts):
//
//  - Olot Cultura: la més completa. La llista porta el tipus d'acte, el dia, l'hora i el lloc.
//  - Ajuntament d'Olot: repeteix els d'Olot Cultura i hi afegeix esports, barris i entitats.
//  - Oh! Garrotxa (Turisme Garrotxa): actes de tota la comarca i de tot l'any. La llista arriba amb una
//    petició a admin-ajax.php. El que porta el dia i l'hora («31/12/2026 - 12:00») va directe; la
//    resta, per llegir: el programa és al text.
//  - Visit Santa Pau: The Events Calendar.
//  - Can Trona, de la Vall d'en Bas: els tallers, a la seva web d'entrades (Koobin).
//  - Parc Natural de la Zona Volcànica: xerrades i cursos.
//  - Biblioteca de Besalú: una pàgina per mes.
//  - Notícies dels altres vint ajuntaments: tots tenen la web de la Diputació de Girona, on l'agenda i
//    les notícies surten juntes al canal RSS. El programa sol ser al cartell.
//  - Generalitat, femturisme i Surt de Casa.
//
// El servidor de staging no arriba a femturisme (403): aquesta font i Surt de Casa, que és molt lenta,
// les baixa l'ordinador de l'usuari (recull.sh).

import type { Acte } from './acte'
import { baixaFemturisme, baixaSurtdecasa } from './agenda-agregadors'
import { esActe, espera, limitaRepetits, normalitza, slug } from './agenda-comu'
import {
  baixaFitxa,
  baixaGeneralitat,
  baixaText,
  baixaTribe,
  NAVEGADOR,
  nomAjuntament,
  textNet,
  textPla,
} from './agenda-connectors'
import { filtreDeFitxes } from './agenda-directes'
import {
  baixaNoticies,
  noticiesRss,
  TRAMITS,
  type Entrada,
  type WebNoticies,
} from './agenda-fitxes'
import type { Comarca } from './agenda-recull'
import { classificaAgenda } from './classifica-agenda'
import { MESOS, horariDinsText, horariEnCatala } from './dates-catala'
import { horaDe, type Hores } from './hores'
import { llocGarrotxa, municipiGarrotxa, nomGarrotxa, pobleGarrotxa } from './pobles-garrotxa'

const CODI = 'garrotxa'
const FONT = `agenda-${CODI}`
const OLOT = '171143'
const BESALU = '170195'
const SANTA_PAU = '171848'
const VALL_BAS = '172076'

// Serveis, i les rutes de cada divendres de l'Associació Contra el Càncer, que duren anys. La campanya
// «Comprar a Santa Pau té premi» és de comerç.
const SERVEIS =
  /^rutes saludables\b|\bte premi\b|^colonies\b|^(pre)?inscripcio|^canvi d.?horari|\btancat\b/

const { directesOFitxes } = filtreDeFitxes({ serveis: SERVEIS, municipiDe: municipiGarrotxa })

const SENSE_HORA: Hores = { horaInici: null, horaFi: null }

// «de 17.45 h a 21 h», «a les 10 del matí», «A partir de les 10h». «Tot el dia» i «diversos horaris» no
// en diuen cap.
function hores(text: string): Hores {
  const net = text.trim().replace(/(\d) del matí/i, '$1 h')
  const horari = horariEnCatala(net) ?? horariDinsText(net)
  return horari ? { horaInici: horari.horaInici, horaFi: horari.horaFi } : SENSE_HORA
}

// --------------------------------------------------------------------------
// Olot: Olot Cultura i l'Ajuntament diuen de quin tipus és cada acte, però el títol sol ser només el de
// l'obra («Acorar»).

const TIPUS: [RegExp, string][] = [
  [/exposicions/, 'Exposició'],
  [/teatre/, 'Teatre'],
  [/circ/, 'Circ'],
  [/dansa/, 'Dansa'],
  [/cinema/, 'Cinema'],
  [/musica/, 'Concert'],
  [/xerrades/, 'Xerrada'],
]

function ambTipus(titol: string, categoria: string, subtitol = ''): string {
  // «Garrotxinàrius», amb «Taller de dansa amb…» a sota.
  if (/^taller\b/i.test(subtitol)) return `${titol}: ${subtitol}`
  const cat = normalitza(categoria)
  const tipus = TIPUS.find(([patro]) => patro.test(cat))?.[1]
  if (!tipus) return titol
  if (tipus === 'Exposició') return /exposici/i.test(titol) ? titol : `Exposició: ${titol}`
  return classificaAgenda(titol).length ? titol : `${tipus}: ${titol}`
}

// «Olot» no diu on es fa.
const llocOlot = (lloc: string) =>
  lloc && lloc !== 'Olot' ? lloc.replace(/^Esglèsia/, 'Església') : null

// Un festival amb «diversos horaris» hi té un acte per dia, amb el mateix títol: se'n fa una sola fitxa.
function ajuntaDies(actes: Acte[]): Acte[] {
  const perTitol = new Map<string, Acte>()
  const resultats: Acte[] = []
  for (const a of actes) {
    const abans = a.horaInici || a.dataFi > a.dataInici ? undefined : perTitol.get(a.titol)
    if (abans) {
      if (a.dataInici < abans.dataInici) abans.dataInici = a.dataInici
      if (a.dataFi > abans.dataFi) {
        // Quan passa el primer dia, la fitxa ha de continuar sent la mateixa: val la de l'últim.
        abans.dataFi = a.dataFi
        abans.fontId = a.fontId
        abans.fontUrl = a.fontUrl
      }
      continue
    }
    if (!a.horaInici) perTitol.set(a.titol, a)
    resultats.push(a)
  }
  return resultats
}

const OLOT_CULTURA = 'https://www.olotcultura.cat/agenda'
const MAX_PAGINES = 20

const diaMes = (dia: string, mes: string, any: string) =>
  `${any}-${String(MESOS.split(' ').indexOf(normalitza(mes)) + 1).padStart(2, '0')}-${dia.padStart(2, '0')}`

// «Diumenge 3 de gener de 2027, de 17.45 h a 21 h», «15 de gener - 16 de febrer de 2027», «29 d'agost de
// 2026 - 10 de gener de 2027». A les fitxes de l'Ajuntament, «Del 9 de gener de 2027 al 19 de febrer de
// 2027».
function quanOlot(text: string) {
  const dies = [
    ...text.matchAll(/(\d{1,2}) (?:de |d['’])(\p{L}+)(?: de (\d{4}))?(?=,| - | al |$)/gu),
  ].map(([, dia = '', mes = '', any]) => ({ dia, mes, any }))
  const [primer, ultim] = [dies[0], dies.at(-1)]
  if (!primer || !ultim?.any) return null
  const dataInici = diaMes(primer.dia, primer.mes, primer.any ?? ultim.any)
  const dataFi = diaMes(ultim.dia, ultim.mes, ultim.any)
  if (dataFi < dataInici || `${dataInici}${dataFi}`.includes('-00-')) return null
  return {
    dataInici,
    dataFi,
    ...(dataInici === dataFi ? hores(text.split(/\d{4}, /)[1] ?? '') : SENSE_HORA),
  }
}

async function baixaOlotCultura(): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (let pagina = 1; pagina <= MAX_PAGINES; pagina++) {
    const html = await baixaText(`${OLOT_CULTURA}/page/${pagina}/`, NAVEGADOR)
    const targetes = html.split('<div class="eventFlex">').slice(1)
    if (!targetes.length && pagina === 1) throw new Error('la llista ha canviat')
    if (!targetes.length) break // la de després de l'última
    for (const targeta of targetes) {
      const camp = (patro: RegExp) => textPla(patro.exec(targeta)?.[1] ?? '')
      const url = /href="(https:\/\/www\.olotcultura\.cat\/agenda\/acte\/[^"]+)"/.exec(targeta)?.[1]
      const nom = camp(/<h3[^>]*>([\s\S]*?)<\/h3>/)
      const [quan = '', lloc = ''] = (
        /<h4 style="[^"]*font-size:20px;">([\s\S]*?)<\/h4>/.exec(targeta)?.[1] ?? ''
      )
        .split(/<br ?\/?>/)
        .map(textPla)
      const dates = quanOlot(quan)
      if (!url || !nom || !dates) {
        console.warn(`  · Olot Cultura, data no reconeguda: «${quan}» (${nom})`)
        continue
      }
      actes.set(url, {
        titol: ambTipus(
          nom,
          camp(/ activitat ">([\s\S]*?)<\/div>/),
          camp(/<h4 style="line-height[^>]*>([\s\S]*?)<\/h4>/)
        ),
        ...dates,
        lloc: llocOlot(lloc),
        municipiCodi: OLOT,
        font: `${FONT}-olot-cultura`,
        fontId: `oc-${slug(decodeURIComponent(url.split('/acte/')[1]!))}`,
        fontNom: 'Olot Cultura',
        fontUrl: url,
        cartell: /<img src="([^"]+)"/.exec(targeta)?.[1],
      })
    }
  }
  return directesOFitxes(ajuntaDies([...actes.values()]))
}

const WEB_OLOT = 'https://www.olot.cat'

const isoCurt = (dia: string) => {
  const [d = '', m = '', any = ''] = dia.split('/')
  return `${any}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
}

const acteOlot = (
  a: Pick<Acte, 'dataInici' | 'dataFi' | 'cartell'> & {
    nom: string
    categoria: string
    horari: string
    lloc: string
    cami: string
  }
): Acte => ({
  titol: ambTipus(a.nom, a.categoria),
  dataInici: a.dataInici,
  dataFi: a.dataFi,
  ...(a.dataInici === a.dataFi ? hores(a.horari) : SENSE_HORA),
  lloc: llocOlot(a.lloc),
  municipiCodi: OLOT,
  font: `${FONT}-olot`,
  fontId: `olot-${slug(a.cami.split('/').at(-1)!)}`,
  fontNom: nomAjuntament('Olot'),
  fontUrl: `${WEB_OLOT}${a.cami}`,
  cartell: a.cartell,
})

// De vegades una pàgina de la llista dona un error de la web (la 5, el desembre del 2026). El canal RSS
// els porta tots, amb el dia; l'hora i el lloc són a la fitxa.
async function recuperaOlot(actes: Map<string, Acte>): Promise<void> {
  const canal = await baixaText(`${WEB_OLOT}/rss/pl319/rss.xml`, NAVEGADOR)
  for (const [item] of canal.matchAll(/<item>[\s\S]*?<\/item>/g)) {
    const camp = (nom: string) =>
      textPla(
        (new RegExp(`<${nom}>([\\s\\S]*?)</${nom}>`).exec(item)?.[1] ?? '')
          .replace(/<!\[CDATA\[|\]\]>/g, '')
          .replace(/&amp;/g, '&')
      )
    const cami = camp('link')
    const dataInici = camp('ev:startdate').slice(0, 10)
    if (!cami.startsWith('/olot/agenda-d-actes/') || actes.has(cami) || !dataInici) continue
    const html = await baixaFitxa(`${WEB_OLOT}${cami}`)
    if (html === null) continue // ja ho ha dit
    const deLaFitxa = (nom: string) =>
      textPla(
        new RegExp(
          `<p class="label">${nom}</p>\\s*<div class="camp-contingut">([\\s\\S]*?)</div>`
        ).exec(html)?.[1] ?? ''
      )
    const quan = textPla(/<p class="subtitol-data">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '')
    actes.set(
      cami,
      acteOlot({
        nom: camp('title'),
        categoria: camp('category'),
        dataInici,
        dataFi: quanOlot(quan)?.dataFi ?? dataInici,
        horari: deLaFitxa('Horari'),
        lloc: deLaFitxa('Lloc'),
        cami,
        cartell: /<enclosure url="([^"]+)"/.exec(item)?.[1],
      })
    )
  }
}

async function baixaOlot(): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  let ultima = 1
  let trencades = 0
  for (let pagina = 1; pagina <= Math.min(ultima, MAX_PAGINES); pagina++) {
    const html = await baixaText(`${WEB_OLOT}/olot/agenda-d-actes?pg=${pagina}&pl=319`, NAVEGADOR)
    const targetes = html.split('<li class="columna">').slice(1)
    if (pagina === 1) {
      if (!targetes.length) throw new Error('la llista ha canviat')
      ultima = Math.max(1, ...[...html.matchAll(/\?pg=(\d+)&/g)].map(([, n]) => Number(n)))
    }
    if (!targetes.length) {
      console.warn(`  · Olot: la pàgina ${pagina} no es veu; els seus actes surten del canal RSS`)
      trencades++
    }
    for (const targeta of targetes) {
      const [, cami = '', nom = ''] =
        /<a\s+href="([^"]+)"[^>]*class="titol-llista">([\s\S]*?)<\/a>/.exec(targeta) ?? []
      const [quan = '', horari = ''] = [
        ...targeta.matchAll(/<span class="subtitol3_normal">([\s\S]*?)<\/span>/g),
      ].map(([, text = '']) => textPla(text))
      const dies = (quan.match(/\d{1,2}\/\d{1,2}\/\d{4}/g) ?? []).map(isoCurt)
      if (!cami || !dies.length) {
        console.warn(`  · Olot, data no reconeguda: «${quan}» (${textPla(nom)})`)
        continue
      }
      const imatge = /<img src="([^"]+)"/.exec(targeta)?.[1]
      actes.set(
        cami,
        acteOlot({
          nom: textPla(nom),
          categoria: textPla(/<ul>([\s\S]*?)<\/ul>/.exec(targeta)?.[1] ?? ''),
          dataInici: dies[0]!,
          dataFi: dies.at(-1)!,
          horari,
          lloc: textPla(/<p class="texte">([\s\S]*?)<\/p>/.exec(targeta)?.[1] ?? ''),
          cami,
          cartell: imatge && new URL(imatge, WEB_OLOT).href,
        })
      )
    }
  }
  if (trencades) await recuperaOlot(actes)
  return directesOFitxes(ajuntaDies([...actes.values()]))
}

// --------------------------------------------------------------------------
// Oh! Garrotxa. El robots.txt permet expressament admin-ajax.php.

const TURISME = 'https://ohgarrotxa.com'
const PER_PAGINA = 9

const llistaTurisme = async (avui: string, pagina: number): Promise<string> => {
  const resposta = JSON.parse(
    await baixaText(`${TURISME}/wp-admin/admin-ajax.php`, {
      method: 'POST',
      headers: { ...NAVEGADOR.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        action: 'veure_mes',
        posts_per_page: String(PER_PAGINA),
        post_type: 'agenda',
        page: String(pagina),
        order: 'ASC',
        orderby: 'meta_value',
        meta_key: 'info_data_inici',
        'template-part': 'content-agenda',
        where_agenda: 'true',
        has_data_inici: avui.replace(/-/g, ''),
        has_data_fi: 'false',
      }).toString(),
    })
  ) as { success: boolean; data?: { html?: string } }
  if (!resposta.success) throw new Error('la llista no respon')
  return resposta.data?.html ?? ''
}

async function baixaTurisme(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (let pagina = 1; pagina <= MAX_PAGINES; pagina++) {
    const targetes = (await llistaTurisme(avui, pagina)).split('<div class="news-main">').slice(1)
    if (!targetes.length && pagina === 1) throw new Error('la llista ha canviat')
    for (const targeta of targetes) {
      const url = /href="(https:\/\/ohgarrotxa\.com\/agenda\/[^"]+)"/.exec(targeta)?.[1]
      const titol = textPla(/<h2>([\s\S]*?)<\/h2>/.exec(targeta)?.[1] ?? '')
      const dies = (textPla(targeta).match(/\d\d\/\d\d\/\d{4}/g) ?? []).map(isoCurt)
      if (!url || !titol || !dies.length) {
        console.warn(`  · Oh! Garrotxa, fitxa sense data: ${url} (${titol})`)
        continue
      }
      actes.set(url, {
        titol,
        dataInici: dies[0]!,
        dataFi: dies.at(-1)!,
        ...SENSE_HORA,
        lloc: null,
        // El text de l'enllaç sovint és el recinte; el municipi és a l'adreça («/municipi/la-vall-den-bas/»).
        municipiCodi: municipiGarrotxa(
          (/href="[^"]*\/municipi\/([^"/]+)/.exec(targeta)?.[1] ?? '').replace(/-/g, ' ')
        ),
        font: `${FONT}-turisme`,
        fontId: `oh-${slug(url.split('/agenda/')[1]!)}`,
        fontNom: 'Turisme Garrotxa',
        fontUrl: url,
        cartell: /<img[^>]* src="([^"]+)"/.exec(targeta)?.[1],
      })
    }
    if (targetes.length < PER_PAGINA) break
  }
  const resultats: Acte[] = []
  for (const acte of actes.values()) {
    const html = await baixaFitxa(acte.fontUrl)
    if (html === null) continue // ja ho ha dit
    const cos = /<div class="trans-inner-cnt[\s\S]*?(?=<h2>Compartir)/.exec(html)?.[0]
    if (!cos) {
      // La fitxa que han tret porta a la llista de l'agenda.
      console.warn(`  · Oh! Garrotxa, la fitxa no hi és: ${acte.fontUrl}`)
      continue
    }
    const info = cos.slice(cos.indexOf('<div class="info-details">'))
    const lloc = textPla(/class="loc-ico"><\/span>\s*<p>([\s\S]*?)<\/p>/.exec(info)?.[1] ?? '')
    const hora = horaDe(/\d\d\/\d\d\/\d{4} - (\d\d:\d\d)/.exec(textPla(info))?.[1])
    resultats.push({
      ...acte,
      horaInici: acte.dataInici === acte.dataFi && hora !== '00:00' ? hora : null,
      lloc: lloc.replace(/,$/, '') || null,
      text: textNet(cos),
    })
  }
  if (actes.size && !resultats.length) throw new Error('la fitxa ha canviat')
  return directesOFitxes(resultats)
}

// --------------------------------------------------------------------------
// Can Trona (Koobin)

const CAN_TRONA = 'https://cantrona.koobin.cat'

async function baixaCanTrona(): Promise<Acte[]> {
  const html = await baixaText(`${CAN_TRONA}/`, NAVEGADOR)
  if (!html.includes('koobin')) throw new Error('la web ha canviat')
  const actes = new Map<string, Acte>()
  for (const targeta of html.split('<div class="gContingut">').slice(1)) {
    const camp = (classe: string) =>
      textPla(new RegExp(`<span class="${classe}">([\\s\\S]*?)</span>`).exec(targeta)?.[1] ?? '')
    const [, dia, hora = ''] = /(\d\d\/\d\d\/\d{4})(?: (\d\d\.\d\d) h)?/.exec(camp('dataE')) ?? []
    const url = /href="(https:\/\/cantrona\.koobin\.cat\/ca\/[^"]+)"/.exec(targeta)?.[1]
    if (!dia || !url) continue
    actes.set(url, {
      titol: camp('gTitSpan'),
      dataInici: isoCurt(dia),
      dataFi: isoCurt(dia),
      horaInici: horaDe(hora.replace('.', ':')),
      horaFi: null,
      lloc: camp('nomEspai') || 'Can Trona',
      municipiCodi: VALL_BAS,
      font: `${FONT}-can-trona`,
      fontId: `trona-${slug(url.split('/ca/')[1]!)}`,
      fontNom: 'Can Trona',
      fontUrl: url,
    })
  }
  return directesOFitxes([...actes.values()])
}

// --------------------------------------------------------------------------
// Parc Natural

const PARCS = 'https://parcsnaturals.gencat.cat'

async function baixaParc(): Promise<Acte[]> {
  const html = await baixaText(
    `${PARCS}/ca/xarxa-de-parcs/garrotxa/gaudeix-del-parc/agenda-activitats/`,
    NAVEGADOR
  )
  if (!html.includes("S'han trobat") && !html.includes('S&#39;han trobat'))
    throw new Error('la llista ha canviat')
  const actes = html
    .split('<div class="destacat_agenda">')
    .slice(1)
    .flatMap((targeta): Acte[] => {
      const [, cami = '', titol = ''] =
        /<a\s+href="(\/ca\/detalls\/Activitat_Agenda\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(targeta) ??
        []
      const recinte = /<p class="recinte">([\s\S]*?)<\/p>\s*<p>([\s\S]*?)<\/p>/.exec(targeta)
      const quan = textPla(recinte?.[1] ?? '')
      const dies = [...quan.matchAll(/(\d\d)\.(\d\d)\.(\d{4})/g)].map(
        ([, d, m, a]) => `${a}-${m}-${d}`
      )
      if (!cami || !dies.length) return []
      const [dataInici, dataFi] = [dies[0]!, dies.at(-1)!]
      // «Espai Cràter - Olot».
      const [, lloc = '', poble = ''] = /^(.+) - ([^-]+)$/.exec(textPla(recinte?.[2] ?? '')) ?? []
      return [
        {
          titol: textPla(titol),
          dataInici,
          dataFi,
          ...(dataInici === dataFi
            ? hores(quan.split(/\d{4} - (?=\d+[.:\dh ]*$)/)[1] ?? '')
            : SENSE_HORA),
          lloc: lloc.replace(/\.$/, '') || null,
          municipiCodi:
            municipiGarrotxa(poble) ?? municipiGarrotxa(/\(([^)]+)\)/.exec(poble)?.[1] ?? ''),
          font: `${FONT}-parc`,
          fontId: `parc-${slug(cami.split('/').at(-1)!)}`,
          fontNom: 'Parc Natural de la Zona Volcànica de la Garrotxa',
          fontUrl: `${PARCS}${cami}`,
        },
      ]
    })
  return directesOFitxes(actes)
}

// --------------------------------------------------------------------------
// Biblioteca de Besalú: el dia és a l'enllaç i els actes, a l'etiqueta que en surt.

const BIBLIOTECA = 'https://www.bibgirona.cat/biblioteca/besalu-ramon-vidal/agenda'
const MESOS_BIBLIOTECA = 6

async function baixaBiblioteca(avui: string): Promise<Acte[]> {
  const actes = new Map<string, Acte>()
  for (let i = 0; i < MESOS_BIBLIOTECA; i++) {
    const mes = new Date(Date.UTC(Number(avui.slice(0, 4)), Number(avui.slice(5, 7)) - 1 + i, 1))
      .toISOString()
      .slice(0, 10)
    const html = await baixaText(`${BIBLIOTECA}?month=${mes}&visit=`, NAVEGADOR)
    if (!html.includes('Properes activitats del mes')) throw new Error('el calendari ha canviat')
    for (const [, dia = '', etiqueta = ''] of html.matchAll(
      /<a class="active_days"\s+href="[^"]*\?day=(\d{4}-\d\d-\d\d)[^"]*">[\s\S]*?data-original-title="([^"]*)"/g
    )) {
      const contingut = etiqueta
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;|&#39;/g, '"')
      for (const acte of contingut.split('<div class="agenda-item">').slice(1)) {
        const camp = (classe: string) =>
          textPla(new RegExp(`class="${classe}">([\\s\\S]*?)</div>`).exec(acte)?.[1] ?? '')
        const titol = camp('agenda_title')
        const hora = horaDe(camp('agenda-time').replace(/h$/, '').padStart(5, '0'))
        const id = `${dia}-${slug(titol)}`
        actes.set(id, {
          titol,
          dataInici: dia,
          dataFi: dia,
          horaInici: hora,
          horaFi: null,
          lloc: 'Biblioteca Ramon Vidal',
          municipiCodi: BESALU,
          font: `${FONT}-biblioteca`,
          fontId: `bib-${id}`,
          fontNom: 'Biblioteca Ramon Vidal de Besalú',
          fontUrl: `${BIBLIOTECA}?day=${dia}#${slug(titol)}`,
        })
      }
    }
  }
  return directesOFitxes(limitaRepetits([...actes.values()], avui))
}

// --------------------------------------------------------------------------
// Notícies. Totes les webs de la Diputació són al mateix servidor, que talla si rep moltes peticions
// seguides: cada una espera que acabi l'anterior.

const AMB_GIRONA: Record<string, string> = {
  '170101': 'argelaguer',
  '170195': 'besalu',
  '170216': 'beuda',
  '170464': 'castellfollitdelaroca',
  '170985': 'maia',
  '171058': 'mieres',
  '171096': 'montagut-oix',
  '171334': 'lesplanes',
  '171390': 'lespreses',
  '171498': 'riudaura',
  '171544': 'salesdellierca',
  '171616': 'santfeliudepallerols',
  '171621': 'santferriol',
  '171655': 'santjaumedellierca',
  '171833': 'santaniol',
  '171848': 'santapau',
  '171851': 'santjoanlesfonts',
  '172001': 'tortella',
  '172076': 'vallbas',
  '172082': 'valldebianya',
}
const ESPERA = 1_500

let torn: Promise<unknown> = Promise.resolve()
function enCua<T>(baixa: () => Promise<T>): Promise<T> {
  const resultat = torn.then(baixa).finally(() => espera(ESPERA))
  torn = resultat.catch(() => {})
  return resultat
}

// El canal en porta deu per pàgina: si la més vella encara és d'aquests dies, n'hi pot haver més.
async function noticiesGirona(web: string, des: string): Promise<Entrada[]> {
  const canal = `https://${web}.cat/feed/`
  const primeres = await enCua(() => noticiesRss(canal))
  const [vella] = primeres.map((n) => n.data).sort()
  if (!vella || vella < des) return primeres
  return [...primeres, ...(await enCua(() => noticiesRss(`${canal}?paged=2`)))]
}

const NOTICIES: WebNoticies[] = Object.entries(AMB_GIRONA).map(([codi, web]) => ({
  codi,
  fontNom: nomAjuntament(nomGarrotxa(codi)),
  baixa: (des) => noticiesGirona(web, des),
}))

// --------------------------------------------------------------------------

export const GARROTXA: Comarca = {
  codi: CODI,
  fonts: [
    ['olot-cultura', baixaOlotCultura],
    ['olot', baixaOlot],
    ['turisme', baixaTurisme],
    [
      'santa-pau',
      async (avui) =>
        directesOFitxes(
          await baixaTribe(
            {
              base: 'https://visitsantapau.com',
              font: `${FONT}-santa-pau`,
              fontNom: 'Visit Santa Pau',
              municipi: () => SANTA_PAU,
            },
            avui
          )
        ),
    ],
    ['can-trona', baixaCanTrona],
    ['parc', baixaParc],
    ['biblioteca', baixaBiblioteca],
    [
      'noticies',
      async (avui) =>
        (await baixaNoticies(NOTICIES, `${FONT}-noticies`, avui))
          .filter((n) => esActe(n) && !TRAMITS.test(n.titol))
          // A Sant Jaume de Llierca n'hi ha que només són un cartell.
          .map((n) => ({ ...n, titol: n.titol || 'Notícia sense títol' })),
    ],
    [
      'generalitat',
      async (avui) =>
        directesOFitxes(
          await baixaGeneralitat({
            comarca: CODI,
            font: `${FONT}-generalitat`,
            avui,
            municipiDe: (text) => municipiGarrotxa(text.replace(/-/g, ' ')),
          })
        ),
    ],
    [
      'femturisme',
      async (avui) =>
        directesOFitxes(
          await baixaFemturisme({
            font: `${FONT}-femturisme`,
            avui,
            municipiDe: municipiGarrotxa,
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
          municipiDe: municipiGarrotxa,
          edicio: 'girona',
          perLlegir: true,
        }),
    ],
  ],
  parcials: [`${FONT}-noticies`], // només les que han sortit fa poc
  pobleDe: pobleGarrotxa,
  municipiDe: municipiGarrotxa,
  llocDe: llocGarrotxa,
  // «Els Pastorets d'Olot», «Festa Major de Mieres».
  enCatala: (titol) =>
    normalitza(titol)
      // Dues exposicions del mateix museu parlen de Leonci Quera: que no s'ajuntin.
      .replace('fes-te un quera', 'festequera')
      .replace(/\b(?:(?:al?|del?) |d)?(?:olot|besalu|mieres|santa pau|tortella|riudaura)\b/g, '')
      .trim(),
  generics:
    'actiu alumne anys biblioteca brunet cicle cinema circ club concert conte dansa espectacle exposicio familia familiar festa festival foraste hora inauguracio jordi lectura llibre mostra musica musical nadal presentacio reial sessio taller teatre vermut visita xerrada'.split(
      ' '
    ),
  // Cap de conegut, de moment.
  privats: /(?!)/,
}
