-- Comprovacions després d'importar l'agenda d'una comarca. Només llegeix.
-- Ús, des de l'arrel del repo (comarca = codi de la BD, slug = el de l'importador):
--   docker compose exec -T db sh -c 'psql -U "$DB_APP_USER" -d "$POSTGRES_DB" -v comarca=04 -v slug=alt-urgell' \
--     < .claude/skills/agenda-comarca/scripts/comprova.sql

\echo '--- 1. Municipis de la comarca'
SELECT codi, nom FROM municipis WHERE comarca_codi = :'comarca' ORDER BY nom;

\echo '--- 2. Actes vigents per font (fins = data d’inici més llunyana)'
SELECT e.font_nom,
       count(*) AS actes,
       max(e.data_inici) AS fins,
       count(e.municipi_codi) AS amb_municipi,
       count(e.hora_inici) AS amb_hora,
       count(f.id) AS tambe_en_altres,
       count(*) FILTER (WHERE s.id IS NULL) AS sense_que
FROM esdeveniments e
LEFT JOIN (SELECT DISTINCT esdeveniment_id AS id FROM esdeveniments_fonts) f ON f.id = e.id
LEFT JOIN (SELECT DISTINCT esdeveniment_id AS id FROM esdeveniments_subtemes) s ON s.id = e.id
WHERE e.font LIKE 'agenda-' || :'slug' || '%' AND e.data_fi >= CURRENT_DATE
GROUP BY 1
ORDER BY 2 DESC;

\echo '--- 3. Municipis sense cap acte vigent'
SELECT m.nom
FROM municipis m
WHERE m.comarca_codi = :'comarca'
  AND NOT EXISTS (
    SELECT 1 FROM esdeveniments e WHERE e.municipi_codi = m.codi AND e.data_fi >= CURRENT_DATE
  )
ORDER BY m.nom;

\echo '--- 4. Possibles repetits no detectats (mateix municipi i dia, fonts diferents)'
SELECT m.nom,
       e.data_inici,
       string_agg(e.titol || ' [' || e.font_nom || ']', E'\n' ORDER BY e.titol) AS actes
FROM esdeveniments e
JOIN municipis m ON m.codi = e.municipi_codi
WHERE e.font LIKE 'agenda-' || :'slug' || '%' AND e.data_fi >= CURRENT_DATE
GROUP BY 1, 2
HAVING count(DISTINCT e.font_nom) > 1
ORDER BY 2;
