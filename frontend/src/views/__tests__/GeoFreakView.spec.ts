import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import ca from '@/i18n/locales/ca.json'
import { useGeofreakStore } from '@/stores/geofreak'
import { useTerritorisStore } from '@/stores/territoris'
import type { ModalitatJoc } from '@/data/geofreak'
import GeoFreakView from '../GeoFreakView.vue'
import { mapa } from './mapaSimulat'

// El que passa entre respondre (tocant un territori o escrivint-ne el nom) i que la
// resposta compti, i entre l'última resposta i els resultats.

vi.mock('@/components/mapa/MapaLeaflet.vue', () => import('./mapaSimulat'))

const i18n = createI18n({ legacy: false, locale: 'ca', messages: { ca } })

const PROVINCIES: [string, string][] = [
  ['08', 'Barcelona'],
  ['17', 'Girona'],
  ['25', 'Lleida'],
  ['43', 'Tarragona'],
]
const codis = PROVINCIES.map(([codi]) => codi)
const nomDe = new Map(PROVINCIES)

let w: VueWrapper
let geofreak: ReturnType<typeof useGeofreakStore>

async function munta() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/jocs/geoderia', component: GeoFreakView },
      { path: '/llocs', component: { render: () => h('div', 'llocs') } },
    ],
  })
  await router.push('/jocs/geoderia')
  w = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router, i18n],
      stubs: {
        PanellFiltres: {
          setup:
            (_, { slots }) =>
            () =>
              h('nav', slots.default?.()),
        },
        ModalResultats: true,
      },
    },
  })
  await flushPromises()
}

// Partida amb les quatre províncies, ja començada.
async function comenca(
  jugadors = [{ nom: '', color: '' }],
  objectius = codis,
  modalitat: ModalitatJoc = 'onEs'
) {
  await munta()
  geofreak.defineixModalitat(modalitat)
  geofreak.defineixNivell(objectius === codis ? 0 : 8)
  geofreak.defineixJugadors(jugadors)
  geofreak.comencaPartida(objectius)
  await flushPromises()
}

async function toca(codi: string) {
  w.findComponent({ name: 'MapaLeaflet' }).vm.$emit('clicJoc', codi, nomDe.get(codi))
  await flushPromises()
}
// «Com es diu...?»: s'escriu el nom i s'envia amb la tecla de retorn.
const comencaEscrivint = (jugadors?: { nom: string; color: string }[], objectius?: string[]) =>
  comenca(jugadors, objectius, 'comEsDiu')
const caixa = () => w.find<HTMLInputElement>('.joc-pregunta input')
async function retorn() {
  await caixa().trigger('keydown', { key: 'Enter' })
  await flushPromises()
}
async function escriu(codi: string) {
  await caixa().setValue(nomDe.get(codi))
  await retorn()
}
async function aterra() {
  mapa.acabaGir()
  await flushPromises()
}
async function prem(text: string) {
  const boto = w.findAll('button').find((b) => b.text().includes(text))!
  await boto.trigger('click')
  await flushPromises()
}

const objectiu = () => geofreak.partida!.objectiu!
const unaAltra = () => codis.find((c) => c !== objectiu())!
const pregunta = () => w.find('nav strong').text()
const anunci = () => w.find('p.joc-sr-only').text()
const girada = () => mapa.giraPeca.mock.lastCall![0]
const opcionsGir = () => mapa.giraPeca.mock.lastCall![1]
const resultats = () => w.findComponent({ name: 'ModalResultats' }).exists()

// La pantalla: cap de les consultes de mida o de tipus es compleix, tret de `compleix`.
function posaPantalla(compleix = '') {
  window.matchMedia = vi.fn<typeof window.matchMedia>().mockImplementation(
    (consulta) =>
      ({
        matches: consulta === compleix,
        addEventListener: vi.fn<MediaQueryList['addEventListener']>(),
        removeEventListener: vi.fn<MediaQueryList['removeEventListener']>(),
      }) as unknown as MediaQueryList
  )
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  setActivePinia(createPinia())
  geofreak = useGeofreakStore()
  useTerritorisStore().arbre = PROVINCIES.map(([codi, nom]) => ({ codi, nom, comarques: [] }))
  mapa.reinicia()
  posaPantalla()
})

