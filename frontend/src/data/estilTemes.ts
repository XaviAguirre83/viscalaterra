// Color i icona de cada tema del Què?, compartits pel panell (TabQue) i pels
// resultats de Llocs i d'Agenda (etiquetes i subfiltre).

// Color base per tema. Cada tema té el seu (barra recta i estats de selecció),
// igual que cada província al panell On?. Els tons parcial/hover/vora es deriven
// del base per CSS (color-mix), com les variables --prov-* del TabOn. Els temes
// que surten a Llocs i a Agenda (`esports`, `nens`) hi comparteixen color i icona.
export const COLOR_TEMA: Record<string, string> = {
  esports: '#2b6cb0', // blau
  nens: '#d9701f', // taronja
  // Llocs
  'aire-lliure': '#2c9a9a', // turquesa
  patrimoni: '#8a6a3a', // bronze
  natura: '#2f855a', // verd
  'equipaments-publics': '#586372', // pissarra
  salut: '#bf3d7f', // rosa
  emergencies: '#cf3430', // vermell
  administracio: '#5a5fd0', // indi
  justicia: '#7a4fb5', // violeta
  // Agenda
  activitats: '#2492cc', // blau clar
  'social-culinari': '#22262b', // negre
  'cultura-popular': '#a8323e', // carmí
  espectacles: '#8e3a8c', // pruna
  'fires-mercats': '#7c6f1d', // oliva
  divulgacio: '#1f7a7a', // verd petroli
}
export const COLOR_FALLBACK = '#2d6a2d'

// El color del tema com a variable CSS, per a botons i etiquetes.
export function estilTema(codi: string): Record<string, string> {
  return { '--tema-base': COLOR_TEMA[codi] ?? COLOR_FALLBACK }
}

// Icona per tema (trazats Lucide, estil de línia). Es dibuixen amb
// stroke="currentColor", així prenen el color de la secció (com el menú principal).
export const ICONA_TEMA: Record<string, string[]> = {
  esports: [
    'M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z',
    'm2.5 21.5 1.4-1.4',
    'm20.1 3.9 1.4-1.4',
    'M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z',
    'm9.6 14.4 4.8-4.8',
  ],
  nens: [
    'M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5',
    'M15 12h.01',
    'M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1',
    'M9 12h.01',
  ],
  'aire-lliure': [
    'M2 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'm14 5 3-3 3 3',
    'm14 10 3-3 3 3',
    'M17 14V2',
    'M17 14H7l-5 8h20Z',
    'M8 14v8',
    'm9 14 5 8',
  ],
  patrimoni: [
    'M10 5V3',
    'M14 5V3',
    'M15 21v-3a3 3 0 0 0-6 0v3',
    'M18 3v8',
    'M18 5H6',
    'M22 11H2',
    'M22 9v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9',
    'M6 3v8',
  ],
  natura: ['m8 3 4 8 5-5 5 15H2L8 3z'],
  'equipaments-publics': [
    'M7 12h13a1 1 0 0 1 1 1 5 5 0 0 1-5 5h-.598a.5.5 0 0 0-.424.765l1.544 2.47a.5.5 0 0 1-.424.765H5.402a.5.5 0 0 1-.424-.765L7 18',
    'M8 18a5 5 0 0 1-5-5V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8',
  ],
  salut: [
    'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
    'M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27',
  ],
  emergencies: [
    'M7 18v-6a5 5 0 1 1 10 0v6',
    'M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z',
    'M21 12h1',
    'M18.5 4.5 18 5',
    'M2 12h1',
    'M12 2v1',
    'm4.929 4.929.707.707',
    'M12 12v6',
  ],
  administracio: [
    'M10 18v-7',
    'M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z',
    'M14 18v-7',
    'M18 18v-7',
    'M3 22h18',
    'M6 18v-7',
  ],
  justicia: [
    'M12 3v18',
    'm19 8 3 8a5 5 0 0 1-6 0zV7',
    'M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1',
    'm5 8 3 8a5 5 0 0 1-6 0zV7',
    'M7 21h10',
  ],
  // Paleta de pintor (Lucide «palette»)
  activitats: [
    'M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z',
    'M13.5 6.5h.01',
    'M17.5 10.5h.01',
    'M6.5 12.5h.01',
    'M8.5 7.5h.01',
  ],
  // Grup de persones (Lucide «users»)
  'social-culinari': [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
    'M16 3.128a4 4 0 0 1 0 7.744',
    'M22 21v-2a4 4 0 0 0-3-3.87',
  ],
  'cultura-popular': [
    'M5.8 11.3 2 22l10.7-3.79',
    'M4 3h.01',
    'M22 8h.01',
    'M15 2h.01',
    'M22 20h.01',
    'm22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10',
    'm22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17',
    'm11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7',
    'M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z',
  ],
  espectacles: [
    'M10 11h.01',
    'M14 6h.01',
    'M18 6h.01',
    'M6.5 13.1h.01',
    'M22 5c0 9-4 12-6 12s-6-3-6-12c0-2 2-3 6-3s6 1 6 3',
    'M17.4 9.9c-.8.8-2 .8-2.8 0',
    'M10.1 7.1C9 7.2 7.7 7.7 6 8.6c-3.5 2-4.7 3.9-3.7 5.6 4.5 7.8 9.5 8.4 11.2 7.4.9-.5 1.9-2.1 1.9-4.7',
    'M9.1 16.5c.3-1.1 1.4-1.7 2.4-1.4',
  ],
  'fires-mercats': [
    'M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5',
    'M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244',
    'M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05',
  ],
  divulgacio: [
    'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5',
    'M9 18h6',
    'M10 22h4',
  ],
}
