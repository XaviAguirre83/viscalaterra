<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { creaCercador } from '@/data/cercaNoms'
import type { Candidat } from '@/data/partida'
import type { Dors } from '@/data/peca3d'
import { teclatObert } from './teclat'
import './jocs.css'

// Caixa de resposta escrita: input amb una llista de noms que ajuda a escriure'l
// (data/cercaNoms.ts), navegable amb el teclat (fletxes + Enter + Esc). Amb la
// pista activa, les 4 opcions la substitueixen. Només emet candidats: decidir si
// és encert o error és cosa del joc, que pot demanar el sacseig (sacseja) o un
// avís curt (avisa) per dir-ho.

const props = defineProps<{
  // Els noms que es poden escriure, siguin o no al joc: la llista no ha de dir quins hi
  // són. Un codi en pot tenir més d'un (p. ex. les dues capitals del Vallès Occidental).
  candidats: Candidat[]
  // Les 4 opcions de la pista, o null si no s'ha demanat.
  opcionsPista: Candidat[] | null
  placeholder: string
  etiqueta: string
}>()

const emit = defineEmits<{
  respon: [codi: string, nom: string]
  // Enter sense res escrit: qui ja ha respost i no vol esperar l'animació.
  salta: []
}>()

const text = ref('')
const input = ref<HTMLInputElement | null>(null)
const llista = ref<HTMLElement | null>(null)
const sacsejant = ref(false)

const cercador = computed(() => creaCercador(props.candidats))
const suggeriments = computed(() => cercador.value.suggereix(text.value))

// ── Navegació amb teclat pels suggeriments ─────────────────────────────────

const index = ref(-1)
watch(suggeriments, () => (index.value = -1))

function mou(delta: number) {
  const n = suggeriments.value.length
  if (n === 0) return
  index.value = (index.value + delta + n) % n
  void nextTick(() => {
    llista.value?.querySelector('.joc-suggeriment--actiu')?.scrollIntoView({ block: 'nearest' })
  })
}

function escNeteja() {
  text.value = ''
  index.value = -1
}

// El sacseig (i la vora vermella) s'apaga en acabar l'animació; amb
// prefers-reduced-motion no n'hi ha i animationend no arriba mai, així que un
// temporitzador l'apaga igualment (si no, la vora vermella es quedava fixa).
let apagaSacseig: ReturnType<typeof setTimeout> | null = null
function sacseja() {
  sacsejant.value = false
  if (apagaSacseig) clearTimeout(apagaSacseig)
  requestAnimationFrame(() => {
    sacsejant.value = true
    apagaSacseig = setTimeout(() => (sacsejant.value = false), 600)
  })
}

// El que es diu d'una resposta que no fa girar cap peça («Granollers · fora del
// Maresme»). Se'n va sol, o quan es torna a escriure.
const DURADA_AVIS = 4000
const avis = ref<(Dors & { esError: boolean }) | null>(null)
let apagaAvis: ReturnType<typeof setTimeout> | null = null
function avisa(dors: Dors, esError: boolean) {
  avis.value = { ...dors, esError }
  if (apagaAvis) clearTimeout(apagaAvis)
  apagaAvis = setTimeout(() => (avis.value = null), DURADA_AVIS)
  if (esError) sacseja()
}
watch(text, (escrit) => {
  if (escrit) avis.value = null
})

// A punt per escriure. En pantalla tàctil, al contrari: el teclat taparia mig mapa, on
// es veu la resposta, i només surt en tocar la caixa. (Una tauleta amb teclat de debò
// no en mostra cap: hi conserva el focus.)
function enfoca() {
  if (!window.matchMedia('(pointer: coarse)').matches) input.value?.focus()
  else if (teclatObert()) input.value?.blur()
}

// Respon un candidat: el joc decideix (i pot sacsejar) i la caixa queda buida, a
// punt per a la ronda següent.
function respon({ codi, nom }: Candidat) {
  avis.value = null
  emit('respon', codi, nom)
  text.value = ''
  enfoca()
}

// Enter: respon el suggeriment ressaltat amb les fletxes; si no n'hi ha, el
// text exacte o el suggeriment únic; si és ambigu o no coincideix amb cap
// candidat, sacseja sense penalitzar (l'error només compta quan es tria una
// resposta vàlida equivocada). Amb la tecla mantinguda, només compta el primer.
function envia(e: KeyboardEvent) {
  if (e.repeat) return
  if (!text.value.trim()) {
    emit('salta')
    return
  }
  const unic = suggeriments.value.length === 1 ? suggeriments.value[0] : undefined
  const triat = suggeriments.value[index.value] ?? cercador.value.exacte(text.value) ?? unic
  if (triat) respon(triat)
  else sacseja()
}

