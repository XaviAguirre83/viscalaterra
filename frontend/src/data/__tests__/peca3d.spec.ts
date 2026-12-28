import { describe, it, expect } from 'vitest'
import {
  creaPeca,
  DURADA_GIR,
  DURADA_ONA,
  encabeix,
  encaixaNom,
  escalaPeca,
  giraPla,
  llocPeca,
  momentGir,
  projecta,
  saltet,
  simplificaPeca,
  type EstatPeca,
  type NomEncaixat,
  type Peca,
  type Vista,
} from '../peca3d'
import { areaAnell, distanciaVora, type Poligon, type Punt } from '../puntEtiqueta'

const rectangle = (x: number, y: number, w: number, h: number): Punt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
  [x, y],
]
const peca = (...contorn: Poligon[]) => creaPeca(contorn)!

// Positiva en sentit horari (amb la y cap avall, com a la pantalla).
function areaAmbSigne(anell: Punt[]): number {
  return anell.reduce((total, [x, y], i) => {
    const [px, py] = anell[(i || anell.length) - 1]!
    return total + (px * y - x * py) / 2
  }, 0)
}

const quieta = (canvis: Partial<EstatPeca> = {}): EstatPeca => ({
  x: 200,
  y: 300,
  escala: 1,
  gir: 0,
  gruix: 10,
  ...canvis,
})

describe('creaPeca', () => {
  it('fa relatius al centre els vèrtexs, sigui quin sigui el sentit del contorn', () => {
    const horari = rectangle(100, 200, 60, 40)
    for (const anell of [horari, [...horari].reverse()]) {
      const p = peca([anell])
      expect(p.centre[0]).toBeCloseTo(130, 0)
      expect(p.centre[1]).toBeCloseTo(220, 0)
      expect(p.area).toBe(2400)
      expect(areaAmbSigne(p.peces[0]![0]!)).toBeCloseTo(2400)
    }
  })

  it('els forats van en sentit contrari i el nom els evita', () => {
    const forat = rectangle(40, 40, 20, 20)
    const p = peca([rectangle(0, 0, 100, 100), forat])
    expect(areaAmbSigne(p.peces[0]![1]!)).toBeCloseTo(-400)
    expect(distanciaVora(0, 0, p.peces[0]!)).toBeGreaterThan(0)
  })

  it('amb més d’un tros, el gran va primer i els diminuts es queden al mapa', () => {
    const p = peca(
      [rectangle(200, 0, 30, 30)],
      [rectangle(0, 0, 100, 100)],
      [rectangle(300, 0, 5, 5)]
    )
    expect(p.peces.map((q) => areaAnell(q[0]!))).toEqual([10000, 900])
  })

  it('sense superfície no hi ha peça', () => {
    expect(creaPeca([])).toBeNull()
    expect(creaPeca([[]])).toBeNull()
    expect(creaPeca([[rectangle(10, 10, 50, 0)]])).toBeNull()
  })
})

describe('simplificaPeca', () => {
  it('treu els vèrtexs que no es noten', () => {
    const p = peca([
      [
        [0, 0],
        [50, 0.2],
        [100, 0],
        [100, 100],
        [0, 100],
        [0, 0],
      ],
    ])
    expect(p.peces[0]![0]).toHaveLength(6)
    expect(simplificaPeca(p, 0.5).peces[0]![0]).toHaveLength(5)
  })

  it('un territori més petit que la tolerància no es queda sense contorn', () => {
    const p = simplificaPeca(peca([rectangle(0, 0, 0.4, 0.4)]), 5)
    expect(p.peces[0]![0]!.length).toBeGreaterThanOrEqual(3)
  })
})