describe('GeoFreakView — triar el nivell i el territori', () => {
  // jsdom no implementa scrollIntoView.
  const desplaca = vi.fn<Element['scrollIntoView']>()
  const nivell = (id: number) => w.findAll('.gf-nivell')[id]!.trigger('click')

  beforeEach(async () => {
    desplaca.mockClear()
    Element.prototype.scrollIntoView = desplaca
    await munta()
    await prem('Següent')
    await prem('On és')
    await prem('Següent')
  })

  it('si el nivell demana un territori, el pas s’hi desplaça', async () => {
    await nivell(3)
    expect(desplaca.mock.contexts).toContain(w.find('.gf-contenidor').element)
    desplaca.mockClear()
    await nivell(7)
    expect(desplaca).toHaveBeenCalled()
  })

  it('si no en demana cap, o ja és triat, no es mou', async () => {
    await nivell(0)
    expect(desplaca).not.toHaveBeenCalled()
    await nivell(3)
    desplaca.mockClear()
    await w.find('#gf-contenidor').setValue('17')
    await prem('Enrere')
    await prem('Següent')
    expect(w.find('.gf-contenidor').exists()).toBe(true)
    expect(desplaca).not.toHaveBeenCalled()
  })

  it('en tornar al pas amb el territori per triar, també s’hi desplaça', async () => {
    await nivell(3)
    await prem('Enrere')
    desplaca.mockClear()
    await prem('Següent')
    expect(desplaca).toHaveBeenCalled()
  })
})

describe('GeoFreakView — respondre tocant el mapa', () => {
  it('la resposta compta, i surt la pregunta següent, quan la peça torna al seu lloc', async () => {
    await comenca()
    const [codi, nom] = [objectiu(), nomDe.get(objectiu())!]
    expect(pregunta()).toBe(nom)
    await toca(codi)
    expect(mapa.giraPeca).toHaveBeenCalledTimes(1)
    expect(mapa.giraPeca.mock.lastCall![0]).toBe(codi)
    expect(opcionsGir()).toMatchObject({ nom, encert: true, color: null, ritme: 1 })
    // Enlaire: rellotge parat i la mateixa pregunta.
    expect(geofreak.pausada).toBe(true)
    expect(geofreak.partida!.encertades).toEqual([])
    expect(pregunta()).toBe(nom)

    await aterra()
    expect(geofreak.pausada).toBe(false)
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(pregunta()).not.toBe(nom)
    expect(anunci()).toBe('Correcte!')
  })

  it('en fallar, la peça ensenya el nom del territori tocat i també es diu per text', async () => {
    await comenca()
    const tocada = unaAltra()
    await toca(tocada)
    expect(opcionsGir()).toMatchObject({ nom: nomDe.get(tocada), encert: false })
    expect(geofreak.partida!.errors).toBe(0)
    await aterra()
    expect(geofreak.partida!.errors).toBe(1)
    expect(anunci()).toContain(`Has tocat: ${nomDe.get(tocada)}.`)
  })

  it('l’anunci de la ronda no tapa la peça', async () => {
    await comenca()
    expect(w.find('.joc-anunci').exists()).toBe(true)
    await toca(unaAltra())
    expect(w.find('.joc-anunci').exists()).toBe(false)
  })

  it('si la peça no es pot girar, la resposta compta de seguida', async () => {
    await comenca()
    mapa.giraPeca.mockReturnValueOnce(false)
    const codi = objectiu()
    await toca(codi)
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(geofreak.pausada).toBe(false)
  })

  it('si l’animació falla, la partida no s’encalla', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {})
    await comenca()
    mapa.giraPeca.mockImplementationOnce(() => {
      throw new Error('geometria estranya')
    })
    await toca(unaAltra())
    expect(consola).toHaveBeenCalled()
    expect(geofreak.partida!.errors).toBe(1)
    expect(geofreak.pausada).toBe(false)
    consola.mockRestore()
  })

  it('en multijugador, la peça es pinta del color de qui la conquereix', async () => {
    await comenca([
      { nom: 'Anna', color: '#111111' },
      { nom: 'Biel', color: '#222222' },
    ])
    await toca(objectiu())
    expect(opcionsGir()).toMatchObject({ color: '#111111' })
    await aterra()
    await toca(objectiu())
    expect(opcionsGir()).toMatchObject({ color: '#222222' })
  })

  it('amb molts territoris, la peça va més de pressa', async () => {
    await comenca(
      undefined,
      Array.from({ length: 100 }, (_, i) => `m${i}`)
    )
    await toca(objectiu())
    expect(opcionsGir()).toMatchObject({ ritme: 0.7 })
  })

  it('l’última encertada acaba la partida en aterrar', async () => {
    await comenca(undefined, codis.slice(0, 1))
    await toca(codis[0]!)
    expect(geofreak.fase).toBe('partida')
    await aterra()
    expect(geofreak.fase).toBe('resultats')
  })
})

