// Neteja les hores que publiquen les fonts de l'Agenda. Són opcionals i només
// informatives: davant del dubte, millor cap hora que una d'inventada.

export interface Hores {
  horaInici: string | null
  horaFi: string | null
}

// 'HH:MM' d'una data-hora ('2026-12-30T17:30:00+01:00', '2026-12-30 17:30:00',
// '20261230T173000') o d'una hora sola ('17:30'). null si no en porta.
export function horaDe(valor: string | null | undefined): string | null {
  if (!valor) return null
  const m =
    /(?:^|\d{4}-\d{2}-\d{2}[T ])([01]\d|2[0-3]):([0-5]\d)(?![\d:]*\s*[AP]M)/i.exec(valor) ??
    /\d{8}T([01]\d|2[0-3])([0-5]\d)/.exec(valor)
  return m ? `${m[1]}:${m[2]}` : null
}

// Data-hora en UTC ('2026-12-30 16:00:00') → 'HH:MM' a Catalunya.
const formatLocal = new Intl.DateTimeFormat('ca-ES', {
  timeZone: 'Europe/Madrid',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export function horaDesDeUtc(valor: string | null | undefined): string | null {
  if (!valor) return null
  const data = new Date(`${valor.replace(' ', 'T').replace(/Z$/, '')}Z`)
  return Number.isNaN(data.getTime()) ? null : formatLocal.format(data)
}

// Data-hora en UTC → dia a Catalunya ('YYYY-MM-DD').
const formatDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export function diaDesDeUtc(valor: string | null | undefined): string | null {
  if (!valor) return null
  const data = new Date(`${valor.replace(' ', 'T').replace(/Z$/, '')}Z`)
  return Number.isNaN(data.getTime()) ? null : formatDia.format(data)
}

// Treu el farciment de les fonts: 00:00–23:59 vol dir «tot el dia», i un final
// a les 23:59, 00:00 o 23:50 (EventON quan el final va amagat), «sense hora de
// fi».
export function netejaHores(inici: string | null, fi: string | null, mateixDia: boolean): Hores {
  let horaInici = inici
  let horaFi = fi === '23:59' || fi === '00:00' || fi === '23:50' ? null : fi
  if (horaInici === '00:00' && horaFi === null) horaInici = null
  if (horaInici !== null && horaInici === horaFi) {
    // La mateixa hora en dies diferents sol ser l'hora de publicació.
    if (!mateixDia) horaInici = null
    horaFi = null
  }
  if (mateixDia && horaInici && horaFi && horaFi < horaInici) horaFi = null
  return { horaInici, horaFi }
}
