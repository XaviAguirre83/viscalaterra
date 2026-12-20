-- Endureix i completa el model d'`esdeveniments` abans de construir-hi més
-- importadors a sobre:
--
-- 1. `font_tipus`: mateix camp que ja té `llocs` ('oficial' | 'usuari'), per
--    al model de dues procedències ja decidit per a l'Agenda (oficial /
--    comunitat amb certifiCAT).
-- 2. CHECK de `font_tipus` a totes dues taules: cap de les dues en restringia
--    els valors fins ara.
-- 3. CHECK `data_fi >= data_inici`: no hi havia cap garantia d'integritat.
-- 4. Índex compost (data_inici, data_fi): les cerques reals de l'Agenda
--    filtren per interval ("ha de passar abans de…, no ha d'haver acabat…"),
--    no només per `data_fi`.
-- 5. `etiquetes`: text lliure per esdeveniment (p. ex. 'Ioga', 'Respiració'),
--    sense catàleg al darrere — a diferència de `subtema_codi`, no apareixen
--    com a casella del filtre Què?, només acompanyen l'esdeveniment.
--
-- A més, `esdeveniments_fonts`: un esdeveniment pot estar documentat per més
-- d'una font (p. ex. visitvaldaran.com I segre.com citant la mateixa festa
-- major). `font`/`font_id` a `esdeveniments` segueixen sent la clau tècnica
-- d'importació idempotent (qui va crear la fila i amb quin id extern) — no es
-- toquen; aquesta taula només hi afegeix enllaços addicionals per mostrar.

ALTER TABLE esdeveniments
  ADD COLUMN font_tipus TEXT DEFAULT 'oficial',
  ADD CONSTRAINT esdeveniments_font_tipus_check CHECK (font_tipus IN ('oficial', 'usuari')),
  ADD CONSTRAINT esdeveniments_dates_check CHECK (data_fi >= data_inici),
  ADD COLUMN etiquetes TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE llocs
  ADD CONSTRAINT llocs_font_tipus_check CHECK (font_tipus IN ('oficial', 'usuari'));

CREATE INDEX esdeveniments_dates_idx ON esdeveniments (data_inici, data_fi);
CREATE INDEX esdeveniments_etiquetes_idx ON esdeveniments USING GIN (etiquetes);

CREATE TABLE esdeveniments_fonts (
  esdeveniment_id INTEGER NOT NULL REFERENCES esdeveniments(id) ON DELETE CASCADE,
  nom             TEXT NOT NULL,  -- 'Segre', 'Surt de Casa'… (nom a mostrar, no la URL sencera)
  url             TEXT NOT NULL,
  PRIMARY KEY (esdeveniment_id, url)
);
