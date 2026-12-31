<script setup lang="ts">
import { ref, computed } from 'vue'
import { useFiltresStore } from '@/stores/filtres'
import { codisSubtemes, type Tema } from '@/data/categories'
import { COLOR_FALLBACK, COLOR_TEMA, ICONA_TEMA } from '@/data/estilTemes'

const filtres = useFiltresStore()

// Temes expandits (per defecte tots col·lapsats). Només s'usa en mòbil: en
// desktop els subtemes són sempre visibles (mirall de les comarques al TabOn).
const expandits = ref(new Set<string>())

// Desktop: almenys MIN_FILES files (el panell fa el mateix alt a Llocs i a
// Agenda) i com a màxim MAX_COLUMNES columnes, amb els temes repartits per igual
// entre les files (Llocs, 10 temes: 2 files de 5; Agenda, 6: 2 de 3).
const MIN_FILES = 2
const MAX_COLUMNES = 6
const estilGraella = computed(() => {
  const n = filtres.temes.length
  const files = Math.max(MIN_FILES, Math.ceil(n / MAX_COLUMNES))
  return { '--columnes': String(Math.max(1, Math.ceil(n / files))) }
})

function estilColumna(codi: string): Record<string, string> {
  return { '--tema-base': COLOR_TEMA[codi] ?? COLOR_FALLBACK }
}

function estaExpandit(codi: string): boolean {
  return expandits.value.has(codi)
}

function toggleExpansio(codi: string) {
  if (expandits.value.has(codi)) expandits.value.delete(codi)
  else expandits.value.add(codi)
}

function toggleTema(tema: Tema) {
  const total = filtres.estatTema(codisSubtemes(tema)) === 'total'
  filtres.seleccionaTema(codisSubtemes(tema), !total)
}

function comptador(tema: Tema): { sel: number; total: number } {
  const codis = codisSubtemes(tema)
  const sel = codis.filter((c) => filtres.categoriesActives.has(c)).length
  return { sel, total: codis.length }
}
</script>

<template>
  <div class="tab-que">
    <div v-if="filtres.categoriesActives.size > 0" class="tab-que__accions">
      <span class="tab-que__resum">{{
        $t('que.seleccionades', filtres.categoriesActives.size)
      }}</span>
      <button type="button" class="tab-que__netejar" @click="filtres.netejaCategories()">
        {{ $t('on.neteja') }}
      </button>
    </div>

    <div class="grid-temes" :style="estilGraella">
      <div
        v-for="tema in filtres.temes"
        :key="tema.codi"
        class="columna-tema"
        :style="estilColumna(tema.codi)"
      >
        <div class="tema__fila" :class="`estat--${filtres.estatTema(codisSubtemes(tema))}`">
          <button
            type="button"
            class="tema__expand"
            :aria-label="estaExpandit(tema.codi) ? $t('on.replegar') : $t('on.expandir')"
            @click="toggleExpansio(tema.codi)"
          >
            <span class="triangle" :class="{ 'triangle--obert': estaExpandit(tema.codi) }">▶</span>
          </button>
          <button type="button" class="tema__btn" @click="toggleTema(tema)">
            <span class="tema__etiqueta">
              <svg
                class="tema__icona"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path v-for="(d, i) in ICONA_TEMA[tema.codi] ?? []" :key="i" :d="d" />
              </svg>
              <span>{{ $t(tema.clau) }}</span>
            </span>
            <span v-if="comptador(tema).sel > 0" class="comptador"
              >{{ comptador(tema).sel }}/{{ comptador(tema).total }}</span
            >
          </button>
        </div>

        <div v-show="estaExpandit(tema.codi)" class="subtemes subtemes--plegable">
          <label v-for="sub in tema.subtemes" :key="sub.codi" class="subtema">
            <input
              type="checkbox"
              :checked="filtres.categoriesActives.has(sub.codi)"
              @change="filtres.toggleSubtema(sub.codi, ($event.target as HTMLInputElement).checked)"
            />
            {{ $t(sub.clau) }}
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Mateixa amplada que el panell On? */
.tab-que {
  width: min(1400px, calc(100vw - 64px));
  max-height: 72vh;
  overflow-y: auto;
}

/* Graella amb les columnes que calcula estilGraella (--columnes). A mòbil és una
   sola columna amb alçada natural (align-items:start); a desktop totes les files
   tenen la mateixa alçada fixa i cada cel·la scrolleja el seu propi contingut
   (vegeu la media query de 769px). */
.grid-temes {
  display: grid;
  grid-template-columns: repeat(var(--columnes, 6), minmax(0, 1fr));
  gap: 18px;
  align-items: start;
}

