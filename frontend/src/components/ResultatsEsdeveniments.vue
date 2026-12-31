<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEsdevenimentsStore, type Esdeveniment } from '@/stores/esdeveniments'
import { useRedimensionaResultats } from '@/composables/useRedimensionaResultats'
import { useFinalAlineat } from '@/composables/useFinalAlineat'
import { infoSubtema } from '@/data/categories'
import { COLOR_FALLBACK, COLOR_TEMA, ICONA_TEMA } from '@/data/estilTemes'

// El separador arrossegable és comú amb ResultatsLlocs.vue (useRedimensionaResultats):
// Llocs i Agenda es comporten igual en canviar de secció. El que canvia és el
// contingut: aquí no hi ha Què? (categoria) ni coordenades, i l'eix natural
// d'Agenda és el temps, no el municipi — per això s'agrupa per data, no per
// municipi.
const esdeveniments = useEsdevenimentsStore()
const { locale, t } = useI18n()
const {
  collapsat,
  seccio,
  capcalera,
  arrossegant,
  estilAlcada,
  percentLlista,
  iniciaGest,
  filtraClic,
  teclaAgafador,
} = useRedimensionaResultats(
  computed(() => esdeveniments.fraccioLlista),
  esdeveniments.defineixFraccioLlista
)
// En mòbil, la llista s'atura sempre amb un esdeveniment sencer sota la data
// (scroll-snap, al CSS); això hi fa arribar també els últims.
const { finestra: cos, llista, farciment } = useFinalAlineat('.resultats__fila')

const formatData = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' })
// Les hores són opcionals. En un esdeveniment de diversos dies cada hora va al
// costat de la seva data, perquè "10:00 – 13:00" no sembli l'horari diari.
function liniaData(e: Esdeveniment): string {
  const inici = formatData.format(new Date(e.dataInici))
  if (e.dataInici === e.dataFi) {
    const hores = [e.horaInici, e.horaFi].filter(Boolean).join(' – ')
    return hores ? `${inici} · ${hores}` : inici
  }
  const fi = formatData.format(new Date(e.dataFi))
  const ambHora = (data: string, hora: string | null) => (hora ? `${data} · ${hora}` : data)
  return `${ambHora(inici, e.horaInici)} – ${ambHora(fi, e.horaFi)}`
}

// Agrupem per data d'inici (ja ve ordenat del backend): dins d'un mateix dia,
// els esdeveniments es llisten junts.
const grups = computed(() => {
  const m = new Map<string, Esdeveniment[]>()
  for (const e of esdeveniments.visibles) {
    const arr = m.get(e.dataInici) ?? []
    arr.push(e)
    m.set(e.dataInici, arr)
  }
  return [...m.entries()].map(([data, items]) => ({
    data,
    titol: formatData.format(new Date(data)),
    items,
  }))
})

function liniaMunicipi(e: Esdeveniment): string {
  const prov = e.provinciaNom ? ` (${e.provinciaNom})` : ''
  const municipi = e.municipiNom ? `${e.municipiNom}${prov}` : t('cercaAgenda.senseMunicipi')
  return e.llocNom && e.llocNom !== e.municipiNom ? `${municipi} · ${e.llocNom}` : municipi
}

// Etiquetes Tema › Subtema de cada esdeveniment (p. ex. per distingir d'un
// cop d'ull «Esport popular Vielha» d'un «Torneig d'escacs»), sobretot útil
// quan el Què? triat és un tema sencer amb diversos subtemes a dins.
function etiquetesTema(e: Esdeveniment) {
  return e.subtemes
    .map((codi) => infoSubtema(codi, 'agenda'))
    .filter((info) => info !== null)
    .map((info) => ({
      tema: info.temaCodi,
      text: info.subtemaClau ? `${t(info.temaClau)} › ${t(info.subtemaClau)}` : t(info.temaClau),
    }))
}

function estilTema(codi: string): Record<string, string> {
  return { '--tema-base': COLOR_TEMA[codi] ?? COLOR_FALLBACK }
}
</script>

