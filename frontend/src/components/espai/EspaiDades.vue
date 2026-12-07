<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

// Dades del compte, només de lectura. Venen de la sessió (/api/auth/jo).
const auth = useAuthStore()
const { locale } = useI18n()

// Data d'alta en l'idioma de la interfície (p. ex. «6 de desembre del 2026»).
const dataAlta = computed(() => {
  const data = new Date(auth.usuari?.creat_en ?? '')
  if (Number.isNaN(data.getTime())) return '—'
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }).format(data)
})
</script>

<template>
  <dl v-if="auth.usuari" class="espai-dades">
    <div class="espai-dades__fila">
      <dt>{{ $t('auth.nom') }}</dt>
      <dd>{{ auth.usuari.nom }}</dd>
    </div>
    <div class="espai-dades__fila">
      <dt>{{ $t('auth.email') }}</dt>
      <dd>{{ auth.usuari.email }}</dd>
    </div>
    <div class="espai-dades__fila">
      <dt>{{ $t('espai.dataAlta') }}</dt>
      <dd>{{ dataAlta }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.espai-dades {
  display: grid;
  gap: 14px;
}

.espai-dades__fila {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 12px;
  align-items: baseline;
}

dt {
  font-size: var(--text-sm);
  color: var(--color-text-secundari);
}

dd {
  color: var(--color-text-fort, #1a2635);
  font-weight: 600;
  /* Un correu llarg no ha d'eixamplar la targeta en mòbil */
  overflow-wrap: anywhere;
}

@media (max-width: 768px) {
  .espai-dades__fila {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>
