// Seccions de l'espai d'usuari, per ordre de les pestanyes. Cadascuna té la seva
// adreça (/espai/dades…), i la ruta només accepta aquestes.
export const SECCIONS_ESPAI = ['dades', 'seguretat', 'puntuacions', 'aportacions'] as const
export type SeccioEspai = (typeof SECCIONS_ESPAI)[number]

export const RUTA_ESPAI = `/espai/:seccio(${SECCIONS_ESPAI.join('|')})`