describe('projecta', () => {
  const p = peca([rectangle(0, 0, 100, 60)])

  it('de cara, és el territori al seu lloc i sense cap paret a la vista', () => {
    const { davant, darrere, parets } = projecta(p, quieta({ gruix: 0 }))
    expect(davant.visible).toBe(true)
    expect(darrere.visible).toBe(false)
    expect(parets).toHaveLength(0)
    davant.anells[0]!.forEach(([x, y], i) => {
      const [px, py] = p.peces[0]![0]![i]!
      expect(x).toBeCloseTo(200 + px)
      expect(y).toBeCloseTo(300 + py)
    })
    expect(davant.llum).toBeCloseTo(1)
  })

  it('del revés, ensenya el darrere amb el nom dret', () => {
    const { davant, darrere } = projecta(p, quieta({ gir: Math.PI, gruix: 0, escala: 2 }))
    expect(davant.visible).toBe(false)
    expect(darrere.visible).toBe(true)
    // El text ni es gira ni s'emmiralla (ni s'escala: ja es mesura en pantalla).
    const esperada = [1, 0, 0, 1, 200, 300]
    darrere.transformacio.forEach((v, i) => expect(v).toBeCloseTo(esperada[i]!))
    expect(darrere.llum).toBeCloseTo(1)
  })

  it('a mig gir no se’n veu cap cara, només el cantell', () => {
    const { davant, darrere, parets } = projecta(p, quieta({ gir: Math.PI / 2 }))
    expect(davant.visible && darrere.visible).toBe(false)
    expect(parets.length).toBeGreaterThan(0)
  })

  it('fent la volta sencera torna a ser on era', () => {
    const abans = projecta(p, quieta())
    const despres = projecta(p, quieta({ gir: 2 * Math.PI }))
    abans.davant.anells[0]!.forEach(([x, y], i) => {
      expect(despres.davant.anells[0]![i]![0]).toBeCloseTo(x)
      expect(despres.davant.anells[0]![i]![1]).toBeCloseTo(y)
    })
  })

  it('inclinada, només es veuen les parets que la cara visible no tapa', () => {
    const ambForat = peca([rectangle(0, 0, 100, 100), rectangle(40, 40, 20, 20)])
    for (const [q, gir, maxim] of [
      [p, 0.6, 2],
      [p, Math.PI + 0.6, 2],
      [ambForat, 0.6, 4],
    ] as const) {
      const { davant, darrere, parets } = projecta(q, quieta({ gir }))
      const cara = gir < Math.PI ? davant : darrere
      expect(cara.visible).toBe(true)
      expect(parets.length).toBeGreaterThan(0)
      expect(parets.length).toBeLessThanOrEqual(maxim)
      for (const { vertexs } of parets) {
        const x = vertexs.reduce((total, v) => total + v[0], 0) / 4
        const y = vertexs.reduce((total, v) => total + v[1], 0) / 4
        expect(distanciaVora(x, y, cara.anells)).toBeLessThan(0)
      }
    }
  })

  it('les parets d’un forat són per dins', () => {
    const amb = peca([rectangle(0, 0, 100, 100), rectangle(40, 40, 20, 20)])
    const sense = peca([rectangle(0, 0, 100, 100)])
    const gir = quieta({ gir: 0.6 })
    expect(projecta(amb, gir).parets.length).toBeGreaterThan(projecta(sense, gir).parets.length)
  })
})

describe('giraPla', () => {
  // Tan petita que la perspectiva no hi compta.
  const petita = peca([rectangle(0, 0, 2, 1)])
  const girs = [0, 0.6, 1.4, 1.8, Math.PI, 4, 5.5, 2 * Math.PI]

  it('és el mateix gir que fa la peça gran, sense la perspectiva', () => {
    for (const gir of girs) {
      const { matriu, normal, deCara, llum } = giraPla(gir)
      const { davant, darrere } = projecta(petita, quieta({ gir, gruix: 6 }))
      const [a, b, c, d] = matriu
      const [e, f] = [200 + normal[0] * 3, 300 + normal[1] * 3]
      davant.anells[0]!.forEach(([x, y], i) => {
        const [px, py] = petita.peces[0]![0]![i]!
        expect(x).toBeCloseTo(a * px + c * py + e, 0)
        expect(y).toBeCloseTo(b * px + d * py + f, 0)
      })
      expect(deCara).toBe(davant.visible)
      expect(llum).toBeCloseTo((deCara ? davant : darrere).llum)
    }
  })

  it('al seu lloc, i en acabar la volta, és tal com es veu al mapa', () => {
    for (const gir of [0, 2 * Math.PI]) {
      const { matriu, normal, deCara, llum } = giraPla(gir)
      matriu.forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0, 1][i]!))
      normal.forEach((v) => expect(v).toBeCloseTo(0))
      expect(deCara).toBe(true)
      expect(llum).toBeCloseTo(1)
    }
  })

  it('mai no queda justa de cantell, que no se’n veuria res', () => {
    for (const cantell of [Math.PI / 2, (3 * Math.PI) / 2]) {
      for (const desviacio of [-0.06, -0.001, 0.001, 0.06]) {
        const { matriu, deCara } = giraPla(cantell + desviacio)
        const [a, b, c, d] = matriu
        expect(Math.abs(a * d - b * c)).toBeCloseTo(0.08)
        expect(deCara).toBe(Math.cos(cantell + desviacio) > 0)
      }
    }
  })
})

