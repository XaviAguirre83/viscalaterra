export interface Municipi {
  codi: string
  nom: string
  es_cap_comarca: boolean
  comarca_codi: string
  vegueria_codi: string
  provincia_codi: string
}

export interface Comarca {
  codi: string
  nom: string
  // Els municipis amb es_cap_comarca, per ordre alfabètic: normalment un; el
  // Vallès Occidental en té dos (Sabadell i Terrassa).
  capitals: string[]
  municipis: Municipi[]
}

export interface Provincia {
  codi: string
  nom: string
  comarques: Comarca[]
}

export interface Vegueria {
  codi: string
  nom: string
}

export interface ArbreTerritorial {
  provincies: Provincia[]
  vegueries: Vegueria[]
}