describe('GeoFreakView — respondre escrivint', () => {
  it('en encertar, gira la peça que es preguntava, i compta quan aterra', async () => {
    await comencaEscrivint()
    const codi = objectiu()
    await escriu(codi)
    expect(girada()).toBe(codi)
    expect(opcionsGir()).toMatchObject({ nom: nomDe.get(codi), encert: true, retard: 0 })
    expect(geofreak.pausada).toBe(true)
    expect(geofreak.partida!.encertades).toEqual([])
    await aterra()
    expect(geofreak.pausada).toBe(false)
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(anunci()).toBe('Correcte!')
  })

  it('en fallar, gira la que s’ha escrit, i la pregunta segueix sent la mateixa', async () => {
    await comencaEscrivint()
    const [pregunta, escrita] = [objectiu(), unaAltra()]
    await escriu(escrita)
    expect(girada()).toBe(escrita)
    expect(opcionsGir()).toMatchObject({ nom: nomDe.get(escrita), encert: false })
    await aterra()
    expect(geofreak.partida!.errors).toBe(1)
    expect(objectiu()).toBe(pregunta)
    // (Qui l'ha escrit ja sap què ha respost.)
    expect(anunci()).not.toContain('Has tocat')
  })

  it('després d’un error es pot tornar a respondre sense esperar que aterri', async () => {
    await comencaEscrivint()
    const pregunta = objectiu()
    await escriu(unaAltra())
    await escriu(pregunta)
    expect(geofreak.partida!.errors).toBe(1)
    expect(girada()).toBe(pregunta)
    await aterra()
    expect(geofreak.partida!.encertades).toEqual([pregunta])
  })

  it('una resposta per a una pregunta que ja ha passat no compta', async () => {
    await comencaEscrivint()
    const pregunta = objectiu()
    await escriu(pregunta)
    await escriu(codis.find((c) => c !== pregunta)!)
    expect(geofreak.partida!.encertades).toEqual([pregunta])
    expect(geofreak.partida!.errors).toBe(0)
    expect(mapa.giraPeca).toHaveBeenCalledTimes(1)
  })

  it('el que s’escriu amb la peça enlaire es conserva si la pregunta és la mateixa, i si no, s’esborra', async () => {
    await comencaEscrivint()
    await escriu(unaAltra())
    await caixa().setValue('gi')
    await aterra()
    expect(caixa().element.value).toBe('gi')

    await escriu(objectiu())
    await caixa().setValue('gi')
    await aterra()
    expect(caixa().element.value).toBe('')
  })

  it('la tecla de retorn, sense res escrit, escurça l’animació', async () => {
    await comencaEscrivint()
    const codi = objectiu()
    await escriu(codi)
    await retorn()
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(mapa.giraPeca).toHaveBeenCalledTimes(1)
  })

  it('amb la pista, les opcions es tanquen i el mapa es reenquadra abans que la peça s’enlairi', async () => {
    await comencaEscrivint()
    const marge = (): number =>
      w.findComponent({ name: 'MapaLeaflet' }).props('modeJoc').marges.dalt
    const sensePista = marge()
    await prem('Pista')
    expect(marge()).toBeGreaterThan(sensePista)
    let enEnlairarSe = NaN
    mapa.giraPeca.mockImplementationOnce(() => {
      enEnlairarSe = marge()
      return true
    })
    await w.find('.joc-opcions button').trigger('mousedown')
    await flushPromises()
    expect(enEnlairarSe).toBe(sensePista)
    expect(w.find('.joc-opcions').exists()).toBe(false)
  })

  it('si la peça no es pot girar, compta de seguida i, si és un error, sacseja la caixa', async () => {
    await comencaEscrivint()
    mapa.giraPeca.mockReturnValueOnce(false)
    await escriu(unaAltra())
    expect(geofreak.partida!.errors).toBe(1)
    expect(geofreak.pausada).toBe(false)
    await vi.waitFor(() => expect(caixa().classes()).toContain('joc-resposta--sacseig'))
  })

  it('tocar el mapa per escurçar-la no treu el focus de la caixa', async () => {
    await comencaEscrivint()
    await escriu(objectiu())
    w.find<HTMLElement>('.leaflet-container').element.focus()
    await aterra()
    expect(document.activeElement).toBe(caixa().element)
  })

  it('en pantalla tàctil, el teclat no surt sol; en respondre s’amaga, i la peça s’hi espera', async () => {
    posaPantalla('(pointer: coarse)')
    await comencaEscrivint()
    expect(document.activeElement).not.toBe(caixa().element)

    caixa().element.focus()
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(700)
    vi.stubGlobal('visualViewport', { height: 400, scale: 1 })
    await escriu(objectiu())
    expect(document.activeElement).not.toBe(caixa().element)
    expect(opcionsGir()).toMatchObject({ retard: 0.3 })
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
})

describe('GeoFreakView — els noms que es poden escriure', () => {
  const comarca = (codi: string, nom: string, municipis: [string, string][] = []) => ({
    codi,
    nom,
    capitals: [],
    municipis: municipis.map(([codiMunicipi, nomMunicipi]) => ({
      codi: codiMunicipi,
      nom: nomMunicipi,
      comarca_codi: codi,
      es_cap_comarca: false,
      vegueria_codi: '01',
      provincia_codi: '08',
    })),
  })
  const MARESME = new Map([
    ['080039', 'Alella'],
    ['082824', 'Tiana'],
  ])
  const COMARQUES = [
    comarca('21', 'Maresme', [...MARESME]),
    comarca('41', 'Vallès Oriental', [['080964', 'Granollers']]),
  ]

  async function comencaDins(nivell: number, contenidor: string, objectius: string[]) {
    useTerritorisStore().arbre = [
      { codi: '08', nom: 'Barcelona', comarques: COMARQUES },
      { codi: '25', nom: 'Lleida', comarques: [comarca('33', 'Segrià')] },
    ]
    await munta()
    geofreak.defineixModalitat('comEsDiu')
    geofreak.defineixNivell(nivell)
    geofreak.defineixContenidor(contenidor)
    geofreak.comencaPartida(objectius)
    await flushPromises()
  }
  const comencaAlMaresme = () => comencaDins(5, '21', [...MARESME.keys()])

  async function llista(text: string) {
    await caixa().setValue(text)
    return w.findAll('.joc-suggeriments button').map((b) => b.text())
  }
  async function envia(text: string) {
    await caixa().setValue(text)
    await retorn()
  }
  // Encerta la pregunta, i retorna quina era.
  async function encerta() {
    const nom = MARESME.get(objectiu())!
    await envia(nom)
    await aterra()
    return nom
  }
  const avis = () => w.find('.joc-avis').text()

  it('la llista els té tots, també els de fora del territori i els ja encertats', async () => {
    await comencaAlMaresme()
    expect(await llista('gra')).toEqual(['Granollers'])
    const encertat = await encerta()
    expect(await llista(encertat)).toEqual([encertat])
  })

  it('un de fora del territori és un error, i es diu per què', async () => {
    await comencaAlMaresme()
    const abans = objectiu()
    await envia('Granollers')
    expect(mapa.giraPeca).not.toHaveBeenCalled()
    expect(geofreak.partida).toMatchObject({ objectiu: abans, errors: 1, encertades: [] })
    expect(avis()).toBe('Granollers · fora del Maresme')
    expect(anunci()).toBe('Incorrecte, torna-ho a provar. Granollers: fora del Maresme.')
  })

  it('jugant a comarques, igual', async () => {
    await comencaDins(3, '08', ['21', '41'])
    await envia('Segrià')
    expect(geofreak.partida!.errors).toBe(1)
    expect(avis()).toBe('Segrià · fora de la província de Barcelona')
  })

  it('un de ja encertat no compta', async () => {
    await comencaAlMaresme()
    const encertat = await encerta()
    const abans = geofreak.partida
    await envia(encertat)
    expect(mapa.giraPeca).toHaveBeenCalledTimes(1)
    expect(geofreak.partida).toEqual(abans)
    expect(avis()).toBe(`${encertat} · ja s'ha encertat`)
  })

  it('la pista, en canvi, només ofereix els que queden al joc', async () => {
    await comencaAlMaresme()
    await prem('Pista')
    const opcions = w.findAll('.joc-opcions button').map((b) => b.text())
    expect(opcions.sort()).toEqual(['Alella', 'Tiana'])
  })
})

describe('GeoFreakView — l’ona final', () => {
  async function completa() {
    await comenca(undefined, codis.slice(0, 1))
    await toca(codis[0]!)
    await aterra()
  }

  it('els resultats surten quan s’acaba l’ona', async () => {
    await completa()
    expect(mapa.onaFinal).toHaveBeenCalledTimes(1)
    expect(resultats()).toBe(false)
    // El HUD de la partida ja no hi és.
    expect(w.findAll('button').some((b) => b.text().includes('Surt'))).toBe(false)
    mapa.saltaOna()
    await flushPromises()
    expect(resultats()).toBe(true)
  })

  it('es pot saltar amb el botó o amb Esc', async () => {
    await completa()
    await prem('Mostra els resultats')
    expect(resultats()).toBe(true)
    w.unmount()

    await completa()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(resultats()).toBe(true)
  })

  it('si no n’hi ha, els resultats surten de seguida', async () => {
    mapa.onaFinal.mockReturnValueOnce(false)
    await completa()
    expect(resultats()).toBe(true)
  })

  it('torna a sortir a la partida següent', async () => {
    await completa()
    await prem('Mostra els resultats')
    w.findComponent({ name: 'ModalResultats' }).vm.$emit('rejuga')
    await flushPromises()
    geofreak.comencaPartida(codis.slice(0, 1))
    await flushPromises()
    await toca(codis[0]!)
    await aterra()
    expect(mapa.onaFinal).toHaveBeenCalledTimes(2)
    expect(resultats()).toBe(false)
  })
})

describe('GeoFreakView — Pista, Passa i Surt amb una peça enlaire', () => {
  it('Passa: si la resposta era bona, no fa passar la pregunta nova', async () => {
    await comenca()
    const passaRonda = vi.spyOn(geofreak, 'passaRonda')
    const codi = objectiu()
    await toca(codi)
    await prem('Passa')
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(passaRonda).not.toHaveBeenCalled()
  })

  it('Passa: si s’ha fallat i la pregunta és la mateixa, la passa', async () => {
    await comenca()
    const abans = objectiu()
    await toca(unaAltra())
    await prem('Passa')
    expect(geofreak.partida!.errors).toBe(1)
    expect(objectiu()).not.toBe(abans)
  })

  it('Pista: el mateix criteri', async () => {
    await comenca()
    await toca(objectiu())
    await prem('Pista')
    expect(geofreak.pista).toBeNull()

    await toca(unaAltra())
    await prem('Pista')
    expect(geofreak.pista).toContain(objectiu())
  })

  it('Surt: primer compta la resposta, i com que ja hi ha progrés, demana confirmació', async () => {
    await comenca()
    const codi = objectiu()
    await toca(codi)
    await prem('Surt')
    expect(geofreak.partida!.encertades).toEqual([codi])
    expect(geofreak.pausada).toBe(true)
    expect(w.find('[role="alertdialog"], [role="dialog"]').exists()).toBe(true)
  })
})
