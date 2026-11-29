-- Cocapitalitat del Vallès Occidental: la comarca té dues capitals, Sabadell i
-- Terrassa (l'únic cas de Catalunya; font: Idescat), però les dades de l'ICGC
-- només marquen Sabadell. Les capitals d'una comarca són els seus municipis amb
-- es_cap_comarca, que ja admet més d'una capital per comarca.
DO $$
BEGIN
  UPDATE municipis SET es_cap_comarca = true WHERE codi = '082798' AND nom = 'Terrassa';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hi ha el municipi de Terrassa (082798)';
  END IF;
END $$;

-- comarques.cap (de l'ICGC) només hi cap una capital: queda per no tocar el seed,
-- però ja no es fa servir.
COMMENT ON COLUMN comarques.cap IS
  'Capital segons l''ICGC (només una). No es fa servir: les capitals de la comarca són els seus municipis amb es_cap_comarca (el Vallès Occidental en té dues).';
