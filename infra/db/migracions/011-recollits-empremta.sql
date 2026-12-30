-- Agenda: empremta del text de cada fitxa. Un programa que s'anuncia sense actes i els afegeix
-- després, o un lloc «per confirmar» que es confirma, sovint només canvia el text de la pàgina:
-- amb l'empremta, la recollida ho veu i la fitxa es torna a llegir.
-- NULL: encara no se sap (la primera recollida l'omple sense fer rellegir res).

ALTER TABLE esdeveniments_recollits ADD COLUMN empremta TEXT;
