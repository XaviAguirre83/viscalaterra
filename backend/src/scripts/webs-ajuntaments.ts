// Web oficial de cada ajuntament, del registre d'ens locals de la Generalitat
// (Municat): dataset vevv-8fvw de Dades Obertes, «Dades d'ens locals -
// Ajuntaments». El dataset d'Equipaments no porta la web dels ajuntaments; aquest
// sí, la de tots 947. L'usa importa-equipaments.ts per al subtema 'ajuntament', i
// la llista de resultats en fa l'enllaç del nom.
//
// Font oficial: https://analisi.transparenciacatalunya.cat/d/vevv-8fvw

import { fetchAmbReintents } from './xarxa'

const URL_REGISTRE =
  'https://analisi.transparenciacatalunya.cat/resource/vevv-8fvw.json?$select=codi_ens,municipi,web&$limit=5000'

// Corregeix els errors de format del registre: adreces sense «http://» (el
// navegador les prendria per un camí relatiu), «http://http://…» o «hwww.…».
// null si no en queda una adreça http(s) vàlida.
export function normalitzaWeb(web: string | undefined): string | null {
  let w = (web ?? '').trim()
  if (!w) return null
  w = w.replace(/^(?:https?:\/\/)+(?=https?:\/\/)/i, '')
  w = w.replace(/^(https?:\/\/)?hwww\./i, '$1www.')
  if (!/^https?:\/\//i.test(w)) w = `http://${w}`
  try {
    const { protocol } = new URL(w)
    return protocol === 'http:' || protocol === 'https:' ? w : null
  } catch {
    return null
  }
}

// Webs del registre que no funcionen (domini inexistent, 404, 410, 503, accés
// prohibit o sense resposta; comprovat el 13-12-2026), pel codi de municipi.
// `registre` és el que diu el registre, ja normalitzat: la correcció només
// s'aplica mentre hi digui això, i si la Generalitat l'arregla el log avisa que
// sobra. `web` és l'adreça que funciona (la de Wikidata, comprovada), o null si
// no se'n coneix cap: més val un nom sense enllaç que un enllaç mort.
const CORRECCIONS: Record<string, { registre: string; web: string | null }> = {
  '080399': { registre: 'http://www.campins.diba.cat', web: 'https://campins.cat' }, // Campins
  '081846': { registre: 'http://www.ajrubi.cat', web: 'https://rubi.cat' }, // Rubí
  '082362': {
    registre: 'http://www.sntquintidemediona.cat',
    web: 'http://www.santquintimediona.cat/',
  }, // Sant Quintí de Mediona
  '082671': { registre: 'http://www.ajsentmenat.cat', web: 'http://www.sentmenat.cat' }, // Sentmenat
  '170293': {
    registre: 'http://webspobles2.ddgi.cat/boadellailesescaules',
    web: 'http://webspobles.ddgi.cat/sites/boadella_i_les_escaules',
  }, // Boadella i les Escaules
  '170600': { registre: 'http://ca.darnius.cat', web: 'https://darnius.cat' }, // Darnius
  '170887': { registre: 'http://ca.llado.cat', web: 'http://llado.cat/' }, // Lladó
  '171404': { registre: 'http://ca.elportdelaselva.cat', web: 'http://www.elportdelaselva.cat/' }, // el Port de la Selva
  '171609': { registre: 'http://ciutada.guixols.cat', web: 'http://www.guixols.cat/' }, // Sant Feliu de Guíxols
  '250306': { registre: 'http://pontbar.cat', web: 'http://pontbar.ddl.net' }, // el Pont de Bar
  '250313': { registre: 'http://arres.ddl.net', web: 'http://www.arres.cat' }, // Arres
  '251850': { registre: 'http://riberaurgellet.ddl.cat', web: 'http://riberaurgellet.cat' }, // Ribera d'Urgellet
  '430496': { registre: 'http://www.cornudella.altanet.org', web: 'https://cornudella.cat/' }, // Cornudella de Montsant
  '430897': { registre: 'https://www.ajuntamentmontferri.cat', web: 'http://www.montferri.cat' }, // Montferri
  '431021': { registre: 'http://www.pauls.oasi.org', web: 'http://www.pauls.cat' }, // Paüls
  '431135': {
    registre: 'http://elpontdarmentera.com',
    web: 'http://www.pontdarmentera.altanet.org',
  }, // el Pont d'Armentera
  '431397': { registre: 'http://www.stacqueralt.altanet.org', web: 'http://scq.cat' }, // Santa Coloma de Queralt
  // El domini antic redirigeix a una web de publicitat brossa (24-12-2026).
  '251155': { registre: 'https://www.isona.cat', web: 'https://www.isonaiconcadella.cat/' }, // Isona i Conca Dellà
  // Sense cap adreça que funcioni (Wikidata hi té la mateixa, o una de morta):
  '170144': { registre: 'http://ca.lavajol.cat', web: null }, // la Vajol
  '171122': { registre: 'http://webspobles2.ddgi.cat/ogassa', web: null }, // Ogassa
  '171518': { registre: 'http://webspobles2.ddgi.cat/riumors', web: null }, // Riumors
  '171714': { registre: 'http://www.santllorençdelamuga.cat', web: null }, // Sant Llorenç de la Muga
  '172044': { registre: 'http://webspobles2.ddgi.cat/ulla', web: null }, // Ullà
  '251235': { registre: 'http://ajuntament-lladorre.tavascan.net', web: null }, // Lladorre
}

interface RegistreEns {
  codi_ens?: string
  municipi?: string
  web?: string
}

// Baixa el registre i torna codi de municipi → web de l'ajuntament (només els
// que en tenen una de vàlida). El codi_ens fa 10 xifres: les 6 primeres són el
// codi de municipi (el mateix que municipis.codi).
export async function baixaWebsAjuntaments(): Promise<Map<string, string>> {
  const res = await fetchAmbReintents(URL_REGISTRE)
  if (!res.ok) throw new Error(`Error ${res.status} baixant el registre d'ens locals`)
  const registres = (await res.json()) as RegistreEns[]

  const webs = new Map<string, string>()
  let corregides = 0
  for (const r of registres) {
    const codi = (r.codi_ens ?? '').trim().slice(0, 6)
    if (!/^\d{6}$/.test(codi)) continue
    let web = normalitzaWeb(r.web)
    const correccio = CORRECCIONS[codi]
    if (correccio && web === correccio.registre) {
      web = correccio.web
      corregides++
    } else if (correccio) {
      console.log(`  · el registre ja dona una altra web: sobra la correcció — ${r.municipi}`)
    }
    if (web) webs.set(codi, web)
  }
  console.log(
    `  webs d'ajuntament: ${webs.size} de ${registres.length} (${corregides} corregides a mà)`
  )
  return webs
}