.columna-tema {
  min-width: 0;
  /* Derivació de tons a partir del color base (mateix rol que les --prov-* del On?). */
  --tema-contrast: #fff;
  --tema-vora: color-mix(in srgb, var(--tema-base) 72%, #111);
  --tema-parcial: color-mix(in srgb, var(--tema-base) 22%, #fff);
  --tema-hover: color-mix(in srgb, var(--tema-base) 10%, #fff);
}

/* ── Fila del tema: barra recta de color sota el nom (mirall del TabOn) ──── */
.tema__fila {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
  border-bottom: 2px solid var(--tema-base);
  border-radius: 6px 6px 0 0;
  transition: background 0.12s;
}

.tema__fila:hover {
  background: var(--tema-hover);
}

.tema__fila.estat--parcial {
  background: var(--tema-parcial);
}

.tema__fila.estat--total {
  background: var(--tema-base);
  color: var(--tema-contrast);
  border-bottom-color: var(--tema-vora);
}

.tema__expand {
  display: none; /* desktop: sense triangle; els subtemes es veuen sempre */
  flex: 0 0 auto;
  width: 28px;
  padding: 8px 0;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  border-radius: 6px 0 0 0;
  color: inherit;
  cursor: pointer;
}

.tema__btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 12px;
  background: none;
  border: none;
  font: inherit;
  text-align: left;
  color: var(--tema-vora);
  font-weight: 700;
  font-size: var(--text-base);
  cursor: pointer;
  border-radius: 6px 6px 0 0;
}

.tema__fila.estat--total .tema__btn {
  color: var(--tema-contrast);
}

.tema__etiqueta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.tema__icona {
  flex-shrink: 0;
  width: 17px;
  height: 17px;
}

.triangle {
  display: inline-block;
  font-size: 0.6rem;
  opacity: 0.6;
  transition: transform 0.15s ease;
}

.triangle--obert {
  transform: rotate(90deg);
}

.comptador {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: var(--radi-pastilla, 9px);
  background: rgba(0, 0, 0, 0.07);
  font-size: 0.7rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.tema__fila.estat--total .comptador {
  background: rgba(255, 255, 255, 0.22);
}

/* ── Subtemes (checkboxes) ─────────────────────────────────────────────── */
.subtemes {
  display: flex;
  flex-direction: column;
  padding: 2px 0 8px 4px;
}

.subtema {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
  font-size: var(--text-sm);
  color: #333;
  transition: background 0.1s;
}

.subtema:hover {
  background: var(--tema-hover);
}

.subtema input[type='checkbox'] {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  accent-color: var(--tema-base);
  cursor: pointer;
}

.tema__expand:focus-visible,
.tema__btn:focus-visible {
  outline: 2px solid var(--tema-base);
  outline-offset: 1px;
}

/* Desktop: subtemes sempre visibles (com les comarques al panell On?), així el
   desplegable no canvia d'amplada segons què s'expandeix. */
@media (min-width: 769px) {
  .subtemes--plegable {
    display: flex !important;
  }

  /* Les dues files de temes tenen la mateixa alçada fixa. Cada cel·la scrolleja
     el seu propi contingut (p. ex. Justícia, amb 14 subtemes), NO el panell
     sencer. El valor 30vh mostra ~8-11 subtemes segons l'alçada de pantalla. */
  .grid-temes {
    grid-auto-rows: 30vh;
    align-items: stretch;
  }
  .columna-tema {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }
  .subtemes {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
}

/* ── Barra d'accions (neteja de categories) — mirall del TabOn ──────────── */
.tab-que__accions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 0 0 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid #ececec;
}

.tab-que__resum {
  font-size: var(--text-sm);
  font-weight: 600;
  color: #444;
}

.tab-que__netejar {
  width: auto;
  min-height: 36px;
  padding: 7px 16px;
  border: 1px solid var(--color-marca, #2d6a2d);
  border-radius: 18px;
  background: none;
  color: var(--color-marca, #2d6a2d);
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.tab-que__netejar:hover {
  background: var(--color-marca, #2d6a2d);
  color: #fff;
}

/* ── Mòbil: una columna, temes col·lapsables amb triangle ──────────────── */
@media (max-width: 768px) {
  .tab-que {
    width: 100%;
    max-height: none;
    overflow-y: visible;
  }

  .grid-temes {
    grid-template-columns: 1fr;
    gap: 4px;
  }

  .tema__expand {
    display: flex;
  }

  .subtema {
    padding: 10px;
  }

  .tab-que__netejar {
    min-height: 44px;
  }
}
</style>
