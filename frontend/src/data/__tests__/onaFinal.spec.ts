import { describe, expect, it } from 'vitest'
import {
  DURADA_VOLTA,
  momentVolta,
  planificaOna,
  type NomOna,
  type Ona,
  type TerritoriOna,
} from '../onaFinal'

const MAPA = { amplada: 390, alcada: 640 }

// Territoris en quadrícula, de punta a punta del mapa, amb noms d'aquesta amplada.
function quadricula(columnes: number, files: number, amplada: number): TerritoriOna[] {
  return Array.from({ length: columnes * files }, (_, i) => ({
    centre: [
      ((i % columnes) + 0.5) * (MAPA.amplada / columnes),
      (Math.floor(i / columnes) + 0.5) * (MAPA.alcada / files),
    ],
    amplada,
    alcada: 18,
  }))
}

const xoquen = (territoris: TerritoriOna[], a: NomOna, b: NomOna) => {
  const [p, q] = [territoris[a.i]!, territoris[b.i]!]
  return (
    Math.abs(a.centre[0] - b.centre[0]) < (p.amplada + q.amplada) / 2 &&
    Math.abs(a.centre[1] - b.centre[1]) < (p.alcada + q.alcada) / 2
  )
}

// Noms que es veuen alhora i es trepitgen.
function trepitjats(territoris: TerritoriOna[], { noms }: Ona): NomOna[] {
  return noms.filter((a, k) =>
    noms.some((b, l) => l > k && a.surt < b.marxa && b.surt < a.marxa && xoquen(territoris, a, b))
  )
}

// Una comarca: 30 municipis amb noms més amples que el seu territori.
const comarca = quadricula(5, 6, 130)
// Tots els municipis.
const tots = quadricula(30, 32, 90)

describe('planificaOna — ordre', () => {
  it('cada territori salta un sol cop, començant pel de l’última resposta', () => {
    const { salts } = planificaOna(comarca, 13, MAPA)
    expect(salts[0]).toEqual({ i: 13, t: 0 })
    expect(new Set(salts.map(({ i }) => i)).size).toBe(comarca.length)
    expect(salts).toHaveLength(comarca.length)
    const temps = salts.map(({ t }) => t)
    expect(temps).toEqual([...temps].sort((a, b) => a - b))
  })

  it('si els noms no es fan nosa, l’ona s’allunya sense saltar-se’n cap', () => {
    const territoris = quadricula(5, 6, 30)
    const [x0, y0] = territoris[13]!.centre
    const lluny = planificaOna(territoris, 13, MAPA).salts.map(({ i }) => {
      const [x, y] = territoris[i]!.centre
      return Math.hypot(x - x0, y - y0)
    })
    expect(lluny).toEqual([...lluny].sort((a, b) => a - b))
  })

  it('és completa quan l’últim torna a ser al seu lloc', () => {
    const { salts, completa } = planificaOna(comarca, 0, MAPA)
    expect(completa).toBeCloseTo(salts[salts.length - 1]!.t + DURADA_VOLTA)
  })

  it('un mapa d’un sol territori, o de cap', () => {
    const sol = planificaOna(quadricula(1, 1, 90), 0, MAPA)
    expect(sol.salts).toEqual([{ i: 0, t: 0 }])
    expect(sol.noms).toHaveLength(1)
    expect(planificaOna([], 0, MAPA)).toEqual({ salts: [], noms: [], completa: 0 })
  })
})

