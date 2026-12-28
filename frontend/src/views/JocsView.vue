<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import PanellFiltres from '@/components/filtres/PanellFiltres.vue'

// Menú de la secció Jocs: una targeta per joc, per ordre d'arribada. Els que encara
// no tenen `ruta` es mostren com a "properament", perquè es vegi cap on creix la
// secció. La targeta és la icona sencera, que ja porta el nom del joc.
const router = useRouter()
const { locale } = useI18n()

const JOCS = [
  { id: 'geofreak', icona: 'geoderia', ruta: '/jocs/geoderia' },
  { id: 'capitalComarca', icona: 'comarques-i-capitals', ruta: '/jocs/capital-comarca' },
  { id: 'escutsBanderes', icona: 'escuts-i-banderes', ruta: null },
] as const

// Si el nom del joc es tradueix, hi ha una icona per idioma (`…-ca.webp`, `…-es.webp`);
// si no (Geodèria), una de sola. El navegador només baixa la que es veu.
const ICONES = import.meta.glob<string>('../assets/jocs/*.webp', { import: 'default', eager: true })

function icona(nom: string) {
  return (
    ICONES[`../assets/jocs/${nom}-${locale.value}.webp`] ?? ICONES[`../assets/jocs/${nom}.webp`]
  )
}

function obreJoc(joc: (typeof JOCS)[number]) {
  if (joc.ruta) router.push(joc.ruta)
}
</script>

<template>
  <div class="jocs-layout">
    <PanellFiltres />
    <div class="jocs-cos">
      <div class="jocs-graella">
        <button
          v-for="joc in JOCS"
          :key="joc.id"
          type="button"
          class="jocs-targeta"
          :class="{ 'jocs-targeta--inactiva': !joc.ruta }"
          :disabled="!joc.ruta"
          @click="obreJoc(joc)"
        >
          <img
            class="jocs-targeta__imatge"
            :src="icona(joc.icona)"
            :alt="$t(`jocs.${joc.id}.nom`)"
            width="702"
            height="732"
          />
          <span class="jocs-targeta__desc">{{ $t(`jocs.${joc.id}.desc`) }}</span>
          <span v-if="!joc.ruta" class="jocs-targeta__badge">{{ $t('jocs.properament') }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.jocs-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.jocs-cos {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 40px 24px 56px;
  /* Halo verd molt suau que cau des de dalt, sobre el fons pedra global */
  background:
    radial-gradient(ellipse 90% 65% at 50% -12%, rgba(45, 106, 45, 0.1), transparent 70%),
    var(--color-fons, #eef1f4);
}

.jocs-graella {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 18px;
  max-width: 1000px;
  margin: 0 auto;
}

/* La icona sencera és el botó: sense marc ni fons de targeta. Totes comencen a la
   mateixa alçada, encara que alguna porti la marca de "properament" a sota. */
.jocs-targeta {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  padding: 0 8px;
  background: none;
  border: none;
  border-radius: var(--radi-lg, 16px);
  font: inherit;
  cursor: pointer;
  text-align: center;
  transition: transform var(--mou-mig, 0.2s);
  animation: targeta-entra 0.45s cubic-bezier(0.2, 0, 0, 1) backwards;
}

/* Entrada escalonada de les targetes */
.jocs-targeta:nth-child(2) {
  animation-delay: 0.07s;
}
.jocs-targeta:nth-child(3) {
  animation-delay: 0.14s;
}

@keyframes targeta-entra {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}

.jocs-targeta:not(:disabled):hover {
  transform: translateY(-4px);
}

.jocs-targeta--inactiva {
  cursor: default;
  opacity: 0.72;
}

.jocs-targeta__imatge {
  display: block;
  width: 100%;
  max-width: 270px;
  height: auto;
  transition: transform var(--mou-pop, 0.25s);
}

.jocs-targeta:not(:disabled):hover .jocs-targeta__imatge {
  transform: scale(1.05) rotate(-2deg);
}

.jocs-targeta__desc {
  font-size: var(--text-sm);
  color: var(--color-text-secundari, #737373);
  line-height: 1.4;
}

.jocs-targeta__badge {
  margin-top: 8px;
  padding: 6px 16px;
  border-radius: var(--radi-pastilla, 18px);
  border: 1.5px dashed var(--color-vora-forta, #d2d5cc);
  background: transparent;
  color: var(--color-text-secundari, #777);
  font-size: var(--text-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.6px;
}

@media (max-width: 768px) {
  .jocs-cos {
    padding: 24px 14px 40px;
  }

  .jocs-graella {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .jocs-targeta {
    animation: none;
  }

  .jocs-targeta:not(:disabled):hover,
  .jocs-targeta:not(:disabled):hover .jocs-targeta__imatge {
    transform: none;
  }
}
</style>
