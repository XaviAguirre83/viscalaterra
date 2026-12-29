# programa-pdf

Llegeix un programa en PDF (les activitats de Nadal, una festa major) i en treu els actes d'un en
un. El fa servir `agenda-agregadors.ts` quan una fitxa de Surtdecasa enllaça el programa. El PDF
setmanal de Torisme Val d'Aran té lector propi.

| Fitxer            | Què fa                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `pdf.ts`          | Baixa el PDF, en memòria, i en treu el text amb la posició i la lletra de cada tros                               |
| `linies.ts`       | Refà les línies i les columnes de cada pàgina                                                                     |
| `text.ts`         | Reconeix un dia, una hora, un lloc i un títol                                                                     |
| `index.ts`        | Ho ajunta en actes i decideix si ha entès el programa                                                             |
| `torisme-aran.ts` | El de «Activitats» de Torisme Val d'Aran, que no diu mai el dia de la setmana. El fa servir `recull-vall-aran.ts` |

## Què cal saber

- No hi ha cap IA ni cap servei extern: són regles sobre el text i la maquetació.
- El dia de la setmana es comprova amb la data. Si no quadren, l'acte no surt.
- Un programa es tanca setmanes abans. Per això només afegeix actes: si l'acte ja surt en una altra
  font, s'hi afegeix l'enllaç i prou (`agenda-aparella.ts`).
- Al registre de l'importador, un `?` és un acte que s'ha deixat perquè hi havia dubtes, i un `✗`
  és un programa sencer que no s'ha entès o que només és una imatge. Els `✗` es transcriuen a
  `cartells.ts`, i els que ja hi són no es tornen a llegir.
- **Cada poble maqueta el seu a la seva manera.** Dels 22 programes que el lector no havia vist mai,
  a la primera n'ha entès 6. Els altres els rebutja, i no en desa cap acte.
- **Entès no vol dir complet.** Del de Nadal de Reus, contrastat a mà el 29-12-2026, en treu 16 dels
  30 actes amb data: els tallers que surten en una graella se'ls salta sense avisar.
