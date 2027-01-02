// Què se'n fa, d'un acte que porta la data en un camp propi: si diu el dia, l'hora i el lloc, va
// directe a la taula intermèdia; si no, és una fitxa per llegir (agenda-fitxes.ts). El que no és cap
// acte, fora. L'estrena el Maresme, i val per a qualsevol comarca amb webs de la Diputació de Barcelona.

import type { Acte } from './acte'
import { esActe, netejaTitol, normalitza } from './agenda-comu'
import { perLlegir } from './agenda-fitxes'

const ANULLAT = /\b(anul·?lad|cancel·?lad|suspes|ajornad)/

// Una oferta de tot l'any (un museu obert, un club nàutic, un curs) no és un acte; una
// exposició llarga, sí. A les biblioteques, un rang llarg és un club o un curs.
const DIES_PERMANENT = 120
const DIES_BIBLIOTECA = 60
const EXPOSICIO = /\bexposicio|\bpessebre/

function esPermanent(a: Acte): boolean {
  const dies = (Date.parse(a.dataFi) - Date.parse(a.dataInici)) / 86_400_000
  const limit = a.font.endsWith('-biblioteques') ? DIES_BIBLIOTECA : DIES_PERMANENT
  return dies > limit && !(EXPOSICIO.test(normalitza(a.titol)) && dies < 400)
}

// Un acte d'un sol dia amb hora i lloc va directe, i una exposició amb lloc també; la resta, per llegir.
const esDirecte = (a: Acte) =>
  !!a.lloc &&
  (a.dataInici === a.dataFi ? !!a.horaInici : EXPOSICIO.test(normalitza(a.titol))) &&
  !/ \+ |^(fira|mercat) de nadal|\bnadal a\b|\bactivitats de\b/i.test(a.titol)

export function filtreDeFitxes(o: {
  // El que no és cap acte (títol sense accents): serveis, tràmits, inscripcions i cursos.
  serveis: RegExp
  municipiDe: (poble: string) => string | null
}) {
  // Els que ja han passat tampoc: no cal baixar-ne la fitxa.
  const noEsActe = (a: Acte): boolean => {
    const titol = normalitza(a.titol)
    return (
      a.dataFi < new Date().toISOString().slice(0, 10) ||
      !esActe(a) ||
      o.serveis.test(titol) ||
      /servei d.?ocupacio/.test(normalitza(a.lloc ?? '')) ||
      ANULLAT.test(titol) ||
      esPermanent(a)
    )
  }

  // «Festa de Sant Antoni Abat a Vilassar de Dalt» → «Festa de Sant Antoni Abat»; no pas «La
  // diversitat religiosa a Catalunya i a Banyoles».
  function netejaTitular(titol: string, municipiCodi: string | null): string {
    const net = netejaTitol(titol.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+/gu, ' '))
      // «MONÒLEG | Charlie Pee».
      .replace(
        /^(\p{Lu})(\p{Lu}+) \| /u,
        (_, inicial: string, resta: string) => `${inicial}${resta.toLowerCase()}: `
      )
    const [, abans, poble] = /^(.+?)(?<! i),? (?:a|al) ((?:(?! a ).)+)$/i.exec(net) ?? []
    const curt = abans && municipiCodi && o.municipiDe(poble ?? '') === municipiCodi ? abans : net
    return curt === curt.toUpperCase() ? curt.charAt(0) + curt.slice(1).toLowerCase() : curt
  }

  const directesOFitxes = (actes: Acte[]): Acte[] =>
    actes
      .filter((a) => !noEsActe(a))
      .map((a) =>
        esDirecte(a)
          ? { ...a, titol: netejaTitular(a.titol, a.municipiCodi), cartell: null, text: null }
          : perLlegir(a)
      )

  return { noEsActe, netejaTitular, directesOFitxes }
}
