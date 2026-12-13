<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PanellFiltres from '@/components/filtres/PanellFiltres.vue'
import EspaiDades from '@/components/espai/EspaiDades.vue'
import { SECCIONS_ESPAI, type SeccioEspai } from '@/router/espai'

// Espai d'usuari: una pestanya per secció (/espai/dades…). Només s'hi arriba
// amb sessió: vegeu router/sessio.ts.
const route = useRoute()
const seccio = computed(() => route.params.seccio as SeccioEspai)
</script>

<template>
  <div class="espai-layout">
    <PanellFiltres />
    <div class="espai-cos">
      <h1 class="espai__titol">{{ $t('capcalera.elMeuEspai') }}</h1>

      <nav class="espai-nav" :aria-label="$t('espai.navAria')">
        <RouterLink
          v-for="s in SECCIONS_ESPAI"
          :key="s"
          :to="`/espai/${s}`"
          class="espai-nav__enllac"
        >
          {{ $t(`espai.seccions.${s}`) }}
        </RouterLink>
      </nav>

      <section class="espai-panell" aria-labelledby="espai-panell-titol">
        <h2 id="espai-panell-titol" class="espai-panell__titol">
          {{ $t(`espai.seccions.${seccio}`) }}
        </h2>
        <EspaiDades v-if="seccio === 'dades'" />
        <p v-else class="espai-panell__properament">🚧 {{ $t('comu.properament') }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.espai-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.espai-cos {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 28px 16px 48px;
  background: var(--color-fons, #eef1f4);
}

.espai__titol,
.espai-nav,
.espai-panell {
  max-width: 760px;
  margin-inline: auto;
}

.espai__titol {
  font-family: var(--font-display);
  font-size: var(--text-titol, 1.7rem);
  font-weight: 700;
  color: var(--color-text-fort, #1a2635);
}

/* Pestanyes: pastilles com les dels textos legals */
.espai-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.espai-nav__enllac {
  padding: 6px 14px;
  background: var(--color-superficie, #fff);
  border: 1px solid var(--color-vora, #e3e5de);
  border-radius: var(--radi-pastilla, 999px);
  font-size: var(--text-sm);
  color: var(--color-text-fort, #1a2635);
  text-decoration: none;
  transition:
    background var(--mou-rapid, 0.13s),
    border-color var(--mou-rapid, 0.13s);
}

.espai-nav__enllac:hover {
  border-color: var(--verd-200);
  background: var(--verd-50);
}

.espai-nav__enllac.router-link-exact-active {
  background: var(--verd-700);
  border-color: var(--verd-700);
  color: #fff;
}

.espai-panell {
  margin-top: 14px;
  padding: 28px 32px 32px;
  background: var(--color-superficie, #fff);
  border: 1px solid var(--color-vora, #e3e5de);
  border-radius: var(--radi-lg, 16px);
  box-shadow: var(--ombra-1);
}

.espai-panell__titol {
  margin-bottom: 18px;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-text-fort, #1a2635);
}

.espai-panell__properament {
  color: var(--color-text-secundari);
}

@media (prefers-reduced-motion: reduce) {
  .espai-nav__enllac {
    transition: none;
  }
}

@media (max-width: 768px) {
  .espai-cos {
    padding: 18px 12px 32px;
  }

  .espai-panell {
    padding: 22px 20px 26px;
  }
}
</style>
