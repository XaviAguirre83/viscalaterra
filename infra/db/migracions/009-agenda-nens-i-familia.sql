-- Canvis al Què? de l'Agenda del 29-dic-2026, per als actes que ja hi són (les importacions
-- afegeixen etiquetes, però no en treuen mai cap):
--   - Reis d'Orient i patges reials: de «Cultura popular» a «Nens i família · Animació infantil».
--   - Actes per a nens o per a tota la família: també a «Nens i família» (el tema `nens`).
--   - Subtema nou a Esports: «Esquí».
-- Les regles són a backend/src/scripts/classifica-agenda.ts: aquí només se'n fa una passada.

-- El títol com el mira el classificador: sense majúscules, accents ni apòstrofs.
CREATE TEMP TABLE titols ON COMMIT DROP AS
SELECT id, translate(lower(titol), 'àáèéíïòóúüç·''’´"“”«»', 'aaeeiioouuc') AS titol
FROM esdeveniments;

CREATE TEMP TABLE reis ON COMMIT DROP AS
SELECT t.id FROM titols t
WHERE t.titol ~ ('\m[ld]?(cavalcada|cavalgada|cavaucada|cabalgata|patge|pages? reiau|reyes magos'
    || '|reis (mags|magues|dorient|de lorient)|recollida de cartes|pistes magiques dels reis'
    || '|(arribada|benvinguda|cartes|carta|rebuda|visita) (als|dels|de) reis\M'
    || '|(campament|carter|cartera|comitiva|emissari|encarrec|llotja|missatger)s? reials?\M)')
  -- «Quinto de la Nit de Reis» és un joc: només els que no tenien res més concret.
  OR (t.titol ~ '\mnit de reis\M' AND EXISTS (
    SELECT 1 FROM esdeveniments_subtemes s
    WHERE s.esdeveniment_id = t.id AND s.subtema_codi = 'cultura-popular'));

DELETE FROM esdeveniments_subtemes s USING reis r
WHERE s.esdeveniment_id = r.id AND s.subtema_codi IN ('cultura-popular', 'nens');

INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
SELECT id, 'animacio-infantil' FROM reis
ON CONFLICT DO NOTHING;

INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
SELECT t.id, 'nens' FROM titols t
WHERE t.titol ~ ('\m(infantil(a|s|es)?|mainada|nadons|nens i nenes|nenes i nens|familiars?|en familia'
    || '|tota la familia|(amb|per a) (families|infants|nens))\M')
  -- Les xerrades en parlen, però són per als pares.
  AND t.titol !~ ('\m(xerrada|conferencia|taula rodona|missa|misa|dol infantil|familiars de'
    || '|(conciliacio|descans|mediacio|violencia) familiar|constellacions familiars)\M')
  AND NOT EXISTS (
    SELECT 1 FROM esdeveniments_subtemes s
    WHERE s.esdeveniment_id = t.id AND s.subtema_codi IN (
      'animacio-infantil', 'circ', 'contacontes', 'festa-escuma', 'gincana', 'inflables',
      'magia', 'pallassos', 'taller-infantil', 'teatre-infantil', 'titelles'))
ON CONFLICT DO NOTHING;

INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
SELECT id, 'esqui' FROM titols
WHERE (titol ~ '\m[ld]?(esquis?\M|esquiad|skimo\M)'
    AND titol !~ '(espot|estacio|estacions|pistes) d?esqui\M')
  OR titol ~ '\m(marxa beret|sortida a espot esqui)\M'
ON CONFLICT DO NOTHING;
