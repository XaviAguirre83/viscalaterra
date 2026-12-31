// Catàlegs de categories del filtre Què? — temes amb subtemes. Llocs i Agenda
// en tenen un cadascun (el Què? i el cercador ràpid mostren el de la secció
// activa; vegeu el store filtres):
//   - Llocs: espais i serveis públics accessibles en qualsevol moment o en el seu
//     horari d'obertura (bancs, fonts, parcs, ajuntaments…). Mai negocis privats.
//   - Agenda: esdeveniments amb data de celebració, que comencen i acaben (un
//     partit, un torneig d'escacs, una trobada castellera…).
//
// NOTA fonts (2026-07-24): els Agents Rurals / guardes forestals NO tenen
// inventari obert de seus com a PUNTS (s'organitzen per àrees/polígons) →
// candidats al model d'àrees futur, no a `llocs`. Vegeu memòria project_llocs_cerca.
// Llistes provisionals: les definitives dependran de les fonts de dades obertes.
// Per afegir/treure: edita aquest fitxer i la secció "que" dels locales (ca/es/en);
// les claus de l'Agenda van sota "que.agenda". Els codis de subtema són únics
// entre tots dos catàlegs.
//
// CONVENCIÓ — etiqueta genèrica a nivell de tema (2026-12-21): un esdeveniment
// pot no encaixar en cap subtema concret però sí clarament en un tema sencer
// (p. ex. «Esport popular Vielha e Mijaran»: basquet+tennis taula+bàdminton+
// futbol sala+voleibol en obert, cap subtema d'esports hi escau). En aquest
// cas, `esdeveniments_subtemes.subtema_codi` pot guardar directament el codi
// d'un TEMA (p. ex. 'esports') en lloc d'un subtema — cap codi de tema
// col·lideix amb cap codi de subtema (verificat), així no hi ha ambigüitat.
// Pendent per quan el filtre Què? de l'Agenda es connecti de debò a la cerca
// (vegeu backend/src/routes/esdeveniments.ts): seleccionar el tema sencer ja
// té UI pròpia (`seleccionaTema`/`estatTema` a stores/filtres.ts) — cal que
// aquesta selecció "tema complet" inclogui també el codi del tema a la
// consulta, perquè aquests genèrics hi apareguin; seleccionar només un
// subtema concret (p. ex. «Torneig») NO els ha de fer aparèixer.

export interface Subtema {
  codi: string // identificador únic global (és el que es desa a la selecció)
  clau: string // clau i18n
}

export interface Tema {
  codi: string
  clau: string
  subtemes: Subtema[]
}

export type SeccioCerca = 'llocs' | 'agenda'

export function codisSubtemes(tema: Tema): string[] {
  return tema.subtemes.map((s) => s.codi)
}