<template>
  <section
    ref="seccio"
    class="resultats"
    :class="{ 'resultats--collapsat': collapsat, 'resultats--arrossegant': arrossegant }"
    :style="estilAlcada"
    :aria-label="$t('cercaAgenda.titol')"
  >
    <div ref="capcalera" class="resultats__capcalera">
      <header class="resultats__cap" @pointerdown="iniciaGest" @click.capture="filtraClic">
        <div
          class="resultats__agafador"
          role="separator"
          tabindex="0"
          aria-orientation="horizontal"
          aria-controls="resultats-agenda-cos"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="percentLlista"
          :aria-label="$t('cercaAgenda.redimensiona')"
          :title="$t('cercaAgenda.redimensiona')"
          @keydown="teclaAgafador"
        />
        <button
          type="button"
          class="resultats__toggle"
          :aria-expanded="!collapsat"
          aria-controls="resultats-agenda-cos"
          @click="collapsat = !collapsat"
        >
          <span class="resultats__fletxa" :class="{ 'resultats__fletxa--obert': !collapsat }"
            >▾</span
          >
          <span class="resultats__recompte">
            <template v-if="esdeveniments.carregant">{{ $t('cercaLlocs.cercant') }}</template>
            <template v-else>
              {{
                $t(
                  'cercaAgenda.resultats',
                  { n: esdeveniments.visibles.length },
                  esdeveniments.visibles.length
                )
              }}
              <span
                v-if="esdeveniments.totaCatalunya && !esdeveniments.error"
                class="resultats__abast"
                >{{ $t('cercaLlocs.totaCatalunya') }}</span
              >
            </template>
          </span>
        </button>
        <button
          type="button"
          class="resultats__neteja"
          :aria-label="$t('on.neteja')"
          @click="esdeveniments.neteja()"
        >
          ✕
        </button>
      </header>
      <div
        v-if="!esdeveniments.carregant && esdeveniments.temesPresents.length > 0"
        class="resultats__temes"
        role="group"
        :aria-label="$t('cercaAgenda.filtraPerTema')"
      >
        <button
          v-for="tema in esdeveniments.temesPresents"
          :key="tema.codi"
          type="button"
          class="resultats__tema"
          :style="estilTema(tema.codi)"
          :aria-pressed="esdeveniments.temesTriats.has(tema.codi)"
          @click="esdeveniments.alternaTema(tema.codi)"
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
    </div>

    <div
      v-show="!collapsat"
      id="resultats-agenda-cos"
      ref="cos"
      class="resultats__cos"
      :style="{ paddingBottom: `${farciment}px` }"
    >
      <p v-if="esdeveniments.carregant" class="resultats__estat">{{ $t('cercaLlocs.cercant') }}</p>
      <p v-else-if="esdeveniments.error" class="resultats__estat resultats__estat--error">
        {{ $t('cercaLlocs.error') }}
      </p>
      <p v-else-if="esdeveniments.total === 0" class="resultats__estat">
        {{ $t('cercaAgenda.capResultat') }}
      </p>
      <ul v-else ref="llista" class="resultats__llista">
        <template v-for="grup in grups" :key="grup.data">
          <li class="resultats__municipi">{{ grup.titol }}</li>
          <li v-for="e in grup.items" :key="e.id" class="resultats__fila">
            <div class="resultats__capdamunt">
              <span class="resultats__nom">{{ e.titol }}</span>
            </div>
            <p v-if="e.subtemes.length > 0" class="resultats__etiquetes">
              <span
                v-for="et in etiquetesTema(e)"
                :key="et.text"
                class="resultats__etiqueta"
                :style="estilTema(et.tema)"
                >{{ et.text }}</span
              >
            </p>
            <p class="resultats__ubicacio">
              <span class="resultats__linia">{{ liniaData(e) }}</span>
              <span class="resultats__linia">{{ liniaMunicipi(e) }}</span>
            </p>
            <a
              v-if="e.fontUrl"
              class="resultats__font"
              :href="e.fontUrl"
              target="_blank"
              rel="noopener noreferrer"
              :title="e.fontNom || e.fontUrl"
            >
              {{ $t('cercaLlocs.font') }}: {{ e.fontNom || e.fontUrl }} ↗
            </a>
          </li>
        </template>
      </ul>
    </div>
  </section>
</template>

<style scoped>
/* Idèntic a ResultatsLlocs.vue: mateixa presentació visual per a les dues
   seccions. Si en algun moment calgués un ajust propi, es desacobla aquí.
   De propi: els temes i, en mòbil, l'encaix de la llista en desplaçar-la. */
