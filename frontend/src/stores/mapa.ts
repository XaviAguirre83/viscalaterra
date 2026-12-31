import { ref } from 'vue'
import { defineStore } from 'pinia'

// Zoom i centre inicials: Catalunya sencera visible. Exportats perquè el mapa
// construeixi la seva "vista base" (minZoom, centre de retorn) SEMPRE a partir
// d'aquestes constants — mai del zoom/centre persistits al store, que només
// són l'última vista de l'usuari.
export const ZOOM_INICIAL = 8
export const CENTRE_INICIAL: [number, number] = [41.708, 1.738]

export type NivellTerritorial = 'provincies' | 'vegueries' | 'comarques' | 'municipis'

// Configuració del mode joc del mapa (GeoFreak): la capa que es juga, el
// territori contenidor on s'enquadra el mapa (null = tota Catalunya) i els
// codis de les features jugables (null = totes les de la capa).
export interface ModeJocMapa {
  nivell: NivellTerritorial
  contenidor: { nivell: NivellTerritorial; codi: string } | null
  codisPermesos: string[] | null
  // Demarcacions ja encertades: pintades permanentment i excloses del joc
  // (ni hover ni clic).
  codisEncertats: string[]
  // Mode conquesta (multijugador): codi → color del jugador que l'ha
  // encertada. null o absent = pintar amb el color de tema del territori.
  colorsEncertats: Record<string, string> | null
  // Demarcació il·luminada com a pregunta («Com es diu...?»). A «On és...?»
  // és sempre null: l'objectiu és secret.
  codiObjectiu: string | null
  // Pista activa a «On és...?»: els 4 candidats (objectiu + 3 distractors).
  // Quan és informat, només aquests responen al hover/clic; la resta s'atenua.
  codisPista: string[] | null
  // false = el jugador no respon clicant el mapa («Com es diu...?» escriu):
  // les features no reaccionen ni al hover ni al clic.
  interactiu: boolean
  // Revisió del mapa en acabar: els noms de totes les encertades, fixos sobre
  // el mapa (sense solapar-se). Absent o false = només en hover o en tocar-les.
  nomsFixos?: boolean
  // Segona línia de l'etiqueta d'una encertada, per codi (p. ex. la capital a
  // Comarques i capitals). Absent o null = només el nom.
  detallsEtiqueta?: Record<string, string> | null
  // Franges del viewport (px) que el HUD de la partida tapa a dalt, a baix i
  // a l'esquerra: el territori de joc s'enquadra a l'espai que queda lliure,
  // perquè cap tros quedi sota els marcadors. null o absent = tot el viewport.
  marges?: { dalt: number; baix: number; esquerra: number } | null
}

export const useMapaStore = defineStore('mapa', () => {
  const zoom = ref(ZOOM_INICIAL)
  const centre = ref<[number, number]>(CENTRE_INICIAL)

  // Capes de delimitació que l'usuari vol veure (combinació LLIURE): l'ull de
  // cada rètol del panell. Per defecte, només províncies. NOMÉS controla el
  // dibuix de línies — la interactivitat la mana nivellSeleccio. Per saber si
  // una capa es dibuixa, esVisible(): la del nivell triat es veu sempre.
  const capesVisibles = ref<Set<NivellTerritorial>>(new Set<NivellTerritorial>(['provincies']))

  // Nivell de selecció al mapa (hover/clic): exactament UN dels quatre, triat
  // als rètols del panell info-territori (comportament radio).
  const nivellSeleccio = ref<NivellTerritorial>('provincies')

  // En mòbil, el panell info-territori es pot plegar per deixar més mapa. És al
  // store perquè es mantingui en canviar de secció; en desktop no té efecte.
  const panellPlegat = ref(false)

  function esVisible(nivell: NivellTerritorial): boolean {
    return nivell === nivellSeleccio.value || capesVisibles.value.has(nivell)
  }

  function alternaCapa(nivell: NivellTerritorial) {
    // Les línies del nivell triat no es poden amagar.
    if (nivell === nivellSeleccio.value) return
    // Es reassigna el Set (nova identitat) perquè els watchers reaccionin.
    const nou = new Set(capesVisibles.value)
    if (nou.has(nivell)) nou.delete(nivell)
    else nou.add(nivell)
    capesVisibles.value = nou
  }

  function defineixNivellSeleccio(nivell: NivellTerritorial) {
    nivellSeleccio.value = nivell
  }

  function actualitzaZoom(nouZoom: number) {
    zoom.value = nouZoom
  }

  function actualitzaCentre(lat: number, lng: number) {
    centre.value = [lat, lng]
  }

  function volaA(lat: number, lng: number, nouZoom?: number) {
    centre.value = [lat, lng]
    if (nouZoom !== undefined) zoom.value = nouZoom
  }

  return {
    zoom,
    centre,
    capesVisibles,
    nivellSeleccio,
    panellPlegat,
    esVisible,
    alternaCapa,
    defineixNivellSeleccio,
    actualitzaZoom,
    actualitzaCentre,
    volaA,
  }
})
