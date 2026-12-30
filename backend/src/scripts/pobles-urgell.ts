// Pobles de l'Alt Urgell i a quin municipi són (nomenclàtor oficial). El primer de cada llista és el
// que dona nom al municipi. No hi són els noms que també volen dir una altra cosa («Bar», «Cava»,
// «Tost», «Ars», «els Castells», «Sant Pere», «la Freita»).

import { lectorDePobles, llocAmbPoble } from './agenda-comu'

const POBLES: Record<string, string> = {
  '250058': "Alàs i Cerc,Alàs,Artedó,la Bastida d'Hortons,Cerc,Vilanova de Banat,Torres d'Alàs",
  '250306': 'el Pont de Bar,Aristot,Toloriu,Castellnou de Carcolze,Ardaix,els Banys de Sant Vicenç',
  '250328': "Arsèguel,el Pont d'Arsèguel",
  '250447':
    "Bassella,Ogern,Altès,Aguilar de Bassella,la Clua d'Aguilar,Mirambell,Castellnou de Bassella,Sarinyana",
  '250616': 'Cabó,el Pujal de Cabó,el Vilar de Cabó',
  '250714': 'Cava,Ansovell,el Querforadat',
  '250772': 'Coll de Nargó,Gavarra,les Masies de Nargó,Sallent de Nargó,Montanissell,Valldarques',
  '250886': 'Estamariu',
  '251403':
    "Montferrer i Castellbò,Montferrer,Castellbò,Aravell,el Balcó del Pirineu,Bellestar,Vilamitjana del Cantó,Guils del Cantó,Santa Creu de Castellbò,Sant Andreu de Castellbò,Sallent de Castellbò,Albet,Pallerols del Cantó,Cassovall,Turbiàs,Cercèdol,Solanell,Avellanet,Canturri,Carmeniu,Vila-rubla,Sendes,Aeroport de la Seu d'Urgell,Sant Joan de l'Erm",
  '251497': 'Oliana,les Anoves',
  '251556': 'Organyà',
  '251654': 'Peramola,Tragó de Segre,Nuncarga,Cortiuda,Castell-llebre',
  '251850':
    "Ribera d'Urgellet,el Pla de Sant Tirs,Adrall,Arfa,la Parròquia d'Hortó,Castellar de Tost,Montan de Tost,les Bordes d'Arfa,Torà de Tost,els Hostalets de Tost,Sant Pere de Codinet,la Coma de Nabiners,Gramós,Nabiners,Sauvanyà",
  '252038': "la Seu d'Urgell,Castellciutat",
  '252398':
    'les Valls de Valira,Anserall,Bescaran,Os de Civís,Civís,Calbinyà,Argolell,Sant Joan Fumat,Arcavell,Asnurri,Arduix,la Farga de Moles',
  '259062':
    "les Valls d'Aguilar,Noves de Segre,Taús,Argestues,Bellpui,la Guàrdia d'Ares,Espaén,Castellàs,Miravall,Berén,Biscarbó,Trejuvell",
  '259084': "Fígols i Alinyà,Fígols,Alinyà,l'Alzina d'Alinyà,Perles,Canelles",
  '259097':
    'la Vansa i Fórnols,Sorribes de la Vansa,Fórnols de Cadí,Cornellana,Ossera,Adraén,Sisquer,Colldarnat,Padrinàs,Montargull',
  '259101': 'Josa i Tuixén,Tuixent,Josa de Cadí',
}

// Altres maneres de dir un poble, i recintes que només hi ha en un.
const SEU = "la Seu d'Urgell"
const ES_A: Record<string, string> = {
  'la Seu': SEU,
  'Aeroport de la Seu': "Aeroport de la Seu d'Urgell",
  Fórnols: 'Fórnols de Cadí',
  Sorribes: 'Sorribes de la Vansa',
  Tuixén: 'Tuixent',
  'Sant Joan Fuma': 'Sant Joan Fumat',
  ...Object.fromEntries(
    (
      'Sala Sant Domènec,Teatre Guiu,Sala de festes Guiu,Sala Immaculada,' +
      "Sala l'Única,Sala Única,Sala de Teatre l'Única,Biblioteca Sant Agustí," +
      'Biblioteca de Sant Agustí,Biblioteca Pública Sant Agustí,Espai Ermengol,les Monges,' +
      'Llibreria El Refugi,Catedral de Santa Maria,Carrer dels Canonges,Ateneu Popular,' +
      "l'Escorxador,Passeig Joan Brudieu,plaça dels Oms,plaça Patalín,Parc del Cadí," +
      'Parc Olímpic del Segre,Parc del Segre,Casal Cívic i Comunitari,Església de Santa Magdalena'
    )
      .split(',')
      .map((recinte) => [recinte, SEU])
  ),
}

// Municipis que no són cap poble: no diuen on es fa l'acte.
const NO_POBLES = [
  'Alàs i Cerc',
  'Montferrer i Castellbò',
  "Ribera d'Urgellet",
  'les Valls de Valira',
  "les Valls d'Aguilar",
  'Fígols i Alinyà',
  'la Vansa i Fórnols',
  'Josa i Tuixén',
]

const pobles = lectorDePobles({ pobles: POBLES, esA: ES_A, noPobles: NO_POBLES })
export const municipiUrgell = pobles.municipiDe
export const municipiDelText = pobles.municipiDelText
export const pobleUrgell = pobles.pobleDe
export const llocUrgell = llocAmbPoble(POBLES)
