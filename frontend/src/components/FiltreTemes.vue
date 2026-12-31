<script setup lang="ts">
import { ICONA_TEMA, estilTema } from '@/data/estilTemes'

// Subfiltre per tema dels resultats, comú a Llocs i Agenda: un botó per cada
// tema present, amb el seu color, la seva icona i quants resultats en té.
defineProps<{
  temes: { codi: string; clau: string; n: number }[]
  triats: Set<string>
}>()
defineEmits<{ alterna: [codi: string] }>()
</script>

<template>
  <div class="resultats__temes" role="group" :aria-label="$t('cercaAgenda.filtraPerTema')">
    <button
      v-for="tema in temes"
      :key="tema.codi"
      type="button"
      class="resultats__tema"
      :style="estilTema(tema.codi)"
      :aria-pressed="triats.has(tema.codi)"
      @click="$emit('alterna', tema.codi)"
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
        <path v-for="(d, i) in ICONA_TEMA[tema.codi] ?? []" :key="i" :d="d" />
      </svg>
      {{ $t(tema.clau) }}
      <span class="resultats__tema-n">{{ tema.n }}</span>
    </button>
  </div>
</template>

<style scoped>
.resultats__temes {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 6px 12px;
  border-bottom: 1px solid var(--color-vora, #eceeea);
  scrollbar-width: thin;
}

.resultats__tema {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--tema-base) 45%, #fff);
  border-radius: var(--radi-pastilla, 999px);
  background: #fff;
  color: color-mix(in srgb, var(--tema-base) 72%, #111);
  font-size: var(--text-xs);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background var(--mou-rapid, 0.13s),
    color var(--mou-rapid, 0.13s);
}

.resultats__tema:hover {
  background: color-mix(in srgb, var(--tema-base) 12%, #fff);
}

.resultats__tema[aria-pressed='true'] {
  border-color: var(--tema-base);
  background: var(--tema-base);
  color: #fff;
}

.resultats__tema:focus-visible {
  outline: 2px solid var(--tema-base);
  outline-offset: 1px;
}

.resultats__tema svg {
  width: 14px;
  height: 14px;
}

.resultats__tema-n {
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}

@media (prefers-reduced-motion: reduce) {
  .resultats__tema {
    transition: none;
  }
}

@media (max-width: 768px) {
  .resultats__tema {
    min-height: 36px;
  }
}
</style>