onUnmounted(() => {
  if (apagaSacseig) clearTimeout(apagaSacseig)
  if (apagaAvis) clearTimeout(apagaAvis)
})

defineExpose({
  focus: enfoca,
  neteja: escNeteja,
  sacseja,
  avisa,
})
</script>

<template>
  <div class="joc-pregunta">
    <input
      ref="input"
      v-model="text"
      type="text"
      autocomplete="off"
      spellcheck="false"
      :placeholder="placeholder"
      :aria-label="etiqueta"
      :class="{ 'joc-resposta--sacseig': sacsejant }"
      @animationend="sacsejant = false"
      @keydown.enter.prevent="envia"
      @keydown.down.prevent="mou(1)"
      @keydown.up.prevent="mou(-1)"
      @keydown.esc.prevent="escNeteja"
    />
    <p v-if="avis" class="joc-avis" :class="{ 'joc-avis--error': avis.esError }">
      <strong>{{ avis.nom }}</strong> · {{ avis.detall }}
    </p>
    <!-- Pista activa: les 4 opcions substitueixen els suggeriments -->
    <div v-if="opcionsPista" class="joc-opcions">
      <button
        v-for="o in opcionsPista"
        :key="`${o.codi}·${o.nom}`"
        type="button"
        @mousedown.prevent="respon(o)"
      >
        {{ o.nom }}
      </button>
    </div>
    <ul v-else-if="suggeriments.length" ref="llista" class="joc-suggeriments">
      <li v-for="(s, i) in suggeriments" :key="`${s.codi}·${s.nom}`">
        <button
          type="button"
          :class="{ 'joc-suggeriment--actiu': i === index }"
          @mousedown.prevent="respon(s)"
        >
          {{ s.nom }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.joc-pregunta {
  width: min(360px, 100%);
  padding: 10px;
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid var(--color-vora);
  border-radius: var(--radi-lg);
  box-shadow: var(--ombra-3);
  color: var(--color-text-fort);
  pointer-events: auto;
}

/* 1rem (16px) com a mínim: per sota, l'iPhone fa zoom en enfocar l'input */
.joc-pregunta input {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1.5px solid var(--color-vora-forta);
  border-radius: var(--radi-sm);
  font: inherit;
  font-size: var(--text-md);
  font-weight: 600;
  color: var(--color-text);
  transition:
    border-color var(--mou-rapid),
    box-shadow var(--mou-rapid);
}

.joc-pregunta input:focus {
  outline: none;
  border-color: var(--color-marca);
  box-shadow: 0 0 0 3px var(--color-marca-mig);
}

.joc-pregunta input.joc-resposta--sacseig {
  animation: joc-sacseig 0.3s;
  border-color: var(--joc-error);
  box-shadow: 0 0 0 3px rgba(176, 48, 48, 0.15);
}

.joc-avis {
  margin: 8px 4px 0;
  font-size: var(--text-sm);
  line-height: 1.3;
  color: var(--color-text-secundari);
}

.joc-avis--error {
  color: var(--joc-error);
}

.joc-suggeriments {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  max-height: 210px;
  overflow-y: auto;
}

.joc-suggeriments button {
  display: block;
  width: 100%;
  padding: 8px 12px;
  background: none;
  border: none;
  border-radius: var(--radi-xs);
  text-align: left;
  font: inherit;
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--color-text-fort);
  cursor: pointer;
  transition: background var(--mou-rapid);
}

.joc-suggeriments button:hover,
.joc-suggeriments .joc-suggeriment--actiu {
  background: var(--color-marca-clar);
  color: var(--color-marca);
}

/* Les 4 opcions de la pista */
.joc-opcions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-top: 8px;
}

.joc-opcions button {
  padding: 9px 10px;
  background: var(--joc-pista-fons);
  border: 1.5px solid var(--joc-pista-vora);
  border-radius: var(--radi-sm);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-fort);
  cursor: pointer;
  transition: background var(--mou-rapid);
}

.joc-opcions button:hover {
  background: var(--joc-pista-viu);
}

@media (max-width: 768px) {
  .joc-suggeriments button,
  .joc-opcions button {
    min-height: 44px;
  }
}

/* En pantalla tàctil, en pastilles, unes quantes per fila: el teclat tapa mitja pantalla, i
   en una columna només se'n veurien una o dues. */
@media (pointer: coarse) {
  .joc-suggeriments {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 6px;
  }

  .joc-suggeriments button {
    min-height: 44px;
    padding: 6px 12px;
    background: var(--color-fons);
    border: 1px solid var(--color-vora-forta);
    border-radius: var(--radi-pastilla);
    font-size: var(--text-sm);
  }
}

@media (prefers-reduced-motion: reduce) {
  .joc-pregunta input.joc-resposta--sacseig {
    animation: none;
  }
}
</style>
