-- Canvis al Què? de l'Agenda del 30-dic-2026, per als actes que ja hi són:
--   - «Esquí» passa a ser «Esports de neu»: també hi van el surf de neu i les raquetes.
--   - Subtema nou a Activitats: «Acte benèfic» (donacions de sang, recaptes, actes solidaris).
-- Les regles són a backend/src/scripts/classifica-agenda.ts: aquí només se'n fa una passada.

UPDATE esdeveniments_subtemes SET subtema_codi = 'esports-neu' WHERE subtema_codi = 'esqui';

UPDATE esdeveniments_recollits SET subtemes = array_replace(subtemes, 'esqui', 'esports-neu')
WHERE 'esqui' = ANY(subtemes);

-- El títol com el mira el classificador: sense majúscules, accents ni apòstrofs.
CREATE TEMP TABLE titols ON COMMIT DROP AS
SELECT id, translate(lower(titol), 'àáèéíïòóúüç·''’´"“”«»', 'aaeeiioouuc') AS titol
FROM esdeveniments;

INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
SELECT id, 'esports-neu' FROM titols
WHERE titol ~ '\m(raquet(a|es) de neu|snowboard|surf de neu|esports de neu)\M'
ON CONFLICT DO NOTHING;

INSERT INTO esdeveniments_subtemes (esdeveniment_id, subtema_codi)
SELECT id, 'acte-benefic' FROM titols
WHERE titol ~ ('\m(donacio(ns)? de (sang|plasma)|benefi(cs?|ca|ques)|solidari(s|a|es)?'
    || '|gran recapte|(recapte|recollida) daliments)\M')
ON CONFLICT DO NOTHING;
