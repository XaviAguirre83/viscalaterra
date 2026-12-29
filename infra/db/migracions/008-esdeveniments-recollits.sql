-- Taula intermèdia de l'Agenda: tot el que es recull de les fonts, també els actes que
-- van dins d'un cartell o d'un PDF, abans de treure'n els repetits i de classificar-los.
-- La web no la llegeix: a `esdeveniments` només hi ha de passar el que ja està net.
--
-- És fixa: un acte que ja hi és no s'hi torna a afegir i conserva el que se n'ha decidit.
-- Cada recollida n'esborra primer els actes que ja han passat
-- (backend/src/scripts/agenda-recull.ts).

CREATE TABLE esdeveniments_recollits (
  id              SERIAL PRIMARY KEY,
  comarca         TEXT NOT NULL, -- de quina recollida és ('vall-aran')
  titol           TEXT NOT NULL,
  data_inici      DATE NOT NULL,
  data_fi         DATE NOT NULL,
  hora_inici      TIME,
  hora_fi         TIME,
  lloc_nom        TEXT,
  municipi_codi   CHAR(6) REFERENCES municipis(codi),
  font            TEXT NOT NULL,
  -- El dels actes llegits en un cartell és «fitxa/acte».
  font_id         TEXT NOT NULL,
  font_nom        TEXT,
  font_url        TEXT,
  -- Només a les fitxes que en porten: l'adreça de la imatge o del PDF. Una fitxa no és mai un
  -- acte; ho són els que diu el seu cartell. Si canvia, s'ha de tornar a llegir.
  cartell         TEXT,
  -- nou:         les regles no saben què és; ho ha de mirar Claude.
  -- per-llegir:  fitxa amb un cartell que encara no s'ha llegit.
  -- llegit:      fitxa ja llegida; els seus actes són altres files.
  -- descartat:   no és per a l'Agenda (un negoci, un tràmit…); el perquè, a `motiu`.
  -- dubte:       ho ha de decidir l'usuari; la pregunta, a `motiu`, on es queda un cop contestada.
  -- classificat: amb etiqueta.
  estat           TEXT NOT NULL DEFAULT 'nou' CHECK (
    estat IN ('nou', 'per-llegir', 'llegit', 'descartat', 'dubte', 'classificat')
  ),
  motiu           TEXT,
  -- El mateix acte, vingut d'una altra font que en diu més coses.
  repetit_de      INTEGER REFERENCES esdeveniments_recollits(id) ON DELETE SET NULL,
  -- La font ja no el porta: l'ha tret o l'ha canviat de dia. Per publicar compten els
  -- classificats que no són ni repetits ni retirats.
  retirat         BOOLEAN NOT NULL DEFAULT false,
  subtemes        TEXT[] NOT NULL DEFAULT '{}', -- codis del Què?
  -- El que decideixen 'claude' i 'usuari' no ho canvia cap recollida posterior.
  decidit_per     TEXT CHECK (decidit_per IN ('regles', 'agenda', 'claude', 'usuari')),
  recollit_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  vist_at         TIMESTAMPTZ NOT NULL DEFAULT now(), -- última vegada que la font el portava
  preguntat_at    TIMESTAMPTZ, -- quan s'ha enviat el dubte a l'usuari: només es fa una vegada
  UNIQUE (font, font_id),
  CHECK (data_fi >= data_inici)
);

CREATE INDEX esdeveniments_recollits_data_fi_idx ON esdeveniments_recollits (data_fi);