describe('on i a quina mida s’ensenya', () => {
  const mobil: Vista = { amplada: 390, alcada: 640, marges: { dalt: 116, baix: 84, esquerra: 0 } }
  // Amplada fixa per lletra: prou per comprovar on va el nom.
  const mesura = (text: string) => text.length * 0.55
  const caixa = (p: Peca, escala: number, [x, y]: Punt) => {
    const { darrere } = projecta(p, { x, y, escala, gir: Math.PI, gruix: 0 })
    const xs = darrere.anells.flat().map((q) => q[0])
    const ys = darrere.anells.flat().map((q) => q[1])
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
  }

  it('un municipi diminut creix fins que s’hi pot llegir el nom', () => {
    const p = peca([rectangle(100, 300, 4, 4)])
    expect(escalaPeca(p, mobil) * 4).toBeGreaterThanOrEqual(108)
  })

  it('al mòbil, si ha de dur un detall creix una mica més', () => {
    const p = peca([rectangle(100, 300, 4, 4)])
    expect(escalaPeca(p, mobil, true)).toBeGreaterThan(1.2 * escalaPeca(p, mobil))
    const ample: Vista = { ...mobil, amplada: 1280, alcada: 690 }
    expect(escalaPeca(p, ample, true)).toBe(escalaPeca(p, ample))
  })

  it('una de gran només s’acosta una mica, i mai no surt de l’espai lliure', () => {
    expect(escalaPeca(peca([rectangle(50, 200, 220, 200)]), mobil)).toBeCloseTo(1.15)
    expect(escalaPeca(peca([rectangle(0, 0, 2000, 2000)]), mobil)).toBeLessThan(0.3)
  })

  it('s’ensenya a prop d’on era, sencera i sense quedar sota el HUD', () => {
    const racons: Punt[] = [
      [2, 2],
      [380, 5],
      [3, 630],
      [384, 634],
      [195, 320],
    ]
    for (const [x, y] of racons) {
      const p = peca([rectangle(x, y, 6, 5)])
      const escala = escalaPeca(p, mobil)
      const nom = encaixaNom({ nom: 'Sant Iscle de Vallalta' }, p, escala, 34, mesura)
      const lloc = llocPeca(p, escala, nom, mobil)
      const [x0, y0, x1, y1] = caixa(p, escala, lloc)
      expect(x0).toBeGreaterThanOrEqual(0)
      expect(y0).toBeGreaterThanOrEqual(116)
      expect(x1).toBeLessThanOrEqual(390)
      expect(y1).toBeLessThanOrEqual(640 - 84)
      expect(lloc[0] - nom.amplada / 2).toBeGreaterThanOrEqual(0)
      expect(lloc[0] + nom.amplada / 2).toBeLessThanOrEqual(390)
    }
  })

  it('encabeix centra el que és més gran que l’espai lliure', () => {
    const [x, y] = encabeix([10, 10], [-500, -5, 500, 5], mobil)
    expect(x).toBeCloseTo(195)
    expect(y).toBeGreaterThan(116)
  })
})