// Temes i subtemes ordenats alfabèticament per l'etiqueta en català (l'idioma
// principal de la plataforma), no pel codi intern.
export const TEMES_LLOCS: Tema[] = [
  {
    codi: 'administracio',
    clau: 'que.administracio.titol',
    subtemes: [
      { codi: 'hisenda', clau: 'que.administracio.hisenda' },
      { codi: 'ajuntament', clau: 'que.administracio.ajuntament' },
      { codi: 'oac', clau: 'que.administracio.oac' },
      { codi: 'correus', clau: 'que.administracio.correus' },
      { codi: 'seguretat-social', clau: 'que.administracio.seguretatSocial' },
      { codi: 'oficina-treball', clau: 'que.administracio.oficinaTreball' },
      { codi: 'registre-civil', clau: 'que.administracio.registreCivil' },
    ],
  },
  {
    codi: 'aire-lliure',
    clau: 'que.aireLliure.titol',
    subtemes: [
      { codi: 'barbacoa', clau: 'que.aireLliure.barbacoa' },
      { codi: 'font', clau: 'que.aireLliure.font' },
      { codi: 'mirador', clau: 'que.aireLliure.mirador' },
      { codi: 'picnic', clau: 'que.aireLliure.picnic' },
    ],
  },
  {
    codi: 'emergencies',
    clau: 'que.emergencies.titol',
    subtemes: [
      { codi: 'bombers', clau: 'que.emergencies.bombers' },
      { codi: 'policia-local', clau: 'que.emergencies.policiaLocal' },
      { codi: 'policia-nacional', clau: 'que.emergencies.policiaNacional' },
      { codi: 'mossos', clau: 'que.emergencies.mossos' },
      { codi: 'proteccio-civil', clau: 'que.emergencies.proteccioCivil' },
    ],
  },
  {
    codi: 'equipaments-publics',
    clau: 'que.equipamentsPublics.titol',
    subtemes: [
      { codi: 'bancs', clau: 'que.equipamentsPublics.bancs' },
      { codi: 'dutxes', clau: 'que.equipamentsPublics.dutxes' },
      { codi: 'fonts-aigua', clau: 'que.equipamentsPublics.fontsAigua' },
      { codi: 'wc', clau: 'que.equipamentsPublics.wc' },
      { codi: 'zones-ombra', clau: 'que.equipamentsPublics.zonesOmbra' },
    ],
  },
  {
    codi: 'esports',
    clau: 'que.esports.titol',
    subtemes: [
      { codi: 'gimnas-aire-lliure', clau: 'que.esports.gimnasAireLliure' },
      { codi: 'gimnas-geriatric', clau: 'que.esports.gimnasGeriatric' },
      { codi: 'calistenia', clau: 'que.esports.calistenia' },
      { codi: 'basquet', clau: 'que.esports.basquet' },
      { codi: 'futbol', clau: 'que.esports.futbol' },
      { codi: 'patinatge', clau: 'que.esports.patinatge' },
      { codi: 'petanca', clau: 'que.esports.petanca' },
      { codi: 'tennis', clau: 'que.esports.tennis' },
      { codi: 'skatepark', clau: 'que.esports.skatepark' },
      { codi: 'ping-pong', clau: 'que.esports.pingPong' },
    ],
  },
  {
    codi: 'justicia',
    clau: 'que.justicia.titol',
    // Des de la LO 1/2025 els jutjats unipersonals són seccions dels Tribunals
    // d'Instància (classificació a backend/src/scripts/organs-judicials.ts).
    subtemes: [
      { codi: 'audiencia-provincial', clau: 'que.justicia.audienciaProvincial' },
      { codi: 'centre-penitenciari', clau: 'que.justicia.centrePenitenciari' },
      { codi: 'fiscalia', clau: 'que.justicia.fiscalia' },
      { codi: 'jutjat-guardia', clau: 'que.justicia.guardia' },
      { codi: 'jutjat-pau', clau: 'que.justicia.jutjatPau' },
      { codi: 'seccio-civil', clau: 'que.justicia.civil' },
      { codi: 'seccio-civil-instruccio', clau: 'que.justicia.civilInstruccio' },
      { codi: 'seccio-contenciosa', clau: 'que.justicia.contenciosa' },
      { codi: 'seccio-instruccio', clau: 'que.justicia.instruccio' },
      { codi: 'seccio-familia', clau: 'que.justicia.familia' },
      { codi: 'seccio-menors', clau: 'que.justicia.menors' },
      { codi: 'seccio-vigilancia-penitenciaria', clau: 'que.justicia.vigilanciaPenitenciaria' },
      { codi: 'seccio-violencia-dona', clau: 'que.justicia.violenciaDona' },
      { codi: 'seccio-mercantil', clau: 'que.justicia.mercantil' },
      { codi: 'seccio-penal', clau: 'que.justicia.penal' },
      { codi: 'seccio-social', clau: 'que.justicia.social' },
      { codi: 'orientacio-juridica', clau: 'que.justicia.orientacioJuridica' },
      { codi: 'mediacio', clau: 'que.justicia.mediacio' },
      { codi: 'tsjc', clau: 'que.justicia.tsjc' },
    ],
  },
  {
    codi: 'natura',
    clau: 'que.natura.titol',
    subtemes: [
      { codi: 'cim', clau: 'que.natura.cim' },
      { codi: 'btt', clau: 'que.natura.btt' },
      { codi: 'senderisme', clau: 'que.natura.senderisme' },
      { codi: 'bany-natural', clau: 'que.natura.banyNatural' },
    ],
  },
  {
    codi: 'nens',
    clau: 'que.nens.titol',
    subtemes: [
      { codi: 'gronxadors', clau: 'que.nens.gronxadors' },
      { codi: 'jocs-aigua', clau: 'que.nens.jocsAigua' },
      { codi: 'parc-infantil', clau: 'que.nens.parcInfantil' },
      { codi: 'sorral', clau: 'que.nens.sorral' },
      { codi: 'tirolina', clau: 'que.nens.tirolina' },
      { codi: 'tobogans', clau: 'que.nens.tobogans' },
    ],
  },
  {
    codi: 'patrimoni',
    clau: 'que.patrimoni.titol',
    subtemes: [
      { codi: 'castell', clau: 'que.patrimoni.castell' },
      { codi: 'esglesia', clau: 'que.patrimoni.esglesia' },
      { codi: 'jaciment', clau: 'que.patrimoni.jaciment' },
      { codi: 'monument', clau: 'que.patrimoni.monument' },
    ],
  },
  {
    codi: 'salut',
    clau: 'que.salut.titol',
    subtemes: [
      { codi: 'cap', clau: 'que.salut.cap' },
      { codi: 'cuap', clau: 'que.salut.cuap' },
      { codi: 'dea', clau: 'que.salut.dea' },
      { codi: 'hospital', clau: 'que.salut.hospital' },
    ],
  },
]

