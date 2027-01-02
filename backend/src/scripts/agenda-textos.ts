// El text de les fitxes de l'Agenda, per saber si n'ha canviat cap des que es va llegir
// (agenda-recull.ts). Només compta el de l'acte mateix: els menús, els destacats i els actes
// relacionats canvien cada dia. Les fonts que ja el baixen el posen a `text`; la resta, aquí.

import type { Acte } from './acte'
import { intenta } from './agenda-comu'
import { baixaFitxa, baixaText, textNet } from './agenda-connectors'

// Per l'API de WordPress: número de l'entrada → text. Si no respon, la font es queda sense textos,
// però no perd els actes.
export async function textosWordPress(
  web: string,
  tipus: string,
  ids: (string | number)[]
): Promise<Map<string, string>> {
  const textos = new Map<string, string>()
  await intenta(`textos de ${new URL(web).host}`, async () => {
    for (let i = 0; i < ids.length; i += 50) {
      const include = ids.slice(i, i + 50).join(',')
      const entrades = JSON.parse(
        await baixaText(
          `${web}/wp-json/wp/v2/${tipus}?include=${include}&per_page=50&_fields=id,content`
        )
      ) as { id: number; content: { rendered: string } }[]
      for (const { id, content } of entrades) textos.set(String(id), textNet(content.rendered))
    }
  })
  return textos
}

// On és el text de l'acte a la pàgina, segons la plataforma.
const CONTINGUTS = [
  /<article id="content"[\s\S]*?<\/article>/, // Plone
  /<div id="viewlet-below-content-title"[\s\S]*?(?=<div id="viewlet-below-content-body")/, // Plone, tema de Cambrils
  /<div class="buildmode-full">[\s\S]*?<!-- \/buildmode -->/, // Consell Comarcal de l'Alt Urgell
  /<div id="block-vallboi-bt-content"[\s\S]*?<\/main>/, // vallboi.cat
  /<div class="my-5 leading-normal prose[\s\S]*?<\/main>/, // Turisme Alta Ribagorça
  /<div\s+class="tribe-events-single-event-description[\s\S]*?(?=<div\s+class="tribe-events tribe-common)/, // The Events Calendar
  /<div class="entry-content">[\s\S]*?(?=<div class="nav-posts )/, // Diputació de Girona
  /<div class="mec-single-event-description[\s\S]*?(?=<div class="mec-(?:event-social|events-meta))/, // Modern Events Calendar
  /<div[^>]*id="readspeakerPage"[\s\S]*?<\/main>/, // Diputació de Barcelona, versió nova
  /<div id="cos_info"[\s\S]*?(?=<div id="contingut_fotos"|<\/section>)/, // Diputació de Barcelona, versió vella
  /<div class="detallagenda"[\s\S]*?(?=<div id="ALBUM"|<div id="PEU)/, // agenda.php
  /field--name-field-date-smart[\s\S]*?<\/main>/, // Vilassar de Mar
  /<div class="detalleEvento"[\s\S]*?(?=<div class="ratings-article")/, // Biblioteca Virtual (Diputació de Barcelona)
  /<div id="column-1"[\s\S]*?journal-content-article[\s\S]*?(?=<div class="portlet-boundary)/, // Barcelona és molt més
  /<div class="article container-fluid" id="articleRoot"[\s\S]*?(?=També et pot interessar|<footer|<\/main>)/, // Agenda Cultural de Catalunya: les propostes del final canvien cada vegada
  /<main class="main-content[\s\S]*?(?=<h2 id="prop"|<\/main>)/, // Turisme Maresme
  /<div id="content">\s*<div id="viewlet-above-content-title"[\s\S]*?(?=<div id="viewlet-below-content">)/, // Plone antic (Solsona)
  /<div class="ft-prose[^>]*id="ftDesc"[\s\S]*?(?=També et pot interessar|<\/div>)/, // femturisme
  /<div style="background: #FFF;">\s*<hr \/>[\s\S]*?(?=<div class="[^"]*logos-footer)/, // Vall de Lord
  /<div id="acte" class="containerFlex">[\s\S]*?(?=<div class="actes">)/, // Olot Cultura
  /<h1 class="titol-registre">[\s\S]*?(?=<div class="registre-accions)/, // Ajuntament d'Olot
  /<div class="event-content right col_right">[\s\S]*?(?=<div class="separa">)/, // Ajuntament de Granollers
  /<article class="pd-15m" data-crawling-fpca="activitatAgenda">[\s\S]*?<\/article>/, // Parcs Naturals
  /<article class="node node-agenda[\s\S]*?<\/article>/, // Ajuntament de Barberà
  /<h2 class="titolPrincipal">[\s\S]*?(?=<div class="col_dreta")/, // Ajuntament de Castellar del Vallès
  /<h1 class="documentFirstHeading mb-0">[\s\S]*?<div id="parent-fieldname-text"[\s\S]*?(?=<article class="eventItem|<section|<\/main>)/, // Ajuntament de Sant Quirze del Vallès
  /<div id="content-core">[\s\S]*?(?=<div id="viewlet-below-content">)/, // Altres Plone (L'Apuntador, Sant Fruitós)
]
// Amb més d'una imatge, la Diputació de Barcelona en destaca una a l'atzar cada vegada, amb el nom.
// La llista de sota ja les porta totes.
const DESTACADA = /<div class="first-image">[\s\S]*?(?=<section id="page-images")/
const ALHORA = 2 // pàgines d'una mateixa web: gairebé tots els ajuntaments comparteixen servidor

export async function posaTextos(actes: Acte[]): Promise<Acte[]> {
  const textos = new Map<string, string | null>()
  const perWeb = new Map<string, Set<string>>()
  for (const a of actes) {
    if (!a.cartell || a.text !== undefined) continue
    const { host } = new URL(a.fontUrl)
    perWeb.set(host, (perWeb.get(host) ?? new Set()).add(a.fontUrl))
  }
  await Promise.all(
    [...perWeb].map(async ([host, urls]) => {
      const cua = [...urls]
      let sense = 0
      const treballa = async () => {
        for (let url = cua.shift(); url; url = cua.shift()) {
          const html = await baixaFitxa(url)
          if (html === null) continue // ja ho ha dit
          const tros = CONTINGUTS.map((re) => re.exec(html)?.[0]).find(Boolean)
          if (tros) textos.set(url, textNet(tros.replace(DESTACADA, '')))
          else sense++
        }
      }
      await Promise.all(Array.from({ length: ALHORA }, treballa))
      if (sense) console.warn(`  · ${host}: no s'hi troba el text de ${sense} fitxes`)
    })
  )
  return actes.map((a) => ({ ...a, text: a.text ?? textos.get(a.fontUrl) ?? null }))
}
