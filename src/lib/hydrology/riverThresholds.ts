// src/lib/hydrology/riverThresholds.ts
// Cotas de referência para estações fluviométricas

export interface RiverThreshold {
  /** Cota de atenção em metros */
  attention: number;
  /** Cota de alerta em metros */
  alert: number;
  /** Cota de inundação em metros */
  flood: number;
  /** Fonte da informação */
  source: string;
  /** Data de divulgação ou última atualização */
  publishedAt?: string;
  /** Observações importantes */
  note?: string;
}

/**
 * Cotas de referência por estação (slug)
 * Importante: Estes valores são informativos e podem não corresponder exatamente
 * aos pontos de alagamento observados em campo.
 */
export const RIVER_THRESHOLDS: Record<string, RiverThreshold> = {
  'natividade-rj': {
    attention: 3.80,
    alert: 4.80,
    flood: 5.03,
    source: 'Atenção e Alerta: divulgação de fev/2026 (a confirmar); Transbordamento: INEA, página da estação (alertadecheias/214109320.html), conferido em 02/11/2026',
    publishedAt: '2026-11',
    note: 'Cota de transbordamento (INEA): 5,03 m. Alguns pontos da cidade alagam antes.',
  },
  // Adicionar outras estações conforme necessário
};

/**
 * Obtém as cotas de referência para uma estação
 */
export function getThresholds(stationSlug: string): RiverThreshold | null {
  return RIVER_THRESHOLDS[stationSlug] || null;
}

/**
 * Calcula a distância até a cota de inundação
 */
export function distanceToFlood(currentLevel: number, stationSlug: string): number | null {
  const thresholds = getThresholds(stationSlug);
  if (!thresholds) return null;
  
  // currentLevel em cm, converter para metros
  const levelInMeters = currentLevel / 100;
  return thresholds.flood - levelInMeters;
}

/**
 * Determina qual limiar foi ultrapassado (se houver)
 */
export function getCurrentThresholdLevel(
  currentLevel: number, 
  stationSlug: string
): 'normal' | 'attention' | 'alert' | 'flood' | null {
  const thresholds = getThresholds(stationSlug);
  if (!thresholds) return null;
  
  const levelInMeters = currentLevel / 100;
  
  if (levelInMeters >= thresholds.flood) return 'flood';
  if (levelInMeters >= thresholds.alert) return 'alert';
  if (levelInMeters >= thresholds.attention) return 'attention';
  return 'normal';
}