describe('planificaOna — noms', () => {
  it('en una comarca surten tots, un per un, i cadascun es veu prou estona', () => {
    const { noms, completa } = planificaOna(comarca, 13, MAPA)
    expect(new Set(noms.map(({ i }) => i)).size).toBe(comarca.length)
    // Els que surten durant l'ona, mai dos de cop.
    const surten = noms.map(({ surt }) => surt).filter((t) => t < completa)
    expect(new Set(surten).size).toBe(surten.length)
    for (const { surt, marxa } of noms) expect(marxa - surt).toBeGreaterThan(0.54)
  })

  it('el nom surt mentre el territori és enlaire', () => {
    const { salts, noms } = planificaOna(comarca, 13, MAPA)
    for (const { i, t } of salts) {
      const { surt } = noms.find((nom) => nom.i === i)!
      expect(surt).toBeGreaterThan(t)
      expect(surt).toBeLessThan(t + DURADA_VOLTA)
    }
  })

  it('mai se’n trepitgen dos', () => {
    for (const territoris of [comarca, tots]) {
      for (const primer of [0, 13, territoris.length - 1]) {
        expect(trepitjats(territoris, planificaOna(territoris, primer, MAPA))).toEqual([])
      }
    }
  })

  it('queden sencers dins el mapa', () => {
    for (const { i, centre } of planificaOna(comarca, 0, MAPA).noms) {
      const { amplada, alcada } = comarca[i]!
      expect(centre[0]).toBeGreaterThanOrEqual(amplada / 2)
      expect(centre[0]).toBeLessThanOrEqual(MAPA.amplada - amplada / 2)
      expect(centre[1]).toBeGreaterThanOrEqual(alcada / 2)
      expect(centre[1]).toBeLessThanOrEqual(MAPA.alcada - alcada / 2)
    }
  })

  it('un nom més ample que el mapa va centrat', () => {
    const { noms } = planificaOna([{ centre: [40, 100], amplada: 500, alcada: 18 }], 0, MAPA)
    expect(noms[0]!.centre).toEqual([MAPA.amplada / 2, 100])
  })

  it('amb el mapa complet, es queden tots els que hi caben', () => {
    const { noms, completa } = planificaOna(comarca, 13, MAPA)
    const queden = noms.filter(({ marxa }) => marxa === Infinity)
    expect(Math.max(...queden.map(({ surt }) => surt))).toBeLessThanOrEqual(completa)
    for (const nom of noms) {
      if (queden.some(({ i }) => i === nom.i)) continue
      expect(queden.some((q) => xoquen(comarca, q, nom))).toBe(true)
    }
  })
})

describe('planificaOna — durada', () => {
  it('com més territoris, més de pressa: ni les comarques ni tots els municipis s’eternitzen', () => {
    const { completa: comarques } = planificaOna(quadricula(6, 7, 60), 20, MAPA)
    expect(comarques).toBeGreaterThan(5)
    expect(comarques).toBeLessThan(9)
    const { completa: municipis, noms } = planificaOna(tots, 400, MAPA)
    expect(municipis).toBeLessThan(11)
    // No hi caben tots els noms, però no deixen de sortir-ne.
    expect(noms.length).toBeGreaterThan(30)
    expect(noms.length).toBeLessThan(tots.length)
  })
})

describe('momentVolta', () => {
  it('surt del seu lloc i hi torna, fent una volta sencera', () => {
    expect(momentVolta(0, 40)).toEqual({ alcada: 0, escala: 1, gir: 0 })
    const fi = momentVolta(1, 40)
    expect(fi.alcada).toBeCloseTo(0)
    expect(fi.escala).toBeCloseTo(1)
    expect(fi.gir).toBeCloseTo(2 * Math.PI)
  })

  it('a mig camí és a dalt de tot i del revés', () => {
    const mig = momentVolta(0.5, 40)
    expect(mig.gir).toBeCloseTo(Math.PI)
    for (const avanc of [0.2, 0.4, 0.6, 0.8]) {
      expect(momentVolta(avanc, 40).alcada).toBeLessThan(mig.alcada)
    }
  })

  it('els petits creixen més', () => {
    expect(momentVolta(0.5, 10).escala).toBeGreaterThan(momentVolta(0.5, 40).escala)
    expect(momentVolta(0.5, 40).escala).toBeGreaterThan(momentVolta(0.5, 100).escala)
  })
})
