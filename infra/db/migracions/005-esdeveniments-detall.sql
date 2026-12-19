-- Afegeix detall opcional als esdeveniments: hora, lloc concret dins el
-- municipi (text i, si escau, enllaç a un `lloc` ja registrat), i el catàleg
-- Què?. Un esdeveniment pot tenir més d'un subtema (p. ex. un pessebre és
-- alhora 'exposicio' i 'acte-religios'): per això el catàleg viu en una taula
-- de relació, no en una columna com `llocs.subtema_codi`. El tema es dedueix
-- del subtema (TEMES_AGENDA a frontend/src/data/categories.ts): no es desa
-- per separat.
--
-- Tot opcional (NULL): els esdeveniments ja importats no en tenen cap, i la
-- unitat mínima del Quan? segueix sent el dia (l'hora és només informativa,
-- mai es filtra per ella).

ALTER TABLE esdeveniments
  ADD COLUMN hora_inici TIME,
  ADD COLUMN hora_fi    TIME,
  ADD COLUMN lloc_nom   TEXT,                         -- 'Plaça dera Glèisa', 'Sala Polivalenta'…
  ADD COLUMN lloc_id    INTEGER REFERENCES llocs(id);  -- opcional: enllaça a un lloc ja registrat

CREATE TABLE esdeveniments_subtemes (
  esdeveniment_id INTEGER NOT NULL REFERENCES esdeveniments(id) ON DELETE CASCADE,
  subtema_codi    TEXT NOT NULL,                      -- catàleg Què? (TEMES_AGENDA)
  PRIMARY KEY (esdeveniment_id, subtema_codi)
);

CREATE INDEX esdeveniments_subtemes_subtema_idx ON esdeveniments_subtemes (subtema_codi);
