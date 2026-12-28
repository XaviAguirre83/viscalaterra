import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type Ref,
  type UnwrapNestedRefs,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type CaixaResposta from '@/components/jocs/CaixaResposta.vue'
import { teclatObert } from '@/components/jocs/teclat'
import type MapaLeaflet from '@/components/mapa/MapaLeaflet.vue'
import { formataTemps, MAX_INTENTS_RONDA, type ResultatRonda } from '@/data/partida'
import type { Dors } from '@/data/peca3d'
import { colorsInicials, jugadorsDelWizard } from '@/data/jugadors'
import type { useMotorJoc } from '@/composables/useMotorJoc'

// Store d'un joc tal com el veu una vista: el motor de partida desembolcallat
// (Pinia desembolcalla els refs del setup store).
export type MotorJocStore = UnwrapNestedRefs<ReturnType<typeof useMotorJoc>>

type Mapa = InstanceType<typeof MapaLeaflet>
type Caixa = InstanceType<typeof CaixaResposta>

export interface OpcionsVistaJoc {
  mapa: Ref<Pick<Mapa, 'giraPeca' | 'acabaGir' | 'onaFinal' | 'saltaOna'> | null>
  // On s'escriu la resposta (null si es respon tocant el mapa).
  caixa: Ref<Pick<Caixa, 'focus' | 'neteja' | 'sacseja' | 'avisa'> | null>
  // El que duu escrit al darrere la peça d'un territori, quan es gira.
  dors: (codi: string) => Dors
  // Per què un nom que s'ha escrit no és al joc («fora del Maresme»), o null si hi és.
  foraDeJoc?: (codi: string) => string | null
  // Torna al wizard (des de Surt o des dels resultats).
  obreConfiguracio: () => void
}

// Amb més territoris que aquests, la peça es gira més de pressa: una partida
// amb tots els municipis són centenars de respostes.
const TERRITORIS_RITME_RAPID = 60

// Quan es respon amb el teclat del mòbil obert, la peça s'enlaira quan ja s'ha
// amagat (s): si no, no es veuria com surt del mapa.
const ESPERA_TECLAT = 0.3

