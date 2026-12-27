// El teclat en pantalla del mòbil no encongeix la pàgina: en tapa la part de baix, i el
// navegador només ho diu a `visualViewport`.

// Un teclat tapa sempre més que això (px); les barres del navegador, menys.
const ALCADA_MINIMA = 150

export function teclatObert(): boolean {
  const vista = window.visualViewport
  if (!vista) return false
  // (Ampliar la pàgina amb els dits també n'encongeix la vista, però no tapa res.)
  return document.documentElement.clientHeight - vista.height * vista.scale > ALCADA_MINIMA
}
