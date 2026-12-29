-- Marca per als actes de negocis privats, que no van a l'Agenda (només hi van els
-- públics i els d'entitats). La posa l'usuari amb el botó «Negoci privat» de l'avís
-- de Telegram (backend/src/scripts/negocis-privats.ts).
--
-- Es marquen en lloc d'esborrar-se perquè la importació següent els tornaria a
-- portar com a nous.

ALTER TABLE esdeveniments
  ADD COLUMN negoci_privat BOOLEAN NOT NULL DEFAULT false;