// Peces de la vista comunes als jocs: el cronòmetre que es veu, la pausa
// mentre el mòbil és en horitzontal o es confirma la sortida, l'estat del pas
// «Jugadors» del wizard, les dades del HUD, la resposta (la peça que es gira) i el
// feedback per a lectors de pantalla. Cada vista hi afegeix la pregunta, la pista i
// els passos propis.
export function useVistaJoc(joc: MotorJocStore, opcions: OpcionsVistaJoc) {
  const { mapa, caixa } = opcions
  const { t } = useI18n()
  const router = useRouter()

  // ── Cronòmetre visual ────────────────────────────────────────────────────
  // El store guarda els instants; aquí només es fa el tic-tac. Mentre la
  // partida està pausada no s'actualitza (el rellotge mostrat es congela; el
  // store ja no compta el temps pausat).
  const araMs = ref(Date.now())
  let ticker: ReturnType<typeof setInterval> | null = null

  // Bloqueig en landscape (mateixa media query que l'overlay "Gira el
  // dispositiu" a App.vue): mentre l'app està bloquejada, la partida es pausa.
  const mqLandscape =
    typeof window !== 'undefined'
      ? window.matchMedia('(orientation: landscape) and (max-height: 600px)')
      : null

  // També es pausa mentre es demana confirmació per sortir de la partida…
  const confirmantSortida = ref(false)
  // …i mentre es mostra una resposta (la peça que es gira): mirar l'animació no
  // ha de costar temps.
  const mostrantResposta = ref(false)

  function aplicaPausa() {
    if (mqLandscape?.matches || confirmantSortida.value || mostrantResposta.value) {
      joc.pausa()
      return
    }
    joc.repren()
    // Els instants de referència s'han desplaçat: sense posar-hi també l'hora,
    // el rellotge aniria enrere fins al proper tic.
    araMs.value = Date.now()
  }

  function defineixMostrantResposta(mostrant: boolean) {
    mostrantResposta.value = mostrant
    aplicaPausa()
  }

  // Amplada de pantalla: el HUD canvia de forma (i el mapa hi deixa marges).
  const mqMobil = typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)') : null
  const mqAmple = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1100px)') : null
  const esMobil = ref(mqMobil?.matches ?? false)
  const esAmple = ref(mqAmple?.matches ?? false)
  function actualitzaAmplada() {
    esMobil.value = mqMobil?.matches ?? false
    esAmple.value = mqAmple?.matches ?? false
  }

  onMounted(() => {
    ticker = setInterval(() => {
      if (!joc.pausada) araMs.value = Date.now()
    }, 500)
    mqLandscape?.addEventListener('change', aplicaPausa)
    mqMobil?.addEventListener('change', actualitzaAmplada)
    mqAmple?.addEventListener('change', actualitzaAmplada)
  })
  onUnmounted(() => {
    if (ticker) clearInterval(ticker)
    mqLandscape?.removeEventListener('change', aplicaPausa)
    mqMobil?.removeEventListener('change', actualitzaAmplada)
    mqAmple?.removeEventListener('change', actualitzaAmplada)
  })

  // ── Wizard: pas actual i pas «Jugadors» ──────────────────────────────────
  // L'estat viu aquí perquè es conservi en anar endavant i enrere.
  const pasWizard = ref(1)
  const numJugadors = ref(1)
  const nomsJugadors = ref(['', '', '', ''])
  const colorsJugadors = ref(colorsInicials())

  // Confirma el wizard: fixa els jugadors (nom + color de conquesta) i
  // prepara la partida (el compte enrere arrenca amb la fase 'preparacio').
  function confirmaISomhi(codis: string[]) {
    joc.defineixJugadors(
      jugadorsDelWizard(numJugadors.value, nomsJugadors.value, colorsJugadors.value, (n) =>
        t('partida.jugadorN', { n })
      )
    )
    joc.preparaPartida(codis)
  }

  // ── Dades del HUD ────────────────────────────────────────────────────────

  const cronoText = computed(() => {
    // Multijugador: el rellotge personal del jugador del torn (pausat la resta).
    if (joc.esMultijugador && joc.fase === 'partida') {
      return formataTemps(Math.floor(joc.tempsJugadorMs(joc.tornActual, araMs.value) / 1000))
    }
    const fi = joc.fase === 'partida' ? araMs.value : joc.tempsFiMs
    return formataTemps(Math.max(0, Math.floor((fi - joc.tempsIniciMs) / 1000)))
  })

  // Errors i pistes a la vista: els del jugador del torn (multi) o els de la
  // partida (un sol jugador, que sempre té el torn).
  const errorsMostrats = computed(() =>
    joc.esMultijugador ? (joc.jugadorActual?.errors ?? 0) : (joc.partida?.errors ?? 0)
  )
  const pistesMostrades = computed(() => joc.jugadorActual?.pistes ?? 0)

  // Intents restants de la ronda, com a puntets al HUD (●●● → ●●○ → …).
  // null en multijugador: hi ha una sola oportunitat i no cal comptar-la.
  const intentsRestants = computed(() =>
    joc.esMultijugador ? null : Math.max(0, MAX_INTENTS_RONDA - (joc.partida?.intentsRonda ?? 0))
  )

  // Es pot passar quan hi ha algun altre objectiu a la cua.
  const passaDisponible = computed(() => (joc.partida?.pendents.length ?? 0) > 0)

  // Jugador del torn per a la barra de navegació (null amb un sol jugador).
  const jugadorBarra = computed(() =>
    joc.esMultijugador && joc.jugadorActual
      ? { nom: joc.jugadorActual.nom, color: joc.jugadorActual.color }
      : null
  )

  // "Torn de {nom}" del jugador del torn (null amb un sol jugador).
  const textTorn = computed(() =>
    joc.esMultijugador ? t('partida.torn', { nom: joc.jugadors[joc.tornActual]?.nom ?? '' }) : null
  )

  // Canvia a cada ronda: re-munta la pregunta i llança l'anunci.
  const clauRonda = computed(() => `${joc.tornActual}·${joc.partida?.objectiu ?? ''}`)

  // ── Feedback per a lectors de pantalla (aria-live) ───────────────────────
  // L'encert i l'error es comuniquen també per text, no només per color i
  // animació.
  const anunciResultat = ref('')
  function anunciaA11y(text: string) {
    // Es reassigna a buit primer perquè el lector reanunciï un missatge repetit.
    anunciResultat.value = ''
    void nextTick(() => (anunciResultat.value = text))
  }
  // En un error, també el que la peça ensenya i qui ha respost no sabia: quin
  // territori ha tocat o, si l'ha escrit, el detall.
  function anunciaResultat(resultat: ResultatRonda, { nom, detall }: Dors) {
    if (resultat === 'ignorat') return
    const frases = [t(`partida.a11y.${resultat}`)]
    if (resultat !== 'encert') {
      if (!caixa.value) frases.push(t('partida.a11y.tocat', { nom }))
      else if (detall) frases.push(`${nom}: ${detall}.`)
    }
    anunciaA11y(frases.join(' '))
  }

  // ── Respostes ────────────────────────────────────────────────────────────

  // Escrivint es pot respondre qualsevol nom de Catalunya, i n'hi ha que no fan girar
  // cap peça: el d'un territori ja encertat, que no compta (com en tocar-lo al mapa), i
  // el d'un de fora del joc, que és un error. Es diu amb un avís curt.
  function responSensePeca(codi: string, nom: string): boolean {
    const encertat = joc.partida?.encertades.includes(codi) ?? false
    const detall = encertat ? t('partida.jaEncertat') : opcions.foraDeJoc?.(codi)
    if (!detall) return false
    caixa.value?.avisa({ nom, detall }, !encertat)
    if (encertat) anunciaA11y(`${nom}: ${detall}.`)
    else anunciaResultat(joc.respon(codi), { nom, detall })
    return true
  }

  // Una resposta, tocada al mapa o escrita: la peça d'aquell territori s'aixeca, es
  // gira i ensenya el dors, encertada o no. La resposta compta quan torna al seu lloc:
  // fins llavors la pregunta no canvia i el rellotge és parat.
  async function respon(codi: string, nom: string) {
    if (!segueixLaRonda() || responSensePeca(codi, nom)) return
    const encert = codi === joc.partida?.objectiu
    const dors = opcions.dors(codi)
    const compta = () => {
      defineixMostrantResposta(false)
      anunciaResultat(joc.respon(codi), dors)
      // Si s'ha tocat el mapa per escurçar-la, la caixa n'ha perdut el focus.
      if (document.activeElement?.closest('.leaflet-container')) caixa.value?.focus()
    }
    defineixMostrantResposta(true)
    // En tancar-se les opcions de la pista, el mapa es pot re-enquadrar: ha de ser abans
    // que la peça s'enlairi (en moure's el mapa, aterra).
    await nextTick()
    let enlaire = false
    try {
      enlaire =
        mapa.value?.giraPeca(codi, {
          ...dors,
          encert,
          color: joc.esMultijugador ? (joc.jugadorActual?.color ?? null) : null,
          ritme: joc.totalObjectius > TERRITORIS_RITME_RAPID ? 0.7 : 1,
          ratxa: encert ? joc.ratxa : 0,
          retard: teclatObert() ? ESPERA_TECLAT : 0,
          enAterrar: compta,
        }) ?? false
    } catch (err) {
      // Una animació que falla no pot deixar la partida encallada, en pausa.
      console.error('Error girant la peça', err)
    }
    if (enlaire) return
    compta()
    if (!encert) caixa.value?.sacseja()
  }

  // Una altra resposta, Pista i Passa amb una peça enlaire: primer la fan aterrar. Si
  // la ronda ha canviat, eren per a l'anterior i ja no compten (retorna false).
  function segueixLaRonda(): boolean {
    const ronda = clauRonda.value
    mapa.value?.acabaGir()
    return joc.fase === 'partida' && clauRonda.value === ronda
  }

  function passa() {
    if (!segueixLaRonda()) return
    joc.passaRonda()
    caixa.value?.focus()
  }

  // Una pregunta nova comença amb la caixa buida: el que s'hi hagi escrit amb la peça
  // enlaire era per a l'anterior.
  watch(clauRonda, () => caixa.value?.neteja())

  // ── Sortida ──────────────────────────────────────────────────────────────

  // Hi ha alguna cosa jugada (encerts o errors) que es perdria en sortir.
  function teProgres(): boolean {
    const p = joc.partida
    return !!p && p.encertades.length + p.errors > 0
  }

  // «Surt» en plena partida: si ja hi ha progrés, primer es demana
  // confirmació (un clic per error llençava la partida); sense res jugat, surt
  // directament.
  function demanaSortida() {
    // La peça que encara vola ja és una resposta. (Si era l'última, hi ha els resultats.)
    mapa.value?.acabaGir()
    if (joc.fase !== 'partida') return
    if (!teProgres()) {
      opcions.obreConfiguracio()
      return
    }
    confirmantSortida.value = true
    joc.pausa()
  }

  // Sortir de la vista (el logo de la capçalera, els menús, l'enrere del
  // navegador…) en plena partida amb progrés també demana confirmació, com
  // «Surt»: la navegació s'atura i la partida queda en pausa. Si es confirma,
  // segueix cap a on anava (en desmuntar-se, la vista reinicia el joc); si no,
  // la partida continua amb la mateixa puntuació, pregunta i temps.
  let destiPendent: string | null = null
  let sortidaAutoritzada = false
  onBeforeRouteLeave((to) => {
    mapa.value?.acabaGir()
    if (sortidaAutoritzada || joc.fase !== 'partida' || !teProgres()) return true
    destiPendent = to.fullPath
    confirmantSortida.value = true
    joc.pausa()
    return false
  })

  function continuaPartida() {
    destiPendent = null
    confirmantSortida.value = false
    aplicaPausa()
    void nextTick(() => caixa.value?.focus())
  }

  function confirmaSortida() {
    confirmantSortida.value = false
    joc.repren()
    const desti = destiPendent
    destiPendent = null
    if (desti) {
      sortidaAutoritzada = true
      void router.push(desti).finally(() => (sortidaAutoritzada = false))
      return
    }
    opcions.obreConfiguracio()
  }

  // ── L'ona final (en completar la partida) ────────────────────────────────
  // Abans dels resultats, una ona recorre el mapa ensenyant un per un els noms del
  // que s'ha encertat. Fins que no s'acaba, o se salta, els resultats s'esperen.
  const celebrant = ref(false)
  watch(
    () => joc.fase,
    (fase) => {
      const enAcabar = () => (celebrant.value = false)
      celebrant.value = fase === 'resultats' && !!mapa.value?.onaFinal(enAcabar)
    }
  )

  // ── Revisió del mapa (en acabar) ─────────────────────────────────────────
  // Des dels resultats es pot amagar el modal i mirar el mapa complet, amb
  // els noms de tots els territoris (per memoritzar-los o situar-se), fins que
  // es torna als resultats. `nomsRevisio` es conserva d'una revisió a l'altra.
  const revisant = ref(false)
  // Ja s'ha revisat en aquests resultats: en tornar-hi, el modal no repeteix
  // la celebració (confeti i recompte de punts).
  const haRevisat = ref(false)
  const nomsRevisio = ref(true)

  function revisaMapa() {
    if (joc.fase !== 'resultats') return
    revisant.value = true
    haRevisat.value = true
  }

  function tornaAResultats() {
    revisant.value = false
  }

  // Franges del mapa que tapa la barra de la revisió (px), lligades al CSS de
  // BarraRevisio: a baix, la barra (amb la llegenda dels jugadors a sobre en
  // multijugador, que en mòbil pot ocupar dues files).
  const margesRevisio = computed(() => ({
    dalt: 16,
    baix: 84 + (joc.esMultijugador ? (esMobil.value ? 72 : 40) : 0),
    esquerra: 0,
  }))

  // Fora dels resultats (torna a jugar, configuració…) no hi ha revisió.
  watch(
    () => joc.fase,
    (fase) => {
      if (fase === 'resultats') return
      revisant.value = false
      haRevisat.value = false
    }
  )

  // En arrencar la partida (després del compte enrere): si el mòbil s'ha
  // girat durant el compte (quan pausa() encara era un no-op perquè la fase no
  // era 'partida'), pausa des del primer instant — si no, el rellotge corria
  // sota l'overlay "Gira el dispositiu". I, si es respon escrivint, focus a la
  // caixa.
  watch(
    () => joc.fase,
    async (fase) => {
      if (fase !== 'partida') return
      aplicaPausa()
      await nextTick()
      caixa.value?.focus()
    }
  )

  return {
    confirmantSortida,
    mostrantResposta,
    esMobil,
    esAmple,
    pasWizard,
    numJugadors,
    nomsJugadors,
    colorsJugadors,
    confirmaISomhi,
    cronoText,
    errorsMostrats,
    pistesMostrades,
    intentsRestants,
    passaDisponible,
    jugadorBarra,
    textTorn,
    clauRonda,
    anunciResultat,
    respon,
    segueixLaRonda,
    passa,
    demanaSortida,
    continuaPartida,
    confirmaSortida,
    celebrant,
    saltaCelebracio: () => mapa.value?.saltaOna(),
    revisant,
    haRevisat,
    nomsRevisio,
    revisaMapa,
    tornaAResultats,
    margesRevisio,
  }
}
