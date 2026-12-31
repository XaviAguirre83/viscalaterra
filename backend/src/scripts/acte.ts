import type { EsdevenimentCru } from './agenda-comu'

// Un acte tal com surt d'una font, abans de la taula intermèdia (agenda-recull.ts).
export type Acte = EsdevenimentCru & {
  // La font només diu fins quan dura l'acte.
  iniciDesconegut?: boolean
}
