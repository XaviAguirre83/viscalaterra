<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

// Capa que cobreix el mapa mentre corre l'ona final (MapaLeaflet), abans dels
// resultats: el mapa no es pot moure, i tocar-lo —o prémer el botó, o Esc— la salta.
const emit = defineEmits<{ salta: [] }>()

// Els primers tocs (ms) no compten: venen d'escurçar l'última peça, i se la
// perdria sencera.
const ANTIREBOT = 1500
const inici = performance.now()
const esRebot = () => performance.now() - inici < ANTIREBOT

function enTocar() {
  if (!esRebot()) emit('salta')
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('salta')
}

// La tecla de retorn que ha enviat l'última resposta, o que n'escurçava la peça, no ha
// de prémer el botó.
function onRetorn(e: KeyboardEvent) {
  if (e.repeat || esRebot()) e.preventDefault()
}

// El botó té el focus d'entrada: amb teclat o lector de pantalla no cal buscar-lo.
const botoRef = ref<HTMLButtonElement | null>(null)

onMounted(() => {
  botoRef.value?.focus({ preventScroll: true })
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="joc-salta" @click="enTocar">
    <button
      ref="botoRef"
      type="button"
      class="joc-salta__boto"
      @click.stop="emit('salta')"
      @keydown.enter="onRetorn"
    >
      {{ $t('partida.mostraResultats') }}
    </button>
  </div>
</template>

<style scoped>
.joc-salta {
  position: absolute;
  inset: 0;
  z-index: 1500;
  /* Ni zoom ni desplaçament de la pàgina amb els dits. */
  touch-action: none;
}

/* A baix al centre, com la barra de la revisió; discret, sobre el mapa apagat. */
.joc-salta__boto {
  position: absolute;
  bottom: 18px;
  left: 50%;
  min-height: 38px;
  padding: 6px 18px;
  transform: translateX(-50%);
  background: rgba(19, 29, 41, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.45);
  border-radius: var(--radi-pastilla);
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 700;
  color: #fff;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--mou-rapid);
  /* Quan el mapa ja s'ha apagat. */
  animation: salta-apareix 0.4s 1.1s ease-out backwards;
}

@keyframes salta-apareix {
  from {
    opacity: 0;
  }
}

.joc-salta__boto:hover {
  background: rgba(19, 29, 41, 0.85);
}

.joc-salta__boto:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

@media (max-width: 768px) {
  .joc-salta__boto {
    bottom: 14px;
    /* Target tàctil. */
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .joc-salta__boto {
    transition: none;
    animation: none;
  }
}
</style>