describe('encaixaNom', () => {
  const mesura = (text: string) => text.length * 0.55
  const quadrada = peca([rectangle(0, 0, 100, 100)])
  const rodona = peca([
    Array.from({ length: 41 }, (_, i): Punt => {
      const angle = ((i % 40) / 20) * Math.PI
      return [60 * Math.cos(angle), 60 * Math.sin(angle)]
    }),
  ])
  type Linia = NomEncaixat['linies'][number]
  const textos = (nom: NomEncaixat) => nom.linies.map((l) => l.text)

  it('un nom curt hi cap en una línia, amb la lletra més gran', () => {
    const nom = encaixaNom({ nom: 'Ger' }, quadrada, 1.5, 34, mesura)
    expect(nom).toMatchObject({ cos: 34, sobresurt: false })
    expect(textos(nom)).toEqual(['Ger'])
  })

  it('un de llarg es parteix per paraules, sense perdre’n cap', () => {
    const text = 'Sant Vicenç de Montalt'
    const nom = encaixaNom({ nom: text }, quadrada, 1.5, 34, mesura)
    expect(nom.linies.length).toBeGreaterThan(1)
    expect(textos(nom).join(' ')).toBe(text)
    expect(nom.sobresurt).toBe(false)
    expect(nom.amplada).toBeLessThan(150)
  })

  it('cap línia no acaba en un article o una preposició', () => {
    // Tan estreta que ha de partir tant com pot.
    const estreta = peca([rectangle(0, 0, 60, 300)])
    const linies = (nom: string) => textos(encaixaNom({ nom }, estreta, 1, 34, mesura))
    expect(linies('Conca de Barberà')).toEqual(['Conca', 'de Barberà'])
    expect(linies('el Pont de Suert')).toEqual(['el Pont', 'de Suert'])
    expect(linies('Vilanova i la Geltrú')).toEqual(['Vilanova', 'i la Geltrú'])
  })

  it('el que no hi cap de cap manera sobresurt, però es llegeix', () => {
    const estreta = peca([rectangle(0, 0, 30, 200)])
    const nom = encaixaNom({ nom: 'Castellfollit' }, estreta, 1, 34, mesura)
    expect(nom.sobresurt).toBe(true)
    expect(nom.cos).toBeGreaterThanOrEqual(16)
  })

  it('el nom oficial més llarg de Catalunya també', () => {
    const text = "Cruïlles, Monells i Sant Sadurní de l'Heura"
    expect(textos(encaixaNom({ nom: text }, quadrada, 1.1, 34, mesura)).join(' ')).toBe(text)
  })

  it('el detall va a sota, més petit però llegible, sense trepitjar el nom', () => {
    for (const cosMaxim of [40, 17]) {
      const dors = { nom: 'Vilanova i la Geltrú', detall: 'Garraf' }
      const nom = encaixaNom(dors, quadrada, 1.8, cosMaxim, mesura)
      expect(textos(nom).join(' ')).toBe('Vilanova i la Geltrú Garraf')
      const [ultima, detall] = nom.linies.slice(-2) as [Linia, Linia]
      expect(detall.text).toBe('Garraf')
      expect(detall.cos).toBeLessThan(ultima.cos)
      expect(detall.cos).toBeGreaterThanOrEqual(13)
      expect(detall.y - ultima.y).toBeGreaterThanOrEqual((detall.cos + ultima.cos) / 2)
      // I tot plegat queda dins l'alçada que es diu que fa.
      expect(detall.y + detall.cos / 2).toBeLessThanOrEqual(nom.alcada / 2)
    }
  })

  it('el detall només es parteix si així la lletra creix prou', () => {
    const linies = (nom: string, detall: string) =>
      textos(encaixaNom({ nom, detall }, rodona, 1, 40, mesura))
    expect(linies('Valls', 'Alt Camp')).toEqual(['Valls', 'Alt Camp'])
    expect(linies('Selva', 'Santa Coloma de Farners')).toEqual([
      'Selva',
      'Santa Coloma',
      'de Farners',
    ])
  })

  it('cada línia queda dins la peça, encara que un rectangle amb totes no hi cabés', () => {
    // A dalt i a baix d'una rodona, on és més estreta, hi van el símbol i el detall.
    const nom = encaixaNom({ nom: 'Mataró', detall: 'Maresme' }, rodona, 1, 40, mesura)
    const { darrere } = projecta(rodona, quieta({ x: 0, y: 0, gir: Math.PI, gruix: 0 }))
    const aDins = (x: number, y: number) => distanciaVora(x, y, darrere.anells) > 0
    expect(nom.sobresurt).toBe(false)
    for (const { amplada, y, cos } of nom.linies) {
      expect(aDins(-amplada / 2, y - cos / 2)).toBe(true)
      expect(aDins(amplada / 2, y + cos / 2)).toBe(true)
    }
    expect(aDins(-nom.amplada / 2, -nom.alcada / 2)).toBe(false)
  })
})

