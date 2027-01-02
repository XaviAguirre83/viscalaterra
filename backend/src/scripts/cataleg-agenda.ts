// Catàleg Què? de l'Agenda amb les etiquetes en català, per als botons del bot
// de Telegram. Còpia de TEMES_AGENDA (frontend/src/data/categories.ts) i de
// `que.agenda` (i18n/locales/ca.json): el backend no pot importar el frontend.
// Si es toca el catàleg, cal actualitzar també aquest fitxer.

export interface TemaAgenda {
  codi: string
  nom: string
  subtemes: { codi: string; nom: string }[]
}

export const CATALEG_AGENDA: TemaAgenda[] = [
  {
    codi: 'activitats',
    nom: 'Activitats',
    subtemes: [
      { codi: 'acte-benefic', nom: 'Acte benèfic' },
      { codi: 'benestar', nom: 'Benestar' },
      { codi: 'curs', nom: 'Curs' },
      { codi: 'formacio', nom: 'Formació' },
      { codi: 'jocs', nom: 'Jocs' },
      { codi: 'taller', nom: 'Taller' },
    ],
  },
  {
    codi: 'cultura-popular',
    nom: 'Cultura popular',
    subtemes: [
      { codi: 'acte-religios', nom: 'Acte religiós' },
      { codi: 'ball-bastons', nom: 'Ball de bastons' },
      { codi: 'sardanes', nom: 'Ballada de sardanes' },
      { codi: 'correfoc', nom: 'Correfoc' },
      { codi: 'festa', nom: 'Festa' },
      { codi: 'focs-artificials', nom: 'Focs artificials' },
      { codi: 'trabucaires', nom: 'Trabucaires' },
      { codi: 'trobada-castellera', nom: 'Trobada castellera' },
      { codi: 'trobada-gegants', nom: 'Trobada de gegants' },
    ],
  },
  {
    codi: 'divulgacio',
    nom: 'Divulgació',
    subtemes: [
      { codi: 'exposicio', nom: 'Exposició' },
      { codi: 'visita-guiada', nom: 'Visita guiada' },
      { codi: 'xerrada', nom: 'Xerrada' },
    ],
  },
  {
    codi: 'esports',
    nom: 'Esports',
    subtemes: [
      { codi: 'caminada-popular', nom: 'Caminada popular' },
      { codi: 'cursa-popular', nom: 'Cursa popular' },
      { codi: 'esports-neu', nom: 'Esports de neu' },
      { codi: 'partit', nom: 'Partit' },
      { codi: 'patinatge-gel', nom: 'Patinatge sobre gel' },
      { codi: 'torneig', nom: 'Torneig' },
      { codi: 'torneig-escacs', nom: "Torneig d'escacs" },
    ],
  },
  {
    codi: 'fires-mercats',
    nom: 'Fires i mercats',
    subtemes: [
      { codi: 'fira-artesania', nom: "Fira d'artesania" },
      { codi: 'fira-nadal', nom: 'Fira de Nadal' },
      { codi: 'fira-gastronomica', nom: 'Fira gastronòmica' },
      { codi: 'fira-medieval', nom: 'Fira/mercat medieval' },
      { codi: 'mercat-setmanal', nom: 'Mercat setmanal' },
    ],
  },
  {
    codi: 'espectacles',
    nom: 'Música i espectacles',
    subtemes: [
      { codi: 'ball', nom: 'Ball' },
      { codi: 'cinema', nom: 'Cinema' },
      { codi: 'cinema-fresca', nom: 'Cinema a la fresca' },
      { codi: 'concert', nom: 'Concert' },
      { codi: 'dansa', nom: 'Dansa' },
      { codi: 'performance', nom: 'Performance' },
      { codi: 'teatre', nom: 'Teatre' },
    ],
  },
  {
    codi: 'nens',
    nom: 'Nens i família',
    subtemes: [
      { codi: 'animacio-infantil', nom: 'Animació infantil' },
      { codi: 'circ', nom: 'Circ' },
      { codi: 'contacontes', nom: 'Contacontes' },
      { codi: 'festa-escuma', nom: "Festa de l'escuma" },
      { codi: 'gincana', nom: 'Gincana' },
      { codi: 'inflables', nom: 'Inflables' },
      { codi: 'magia', nom: 'Màgia' },
      { codi: 'pallassos', nom: 'Pallassos' },
      { codi: 'taller-infantil', nom: 'Taller infantil' },
      { codi: 'teatre-infantil', nom: 'Teatre infantil' },
      { codi: 'titelles', nom: 'Titelles' },
    ],
  },
  {
    codi: 'social-culinari',
    nom: 'Social i culinari',
    subtemes: [
      { codi: 'botifarrada-popular', nom: 'Botifarrada popular' },
      { codi: 'calcotada-popular', nom: 'Calçotada popular' },
      { codi: 'cata-olis', nom: "Cata d'olis" },
      { codi: 'cata-vermut', nom: 'Cata de vermut' },
      { codi: 'cata-vins', nom: 'Cata de vins' },
      { codi: 'paellada-popular', nom: 'Paellada popular' },
      { codi: 'rifes', nom: 'Rifes' },
      { codi: 'trobada-social', nom: 'Trobada social' },
      { codi: 'xocolatada', nom: 'Xocolatada' },
    ],
  },
]
