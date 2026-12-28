<script setup lang="ts">
import { useRouter } from 'vue-router'
import PanellFiltres from '@/components/filtres/PanellFiltres.vue'
import iconaGeoderia from '@/assets/geoderia.webp'
import iconaCapitals from '@/assets/comarques-i-capitals.webp'

// Menú de la secció Jocs: una targeta per joc, per ordre d'arribada. Geodèria
// i Comarques i capitals són jugables; la resta (EscutMaster, BanderaMaster) es
// mostren com a "properament" perquè es vegi cap on creix la secció. Un joc amb
// `imatge` (icona gran que ja porta el nom) la fa servir de botó, sense «Juga-hi».
const router = useRouter()

const JOCS = [
  { id: 'geofreak', imatge: iconaGeoderia, ruta: '/jocs/geoderia', disponible: true },
  {
    id: 'capitalComarca',
    imatge: iconaCapitals,
    ruta: '/jocs/capital-comarca',
    disponible: true,
  },
  { id: 'escutmaster', icona: '🛡️', ruta: null, disponible: false },
  { id: 'banderamaster', icona: '🚩', ruta: null, disponible: false },
] as const

function obreJoc(joc: (typeof JOCS)[number]) {
  if (joc.disponible && joc.ruta) router.push(joc.ruta)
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
          :class="{
            'jocs-targeta--inactiva': !joc.disponible,
            'jocs-targeta--imatge': 'imatge' in joc,
          }"
          :disabled="!joc.disponible"
          @click="obreJoc(joc)"
        >
          <img
            v-if="'imatge' in joc"
            class="jocs-targeta__imatge"
            :src="joc.imatge"
            :alt="$t(`jocs.${joc.id}.nom`)"
            width="702"
            height="732"
          />
          <template v-else>
            <span class="jocs-targeta__icona" aria-hidden="true">{{ joc.icona }}</span>
            <span class="jocs-targeta__nom">{{ $t(`jocs.${joc.id}.nom`) }}</span>
          </template>
          <span class="jocs-targeta__desc">{{ $t(`jocs.${joc.id}.desc`) }}</span>
          <span v-if="joc.disponible && !('imatge' in joc)" class="jocs-targeta__cta"
            >{{ $t('jocs.juga') }}
            <span class="jocs-targeta__fletxa" aria-hidden="true">→</span></span
          >
          <span v-else-if="!joc.disponible" class="jocs-targeta__badge">{{
            $t('jocs.properament')
          }}</span>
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

.jocs-targeta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 28px 20px 26px;
  background: var(--color-superficie, #fff);
  border: 1px solid var(--color-vora, #e2e6ea);
  border-radius: var(--radi-lg, 16px);
  box-shadow: var(--ombra-1);
  font: inherit;
  cursor: pointer;
  text-align: center;
  transition:
    transform var(--mou-mig, 0.2s),
    box-shadow var(--mou-mig, 0.2s),
    border-color var(--mou-mig, 0.2s);
  animation: targeta-entra 0.45s cubic-bezier(0.2, 0, 0, 1) backwards;
}

/* Entrada escalonada de les targetes */
.jocs-targeta:nth-child(2) {
  animation-delay: 0.07s;
}
.jocs-targeta:nth-child(3) {
  animation-delay: 0.14s;
}
.jocs-targeta:nth-child(4) {
  animation-delay: 0.21s;
}

@keyframes targeta-entra {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}

.jocs-targeta:not(:disabled):hover {
  transform: translateY(-4px);
  border-color: var(--verd-200, #bdd5bd);
  box-shadow: var(--ombra-3, 0 10px 24px rgba(26, 38, 53, 0.14));
}

.jocs-targeta--inactiva {
  cursor: default;
  opacity: 0.72;
}

.jocs-targeta__icona {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  font-size: 2.3rem;
  border-radius: 24px;
  background: linear-gradient(145deg, var(--verd-50, #f0f4f0), var(--verd-100, #dfe9df));
  box-shadow: inset 0 0 0 1px rgba(45, 106, 45, 0.1);
  transition: transform var(--mou-pop, 0.25s);
}

.jocs-targeta:not(:disabled):hover .jocs-targeta__icona {
  transform: scale(1.1) rotate(-4deg);
}

.jocs-targeta--inactiva .jocs-targeta__icona {
  background: var(--pedra-150, #edefe9);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.05);
  filter: grayscale(0.6);
}

/* La icona sencera és el botó: sense marc ni fons de targeta */
.jocs-targeta--imatge {
  justify-content: center;
  padding: 0 8px;
  background: none;
  border-color: transparent;
  box-shadow: none;
}

.jocs-targeta--imatge:not(:disabled):hover {
  border-color: transparent;
  box-shadow: none;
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

.jocs-targeta__nom {
  font-family: var(--font-display);
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--color-text-fort, #1a2635);
}

.jocs-targeta__desc {
  font-size: var(--text-sm);
  color: var(--color-text-secundari, #737373);
  line-height: 1.4;
}

.jocs-targeta__cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding: 8px 22px;
  border-radius: var(--radi-pastilla, 18px);
  background: var(--color-marca, #2d6a2d);
  color: #fff;
  font-size: 0.85rem;
  font-weight: 700;
  box-shadow: 0 2px 10px rgba(45, 106, 45, 0.35);
  transition: background var(--mou-rapid, 0.15s);
}

.jocs-targeta__fletxa {
  transition: transform var(--mou-mig, 0.2s);
}

.jocs-targeta:not(:disabled):hover .jocs-targeta__cta {
  background: var(--color-marca-fosc, #1e4e1e);
}

.jocs-targeta:not(:disabled):hover .jocs-targeta__fletxa {
  transform: translateX(3px);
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

  .jocs-targeta:not(:disabled):hover {
    transform: none;
  }

  .jocs-targeta:not(:disabled):hover .jocs-targeta__icona,
  .jocs-targeta:not(:disabled):hover .jocs-targeta__imatge,
  .jocs-targeta:not(:disabled):hover .jocs-targeta__fletxa {
    transform: none;
  }
}
</style>
