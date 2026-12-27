import { createRouter, createWebHistory } from 'vue-router'
import { guardaSessio } from './sessio'
import { RUTA_ESPAI } from './espai'

// Vista placeholder per a seccions encara no desenvolupades (amb o sense mapa).
const placeholder = () => import('@/views/VistaPlaceholder.vue')

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/llocs' },
    // Llocs (atemporal: On?/Què?) i Agenda (temporal: On?/Què?/Quan?) comparteixen
    // vista (mapa + filtres); el panell decideix si mostra el tab Quan? segons la secció.
    { path: '/llocs', name: 'llocs', component: () => import('@/views/ExploradorView.vue') },
    { path: '/agenda', name: 'agenda', component: () => import('@/views/ExploradorView.vue') },
    { path: '/cerca', redirect: '/llocs' }, // compatibilitat amb enllaços antics

    // Seccions que requereixen el mapa (en construcció)
    { path: '/anuncis', name: 'anuncis', component: placeholder, props: { ambMapa: true } },
    {
      path: '/fet-a-la-terra',
      name: 'fet-a-la-terra',
      component: placeholder,
      props: { ambMapa: true },
    },
    { path: '/jocs', name: 'jocs', component: () => import('@/views/JocsView.vue') },
    {
      path: '/jocs/geoderia',
      name: 'geoderia',
      component: () => import('@/views/GeoFreakView.vue'),
    },
    { path: '/jocs/geofreak', redirect: '/jocs/geoderia' }, // el nom antic del joc
    {
      path: '/jocs/capital-comarca',
      name: 'capital-comarca',
      component: () => import('@/views/CapitalComarcaView.vue'),
    },

    // Seccions que no requereixen el mapa (en construcció)
    {
      path: '/merchandising',
      name: 'merchandising',
      component: placeholder,
      props: { ambMapa: false },
    },
    { path: '/sobre', name: 'sobre', component: placeholder, props: { ambMapa: false } },
    { path: '/contacte', name: 'contacte', component: placeholder, props: { ambMapa: false } },
    // Sense paràmetre, l'índex dels textos legals; amb paràmetre, el text.
    {
      path: '/legal/:text(avis-legal|privacitat|cookies|condicions)?',
      name: 'legal',
      component: () => import('@/views/LegalView.vue'),
    },
    { path: '/legal/:resta(.*)', redirect: '/legal' },
    {
      path: '/suggeriments',
      name: 'suggeriments',
      component: placeholder,
      props: { ambMapa: false },
    },

    // Espai d'usuari (des del menú d'usuari, no del menú principal), només amb
    // sessió: vegeu router/sessio.ts. Una pestanya per secció (router/espai.ts).
    { path: '/espai', redirect: '/espai/dades' },
    {
      path: RUTA_ESPAI,
      name: 'espai',
      component: () => import('@/views/EspaiView.vue'),
      meta: { requereixSessio: true },
    },
    { path: '/espai/:resta(.*)', redirect: '/espai/dades' },
  ],
})

router.beforeEach(guardaSessio)

export default router
