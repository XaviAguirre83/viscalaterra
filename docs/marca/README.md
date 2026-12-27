# marca/

Fonts de les imatges de marca. La principal és el logo de viscalaterra.cat: el mapa de Catalunya dividit en les quatre províncies, dibuixat amb poques línies rectes i amb una vora blanca d'adhesiu.

## Contingut

| Fitxer                     | Què és                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `logo.svg`                 | Font principal, per a 48 px o més                                                                |
| `logo-petit.svg`           | La mateixa geometria amb la vora i les separacions més gruixudes, per a 16 i 32 px (la pestanya) |
| `comarques.svg`            | Germà del logo: el mapa per comarques, per a formats grans (no serveix com a icona)              |
| `geoderia.svg`             | Icona del joc Geodèria: el mapa de comarques en relleu, amb el títol a sobre                     |
| `comarques-i-capitals.svg` | Icona del joc Comarques i capitals, germana de la de Geodèria                                    |

Al logo, cada peça té nom (`lleida`, `tarragona`, `barcelona`, `girona`, `fronteres`, `adhesiu`, `filet`) per poder-la retocar a mà. Els gruixos de cada versió consten en un comentari dins del mateix SVG.

## D'on surt la forma

- Fronteres reals de les províncies (ICGC, `divisions-administratives-v2r1`, escala 1:1.000.000, CC BY 4.0), en projecció Mercator, la mateixa del mapa de la web.
- Simplificades amb Douglas-Peucker fins a deixar-ne poques línies rectes: tolerància 5 al contorn i 8 a les fronteres interiors, sobre una silueta de 100 d'alçada. Cada frontera se simplifica un sol cop per a les dues províncies que la comparteixen, i així encaixen sense escletxes.
- Sense illes ni enclavaments (Llívia, les Medes, l'illa de Buda).
- Colors: Lleida `#f2b818`, Tarragona `#2979c2`, Barcelona `#e34440`, Girona `#1f884f`; blanc `#fcfcfc`.

## Fitxers que se'n deriven

Si es retoca el logo, cal tornar-los a generar tots. Es rasteritzen amb Chromium (el de Playwright del frontend), amb el dibuix centrat dins de cada mida.

| Fitxer                                 | Mida                                 | Es genera a partir de                                                    |
| -------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| `frontend/src/assets/logo.png`         | 230×228 (es mostra a 76 px d'alçada) | `logo.svg`                                                               |
| `frontend/public/favicon.png`          | 512×512                              | `logo.svg`                                                               |
| `frontend/public/favicon.ico`          | 16, 32 i 48 px                       | `logo-petit.svg` (16 i 32) i `logo.svg` (48), cada mida dibuixada a part |
| `frontend/public/apple-touch-icon.png` | 180×180, fons blanc                  | `logo.svg`                                                               |
| `frontend/public/og-image.png`         | 1200×630                             | `logo.svg` a 330 px d'alçada, sobre la imatge amb el text                |

## Mapa de comarques (`comarques.svg`)

Mateix estil que el logo (vora d'adhesiu, filet, poques línies rectes), però dividit per comarques. Cada comarca porta el color de la seva província amb un nivell de saturació propi: de més intens i fosc a més apagat i clar, i repartit perquè dues comarques veïnes mai quedin amb tons propers. Totes les juntes són iguals (0,8). Les províncies es distingeixen pel color.

- Peces = comarca ∩ província, fetes a partir dels municipis (mateixa font a 1:1.000.000). Les comarques transfrontereres queden partides: la Cerdanya, meitat Lleida i meitat Girona; Osona, amb un tros de Girona (Viladrau i Espinelves).
- Els trossos de menys del 6 % de la comarca van amb la província dominant: Gósol (Berguedà), la part barcelonina de la Selva i Vidrà (Osona).
- Simplificació: tolerància 5 al contorn i 2,5 a les fronteres entre peces.
- Cada comarca és un `<g id="cCC-PP">` (codi de comarca i de província) amb `data-nom` i `data-nivell`.
- L'animació de la capçalera en fa servir els colors (el mapa del principi es trenca en aquestes peces): si es retoca, cal tornar a generar `frontend/src/terra/escenes/mapa-dades.ts` amb `npm --prefix backend run genera-mapa-terra`.
- Es genera amb `docs/privat/eines/trencadis.py` (fora de git, necessita shapely): `trencadis.py comarques.svg bocí=0 lluentor=0 junta_comarca=0.8 junta_provincia=0.8`. Amb `bocí` > 0 trenca cada comarca en bocins de trencadís.

## Icona de Geodèria (`geoderia.svg`)

- Les peces i els colors són els de `comarques.svg`, amb el pla una mica inclinat (`matrix(1 -.04 .1 .9 0 0)`). El relleu són còpies apilades de la mateixa silueta (`gruix`).
- El Vallès Occidental (`valles-occidental`) surt 1,9 unitats del seu forat, amb un resplendor daurat (`resplendor`). Les parets neixen per dins de la junta blanca: si la tapen, sembla una peça posada a sobre del mapa.
- El títol és Outfit (pes 900) convertit en traços i inclinat 10°.
- `frontend/src/assets/geoderia.webp` (702×732, fons transparent, qualitat 90) se'n deriva, rasteritzat amb Chromium: si es retoca l'SVG, cal tornar-lo a generar. A la web va en imatge i no en SVG perquè les ombres difuminades són cares de pintar.

## Icona de Comarques i capitals (`comarques-i-capitals.svg`)

- Mateix mapa, relleu, resplendor i lletres que la de Geodèria. La peça que surt és la Selva, amb una agulla amb estrella clavada a la capital, Santa Coloma de Farners.
- Els punts blancs són les capitals, en posició aproximada: com que el mapa està molt simplificat, cada punt va al lloc de dins de la seva peça més proper al real. Al Vallès Occidental només hi ha Sabadell.
- `frontend/src/assets/comarques-i-capitals.webp` se'n deriva igual que l'altra, amb la mateixa mida (702×732).
