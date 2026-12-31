<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useMapaStore, type NivellTerritorial } from '@/stores/mapa'

// Panell de dalt del mapa: un rètol per nivell territorial, amb el nom del que
// s'assenyala. El rètol sencer és el botó que tria per quin nivell es selecciona
// (un i només un, en verd); l'ull del costat mostra o amaga les seves línies.
const props = defineProps<{
  // Noms del territori assenyalat, per nivell i per ordre de dominància (les
  // comarques transfrontereres en tenen més d'un). null = no s'assenyala res.
  noms: Record<NivellTerritorial, string[]> | null
}>()

const mapaStore = useMapaStore()

const RETOLS: { nivell: NivellTerritorial; clau: string }[] = [
  { nivell: 'provincies', clau: 'nivells.provincia' },
  { nivell: 'vegueries', clau: 'nivells.vegueria' },
  { nivell: 'comarques', clau: 'nivells.comarca' },
  { nivell: 'municipis', clau: 'nivells.municipi' },
]

const arrel = ref<HTMLElement | null>(null)

// En mòbil, el nom que no hi cap fa marquee (vaivé) en lloc de truncar-se.
// Mesura cada nom i activa o desactiva l'animació segons si desborda.
function ajustaCarrusel() {
  const mobil = window.matchMedia('(max-width: 768px)').matches
  arrel.value?.querySelectorAll<HTMLElement>('.info-territori__val').forEach((val) => {
    const inner = val.querySelector<HTMLElement>('.info-territori__val-inner')
    if (!inner) return
    const sobra = inner.scrollWidth - val.clientWidth
    if (mobil && sobra > 2) {
      val.classList.add('info-territori__val--scroll')
      val.style.setProperty('--marquee-dist', `-${sobra}px`)
      val.style.setProperty('--marquee-dur', `${Math.max(2, sobra / 25)}s`)
    } else {
      val.classList.remove('info-territori__val--scroll')
      val.style.removeProperty('--marquee-dist')
      val.style.removeProperty('--marquee-dur')
    }
  })
}

// Plegat, el panell no té mides: en desplegar-lo cal tornar a mesurar els noms.
watch([() => props.noms, () => mapaStore.panellPlegat], () => void nextTick(ajustaCarrusel))
onMounted(() => window.addEventListener('resize', ajustaCarrusel))
onUnmounted(() => window.removeEventListener('resize', ajustaCarrusel))
</script>

<template>
  <div
    ref="arrel"
    class="info-territori"
    :class="{ 'info-territori--plegat': mapaStore.panellPlegat }"
  >
    <div class="info-territori__grid" role="group" :aria-label="$t('mapa.nivellAria')">
      <div
        v-for="{ nivell, clau } in RETOLS"
        :key="nivell"
        class="info-territori__cel"
        :class="{ 'info-territori__cel--actiu': mapaStore.nivellSeleccio === nivell }"
      >
        <button
          type="button"
          class="info-territori__tria"
          :aria-pressed="mapaStore.nivellSeleccio === nivell"
          :aria-label="$t('mapa.seleccioPer', { nivell: $t(clau) })"
          :title="$t('mapa.seleccioPer', { nivell: $t(clau) })"
          @click="mapaStore.defineixNivellSeleccio(nivell)"
        >
          <span class="info-territori__cap">{{ $t(clau) }}</span>
          <span class="info-territori__val">
            <span class="info-territori__val-inner">
              <template v-if="noms?.[nivell].length">
                <span
                  v-for="(nom, i) in noms[nivell]"
                  :key="nom"
                  :class="{ 'info-territori__nom--secundari': i > 0 }"
                  >{{ i > 0 ? `, ${nom}` : nom }}</span
                >
              </template>
              <span v-else class="info-territori__nom--buit">—</span>
            </span>
          </span>
        </button>
        <!-- El nivell triat ensenya sempre les seves línies: l'ull no s'hi pot tancar. -->
        <button
          type="button"
          class="info-territori__ull"
          :class="{ 'info-territori__ull--tancat': !mapaStore.esVisible(nivell) }"
          :disabled="mapaStore.nivellSeleccio === nivell"
          :aria-pressed="mapaStore.esVisible(nivell)"
          :aria-label="$t('mapa.liniesDe', { nivell: $t(clau) })"
          :title="
            mapaStore.nivellSeleccio === nivell
              ? $t('mapa.liniesSempre')
              : $t('mapa.liniesDe', { nivell: $t(clau) })
          "
          @click="mapaStore.alternaCapa(nivell)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            <path v-if="!mapaStore.esVisible(nivell)" d="M4 4l16 16" />
          </svg>
        </button>
      </div>
    </div>
    <!-- Només en mòbil: pestanya que plega i desplega el panell. -->
    <button
      type="button"
      class="info-territori__plega"
      :aria-expanded="!mapaStore.panellPlegat"
      :aria-label="$t(mapaStore.panellPlegat ? 'mapa.mostraPanell' : 'mapa.amagaPanell')"
      @click="mapaStore.panellPlegat = !mapaStore.panellPlegat"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path :d="mapaStore.panellPlegat ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.info-territori {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1000;
  /* Deixa ~60px lliures a cada costat dins el mapa perquè el control de zoom
     (esq.) i el ⚙️ (dreta) no es muntin sobre el recuadre en finestres estretes.
     L'ample màxim és el just perquè «Santa Coloma de Gramenet» hi càpiga sencer. */
  width: min(880px, calc(100% - 120px));
  /* Vidre glaçat: el mapa es continua intuint per sota del panell */
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.6);
  padding: 5px;
  border-radius: var(--radi-md);
  font-size: 0.8rem;
  box-shadow: var(--ombra-2);
  pointer-events: none;
}