describe('momentGir', () => {
  const instants = Array.from({ length: 401 }, (_, i) => (i / 400) * DURADA_GIR)

  it.each([true, false])('comença i acaba al mapa, de cara i en repòs (encert: %s)', (encert) => {
    const quiet = { enlaire: 0, sacseig: 0, aura: 0 }
    const inici = momentGir(0, encert)
    expect(inici).toMatchObject(quiet)
    expect(inici.gir).toBeCloseTo(0)
    const fi = momentGir(DURADA_GIR, encert)
    expect(fi).toMatchObject(quiet)
    expect(fi.gir).toBeCloseTo(2 * Math.PI)
    // Un fotograma tardà no se'n passa.
    expect(momentGir(DURADA_GIR + 1, encert)).toEqual(fi)
  })

  it.each([true, false])('va seguit, sense salts (encert: %s)', (encert) => {
    const moments = instants.map((t) => momentGir(t, encert))
    for (let i = 1; i < moments.length; i++) {
      const [a, b] = [moments[i - 1]!, moments[i]!]
      expect(Math.abs(b.gir - a.gir)).toBeLessThan(0.12)
      expect(Math.abs(b.enlaire - a.enlaire)).toBeLessThan(0.05)
      expect(Math.abs(b.sacseig - a.sacseig)).toBeLessThan(1.2)
      expect(Math.abs(b.aura - a.aura)).toBeLessThan(0.12)
    }
  })

  it('l’aura i el reflex són només per a l’encert; el «no», només per a l’error', () => {
    const encert = instants.map((t) => momentGir(t, true))
    const error = instants.map((t) => momentGir(t, false))
    expect(Math.max(...encert.map((m) => m.aura))).toBe(1)
    expect(Math.max(...encert.map((m) => m.reflex))).toBe(1)
    expect(encert.every((m) => m.sacseig === 0)).toBe(true)
    expect(error.every((m) => m.aura === 0 && m.reflex === 0)).toBe(true)
    // Diu que no: cap a una banda i cap a l'altra.
    expect(Math.max(...error.map((m) => m.sacseig))).toBeGreaterThan(3)
    expect(Math.min(...error.map((m) => m.sacseig))).toBeLessThan(-3)
  })
})

describe('saltet', () => {
  it('les veïnes salten com més lluny, més tard i més baix', () => {
    const cim = (d: number) => {
      const ts = Array.from({ length: 300 }, (_, i) => (i / 299) * DURADA_ONA)
      const alcades = ts.map((t) => saltet(t, d))
      const alt = Math.max(...alcades)
      return { alt, quan: ts[alcades.indexOf(alt)]! }
    }
    const [aprop, lluny] = [cim(0), cim(1)]
    expect(aprop.alt).toBeCloseTo(1, 1)
    expect(lluny.alt).toBeLessThan(aprop.alt)
    expect(lluny.alt).toBeGreaterThan(0)
    expect(lluny.quan).toBeGreaterThan(aprop.quan)
  })

  it('abans i després de saltar, són al seu lloc', () => {
    for (const d of [0, 0.5, 1]) {
      expect(saltet(0, d)).toBe(0)
      expect(saltet(DURADA_ONA, d)).toBe(0)
    }
  })
})