.resultats {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: 42%;
  background: var(--color-superficie, #ffffff);
  border-top: 1px solid var(--color-vora, #e3e5de);
}

.resultats--collapsat {
  max-height: none;
}

.resultats__capcalera {
  flex: 0 0 auto;
}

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

.resultats__cap {
  position: relative;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 8px 0 4px;
  height: 40px;
  border-bottom: 1px solid var(--color-vora, #eceeea);
  cursor: row-resize;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}

.resultats__agafador {
  position: absolute;
  top: 2px;
  left: 50%;
  z-index: 1;
  width: 48px;
  height: 10px;
  transform: translateX(-50%);
  border-radius: var(--radi-pastilla);
}

.resultats__agafador::before {
  content: '';
  position: absolute;
  top: 3px;
  left: 6px;
  right: 6px;
  height: 4px;
  border-radius: var(--radi-pastilla);
  background: var(--color-vora-forta);
  transition: background var(--mou-rapid);
}

.resultats__cap:hover .resultats__agafador::before,
.resultats--arrossegant .resultats__agafador::before {
  background: var(--color-marca);
}

.resultats__toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 8px;
  border: none;
  background: none;
  font: inherit;
  color: var(--color-text, #1a2635);
  cursor: inherit;
}

.resultats__fletxa {
  font-size: 0.7rem;
  color: var(--color-text-secundari, #737373);
  transition: transform var(--mou-rapid, 0.15s) ease;
}

.resultats__fletxa--obert {
  transform: rotate(180deg);
}

.resultats__recompte {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--text-sm);
  font-weight: 700;
}

.resultats__abast {
  font-weight: 400;
  color: var(--color-text-secundari, #737373);
}

.resultats__neteja {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: var(--radi-sm, 8px);
  background: none;
  color: var(--color-text-secundari, #999);
  font-size: 0.95rem;
  cursor: pointer;
  transition:
    background var(--mou-rapid, 0.13s),
    color var(--mou-rapid, 0.13s);
}

.resultats__neteja:hover {
  background: var(--color-marca-clar, #f0f4f0);
  color: var(--color-marca, #2d6a2d);
}

.resultats__cos {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.resultats__estat {
  padding: 16px;
  font-size: var(--text-sm);
  color: var(--color-text-secundari, #737373);
}

.resultats__estat--error {
  color: #b32d2d;
}

.resultats__llista {
  list-style: none;
  margin: 0;
  padding: 0;
}

.resultats__municipi {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 5px 14px 3px;
  background: var(--color-superficie, #fff);
  font-size: var(--text-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--color-text-secundari, #737373);
  border-bottom: 1px solid #f0f0ec;
}

.resultats__fila {
  border-bottom: 1px solid #f4f4f0;
  padding: 7px 14px 10px;
}

.resultats__capdamunt {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.resultats__nom {
  min-width: 0;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text, #222);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resultats__etiquetes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 3px 0 0;
  padding-left: 2px;
}

.resultats__etiqueta {
  padding: 1px 7px;
  border-radius: var(--radi-pastilla, 999px);
  background: color-mix(in srgb, var(--tema-base) 12%, #fff);
  color: color-mix(in srgb, var(--tema-base) 72%, #111);
  font-size: var(--text-xs);
  line-height: 1.5;
  white-space: nowrap;
}

.resultats__ubicacio {
  display: block;
  margin: 0;
  padding-left: 2px;
  color: var(--color-text-secundari, #6a6f68);
}

.resultats__linia {
  display: block;
  font-size: var(--text-xs);
  line-height: 1.45;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resultats__font {
  display: block;
  margin-top: 4px;
  padding-left: 2px;
  font-size: var(--text-xs);
  color: var(--color-marca, #2d6a2d);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.resultats__font:hover {
  text-decoration: underline;
}

@media (max-width: 768px) {
  .resultats {
    max-height: 44%;
  }

  /* En aturar-se, l'esdeveniment de dalt queda sencer i arran de la data
     enganxada: per això la data té una alçada fixa, la mateixa que es descompta. */
  .resultats__cos {
    --alt-data: 1.75rem;
    scroll-snap-type: y mandatory;
    scroll-padding-top: var(--alt-data);
  }

  .resultats__municipi {
    box-sizing: border-box;
    height: var(--alt-data);
  }

  .resultats__fila {
    scroll-snap-align: start;
  }
}
</style>