// Temes i subtemes ordenats alfabèticament per l'etiqueta en català.
export const TEMES_AGENDA: Tema[] = [
  {
    codi: 'activitats',
    clau: 'que.agenda.activitats.titol',
    subtemes: [
      { codi: 'acte-benefic', clau: 'que.agenda.activitats.acteBenefic' },
      { codi: 'benestar', clau: 'que.agenda.activitats.benestar' },
      { codi: 'curs', clau: 'que.agenda.activitats.curs' },
      { codi: 'formacio', clau: 'que.agenda.activitats.formacio' },
      { codi: 'taller', clau: 'que.agenda.activitats.taller' },
    ],
  },
  {
    codi: 'cultura-popular',
    clau: 'que.agenda.culturaPopular.titol',
    subtemes: [
      { codi: 'acte-religios', clau: 'que.agenda.culturaPopular.acteReligios' },
      { codi: 'ball-bastons', clau: 'que.agenda.culturaPopular.ballBastons' },
      { codi: 'sardanes', clau: 'que.agenda.culturaPopular.sardanes' },
      { codi: 'correfoc', clau: 'que.agenda.culturaPopular.correfoc' },
      { codi: 'festa', clau: 'que.agenda.culturaPopular.festa' },
      { codi: 'focs-artificials', clau: 'que.agenda.culturaPopular.focsArtificials' },
      { codi: 'trabucaires', clau: 'que.agenda.culturaPopular.trabucaires' },
      { codi: 'trobada-castellera', clau: 'que.agenda.culturaPopular.trobadaCastellera' },
      { codi: 'trobada-gegants', clau: 'que.agenda.culturaPopular.trobadaGegants' },
    ],
  },
  {
    codi: 'divulgacio',
    clau: 'que.agenda.divulgacio.titol',
    subtemes: [
      { codi: 'exposicio', clau: 'que.agenda.divulgacio.exposicio' },
      { codi: 'visita-guiada', clau: 'que.agenda.divulgacio.visitaGuiada' },
      { codi: 'xerrada', clau: 'que.agenda.divulgacio.xerrada' },
    ],
  },
  {
    codi: 'esports',
    clau: 'que.agenda.esports.titol',
    subtemes: [
      { codi: 'caminada-popular', clau: 'que.agenda.esports.caminadaPopular' },
      { codi: 'cursa-popular', clau: 'que.agenda.esports.cursaPopular' },
      { codi: 'esports-neu', clau: 'que.agenda.esports.esportsNeu' },
      { codi: 'partit', clau: 'que.agenda.esports.partit' },
      { codi: 'patinatge-gel', clau: 'que.agenda.esports.patinatgeGel' },
      { codi: 'torneig', clau: 'que.agenda.esports.torneig' },
      { codi: 'torneig-escacs', clau: 'que.agenda.esports.torneigEscacs' },
    ],
  },
  {
    codi: 'fires-mercats',
    clau: 'que.agenda.firesMercats.titol',
    subtemes: [
      { codi: 'fira-artesania', clau: 'que.agenda.firesMercats.firaArtesania' },
      { codi: 'fira-nadal', clau: 'que.agenda.firesMercats.firaNadal' },
      { codi: 'fira-gastronomica', clau: 'que.agenda.firesMercats.firaGastronomica' },
      { codi: 'fira-medieval', clau: 'que.agenda.firesMercats.firaMedieval' },
      { codi: 'mercat-setmanal', clau: 'que.agenda.firesMercats.mercatSetmanal' },
    ],
  },
  {
    codi: 'espectacles',
    clau: 'que.agenda.espectacles.titol',
    subtemes: [
      { codi: 'ball', clau: 'que.agenda.espectacles.ball' },
      { codi: 'cinema', clau: 'que.agenda.espectacles.cinema' },
      { codi: 'cinema-fresca', clau: 'que.agenda.espectacles.cinemaFresca' },
      { codi: 'concert', clau: 'que.agenda.espectacles.concert' },
      { codi: 'dansa', clau: 'que.agenda.espectacles.dansa' },
      { codi: 'performance', clau: 'que.agenda.espectacles.performance' },
      { codi: 'teatre', clau: 'que.agenda.espectacles.teatre' },
    ],
  },
  {
    codi: 'nens',
    clau: 'que.agenda.nens.titol',
    subtemes: [
      { codi: 'animacio-infantil', clau: 'que.agenda.nens.animacioInfantil' },
      { codi: 'circ', clau: 'que.agenda.nens.circ' },
      { codi: 'contacontes', clau: 'que.agenda.nens.contacontes' },
      { codi: 'festa-escuma', clau: 'que.agenda.nens.festaEscuma' },
      { codi: 'gincana', clau: 'que.agenda.nens.gincana' },
      { codi: 'inflables', clau: 'que.agenda.nens.inflables' },
      { codi: 'magia', clau: 'que.agenda.nens.magia' },
      { codi: 'pallassos', clau: 'que.agenda.nens.pallassos' },
      { codi: 'taller-infantil', clau: 'que.agenda.nens.tallerInfantil' },
      { codi: 'teatre-infantil', clau: 'que.agenda.nens.teatreInfantil' },
      { codi: 'titelles', clau: 'que.agenda.nens.titelles' },
    ],
  },
  {
    codi: 'social-culinari',
    clau: 'que.agenda.socialCulinari.titol',
    subtemes: [
      { codi: 'botifarrada-popular', clau: 'que.agenda.socialCulinari.botifarradaPopular' },
      { codi: 'calcotada-popular', clau: 'que.agenda.socialCulinari.calcotadaPopular' },
      { codi: 'cata-olis', clau: 'que.agenda.socialCulinari.cataOlis' },
      { codi: 'cata-vermut', clau: 'que.agenda.socialCulinari.cataVermut' },
      { codi: 'cata-vins', clau: 'que.agenda.socialCulinari.cataVins' },
      { codi: 'jocs', clau: 'que.agenda.socialCulinari.jocs' },
      { codi: 'paellada-popular', clau: 'que.agenda.socialCulinari.paelladaPopular' },
      { codi: 'rifes', clau: 'que.agenda.socialCulinari.rifes' },
      { codi: 'trobada-social', clau: 'que.agenda.socialCulinari.trobadaSocial' },
      { codi: 'xocolatada', clau: 'que.agenda.socialCulinari.xocolatada' },
    ],
  },
]

export const TEMES_PER_SECCIO: Record<SeccioCerca, Tema[]> = {
  llocs: TEMES_LLOCS,
  agenda: TEMES_AGENDA,
}

export interface InfoSubtema {
  temaCodi: string
  temaClau: string
  // null quan el codi és el d'un TEMA sencer (vegeu la convenció més amunt):
  // l'esdeveniment no té subtema concret, només el tema.
  subtemaClau: string | null
}

// Resol un codi (de subtema, o de tema sencer per la convenció de dalt) a les
// claus i18n per mostrar-lo (p. ex. a la llista de resultats de l'Agenda).
export function infoSubtema(codi: string, seccio: SeccioCerca): InfoSubtema | null {
  for (const tema of TEMES_PER_SECCIO[seccio]) {
    if (tema.codi === codi) return { temaCodi: tema.codi, temaClau: tema.clau, subtemaClau: null }
    const subtema = tema.subtemes.find((s) => s.codi === codi)
    if (subtema) return { temaCodi: tema.codi, temaClau: tema.clau, subtemaClau: subtema.clau }
  }
  return null
}
