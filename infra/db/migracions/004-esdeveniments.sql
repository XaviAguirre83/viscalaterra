-- Esdeveniments: activitats amb data, de fonts externes (agendes oficials,
-- premsa consolidada...). Mateix patró font/font_id que `llocs` per permetre
-- reimportar idempotentment i perquè cada font nova (una altra comarca, un
-- altre connector) sigui només un valor més de `font`, sense tocar l'esquema.
--
-- Esborrats tous: la consulta de l'Agenda filtrarà per data_fi >= ara; els
-- esdeveniments passats es queden (volum trivial, ~1KB/event).

CREATE TABLE esdeveniments (
  id             SERIAL PRIMARY KEY,
  titol          TEXT NOT NULL,
  data_inici     DATE NOT NULL,
  data_fi        DATE NOT NULL,
  municipi_codi  CHAR(6) REFERENCES municipis(codi),  -- nullable: no sempre es pot resoldre
  font           TEXT NOT NULL,                        -- 'agenda-vall-aran'…
  font_id        TEXT NOT NULL,                        -- event_id extern, per deduplicar
  font_nom       TEXT,                                 -- nom llegible de la font
  font_url       TEXT,                                 -- enllaç a l'esdeveniment original
  actualitzat_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (font, font_id)
);

CREATE INDEX esdeveniments_municipi_idx ON esdeveniments (municipi_codi);
CREATE INDEX esdeveniments_data_fi_idx  ON esdeveniments (data_fi);
