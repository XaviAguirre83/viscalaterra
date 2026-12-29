// Actes de negocis privats: no van a l'Agenda, on només hi ha els públics i els
// d'entitats. L'usuari els marca amb el botó «Negoci privat» de l'avís de Telegram
// (bot-telegram.ts). La fila es conserva marcada: si s'esborrés, la importació
// següent la tornaria a portar com a nova.
//
// Amb el títol no n'hi ha prou per saber quin acte és («Festa de Cap d'Any» surt a
// cinc pobles d'una mateixa font): hi compten també el municipi i el lloc.

import { pool } from '../db'

const MATEIX_ACTE = `n.font = e.font AND n.titol = e.titol
  AND n.municipi_codi IS NOT DISTINCT FROM e.municipi_codi
  AND n.lloc_nom IS NOT DISTINCT FROM e.lloc_nom`

// Condició per a una consulta sobre `esdeveniments e`. Mira totes les dates de
// l'acte, perquè les que arriben en una importació posterior no porten la marca.
export const ES_PRIVAT = `EXISTS (
  SELECT 1 FROM esdeveniments n WHERE n.negoci_privat AND ${MATEIX_ACTE})`

// Marca (o desmarca) totes les dates de l'acte de la fila `id`.
export async function marcaPrivat(id: number, privat: boolean): Promise<void> {
  await pool.query(
    `UPDATE esdeveniments n SET negoci_privat = $2
     FROM esdeveniments e
     WHERE e.id = $1 AND ${MATEIX_ACTE}`,
    [id, privat]
  )
}