/* Quatre rètols del mateix ample (Província/Vegueria/Comarca/Municipi) */
.info-territori__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  pointer-events: auto;
}

.info-territori__cel {
  display: flex;
  min-width: 0;
  border-radius: var(--radi-sm);
  color: var(--color-text);
  transition:
    background var(--mou-rapid),
    color var(--mou-rapid);
}

/* Nivell triat: el rètol sencer, ull inclòs, en verd de marca. */
.info-territori__cel--actiu {
  background: var(--color-marca);
  color: #fff;
}

.info-territori__tria,
.info-territori__ull {
  background: none;
  border: none;
  margin: 0;
  color: inherit;
  border-radius: inherit;
  cursor: pointer;
}

.info-territori__tria {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 4px 0 4px 10px;
  font-size: inherit;
  line-height: 17px;
  text-align: left;
}

.info-territori__ull {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  padding: 0;
  color: var(--color-text-secundari);
}

.info-territori__ull svg {
  width: 20px;
  height: 20px;
}

.info-territori__ull--tancat {
  color: var(--pedra-500);
}

.info-territori__ull:disabled {
  color: var(--verd-100);
  cursor: default;
}

/* Sobre el verd, l'anell de focus del navegador no es veuria. */
.info-territori__cel--actiu .info-territori__tria:focus-visible {
  outline: 2px solid #fff;
  outline-offset: -4px;
}

/* Només en dispositius amb punter real: en tàctil el :hover s'enganxa després
   de tocar i el rètol semblaria encara assenyalat. */
@media (hover: hover) {
  .info-territori__cel:not(.info-territori__cel--actiu) .info-territori__tria:hover,
  .info-territori__ull:not(:disabled):hover {
    background: var(--pedra-150);
  }

  .info-territori__ull:not(:disabled):hover {
    color: var(--color-marca);
  }
}

.info-territori__cap {
  display: block;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--color-text-secundari);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.info-territori__cel--actiu .info-territori__cap {
  color: var(--verd-100);
}

/* Nom en una sola línia; els noms múltiples (comarques transfrontereres) van
   separats per coma. Si no hi cap, … en desktop / marquee en mòbil. */
.info-territori__val {
  display: block;
  overflow: hidden;
}

.info-territori__val-inner {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.info-territori__nom--buit {
  color: var(--pedra-400);
}

.info-territori__nom--secundari {
  color: var(--color-text-secundari);
}

.info-territori__cel--actiu .info-territori__nom--buit,
.info-territori__cel--actiu .info-territori__nom--secundari {
  color: var(--verd-200);
}

.info-territori__plega {
  display: none;
}

@media (max-width: 768px) {
  /* Enganxat a la barra de navegació, a tota l'amplada, sense marge ni cantons */
  .info-territori {
    top: 0;
    left: 0;
    width: 100%;
    transform: none;
    padding: 4px;
    border: none;
    border-radius: 0;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  }

  /* Quadrícula de 2×2: amb quatre columnes els noms no hi cabrien */
  .info-territori__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .info-territori__ull {
    width: 44px;
  }

  /* Penja sota la banda sense sumar-li alçada (el ⚙️ es situa segons aquesta). */
  .info-territori__plega {
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    display: grid;
    place-items: center;
    width: 64px;
    height: 24px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 0 0 var(--radi-md) var(--radi-md);
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 3px 5px rgba(0, 0, 0, 0.2);
    color: var(--color-text-secundari);
    cursor: pointer;
    pointer-events: auto;
  }

  /* Zona tàctil més gran que la pestanya que es veu */
  .info-territori__plega::after {
    content: '';
    position: absolute;
    inset: 0 0 -16px;
  }

  .info-territori__plega svg {
    width: 20px;
    height: 20px;
  }

  .info-territori--plegat {
    padding: 0;
    background: none;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    box-shadow: none;
  }

  .info-territori--plegat .info-territori__grid {
    display: none;
  }

  /* Perquè el nom pugui fer marquee cal ample natural (inline-block) i que el
     recort el faci la finestra (.info-territori__val), no l'inner. */
  .info-territori__val-inner {
    display: inline-block;
    vertical-align: top;
    overflow: visible;
    text-overflow: clip;
  }

  .info-territori__val--scroll .info-territori__val-inner {
    animation: info-marquee var(--marquee-dur, 4s) linear infinite alternate;
  }
}

@keyframes info-marquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(var(--marquee-dist, 0));
  }
}

@media (prefers-reduced-motion: reduce) {
  .info-territori__cel {
    transition: none;
  }

  .info-territori__val--scroll .info-territori__val-inner {
    animation: none;
  }
}
</style>
