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
    attention: 4.05,
    alert: 4.30,
    flood: 5.15,
    source: 'Defesa Civil de Natividade (atualizado dez/2026): atenção 4,05 m, alerta 4,30 m (ruas começam a ser invadidas), inundação 5,15 m',
    publishedAt: '2026-12',
    note: 'Cota de alerta (4,30 m): primeiras ruas começam a ser invadidas pelas águas.',
  },
  'porciuncula-rj': {
    attention: 3.80,
    alert: 4.80,
    flood: 5.20,
    source: 'INEA / Defesa Civil de Porciúncula / SACE Muriaé',
    publishedAt: '2026-11',
    note: 'Cota de transbordamento oficial: 5,20 m no Rio Carangola.',
  },
  'carangola-mg': {
    attention: 2.00,
    alert: 3.00,
    flood: 3.90,
    source: 'SGB/CPRM (SACE Muriaé) e Defesa Civil de Carangola',
    publishedAt: '2026-11',
    note: 'Cota de inundação / transbordo: 3,90 m na estação Carangola (58930000).',
  },
  'tombos-mg-jusante': {
    attention: 2.50,
    alert: 3.50,
    flood: 4.20,
    source: 'PCH Tombos Jusante (58933000) e Defesa Civil Regional',
    publishedAt: '2026-11',
    note: 'Monitoramento PCH Tombos Jusante no Rio Carangola.',
  },
  'itaperuna-rj': {
    attention: 2.90,
    alert: 3.40,
    flood: 4.00,
    source: 'SGB/CPRM (SACE Muriaé), INEA e Defesa Civil de Itaperuna',
    publishedAt: '2026-11',
    note: 'Cota de transbordamento oficial: 4,00 m na calha central do Rio Muriaé.',
  },
  'patrocinio-do-muriae-mg': {
    attention: 3.00,
    alert: 4.50,
    flood: 5.00,
    source: 'SGB/CPRM (SACE Muriaé) e Defesa Civil de Patrocínio do Muriaé',
    publishedAt: '2026-11',
    note: 'Cota de transbordamento oficial: 5,00 m no Rio Muriaé.',
  },
  'cardoso-moreira-rj': {
    attention: 3.00,
    alert: 5.00,
    flood: 7.50,
    source: 'SGB/CPRM (SACE Muriaé) e Defesa Civil de Cardoso Moreira',
    publishedAt: '2026-11',
    note: 'Cota de inundação oficial (SACE): 7,50 m (extravasamento urbano no Rio Muriaé).',
  },
  'orizania-mg': {
    attention: 1.50,
    alert: 2.20,
    flood: 3.00,
    source: 'Leitura visual da régua na câmera ao vivo (YouTube) — estimativa do usuário (dez/2026)',
    publishedAt: '2026-12',
    note: 'Cotas estimadas a partir da régua observada na câmera de monitoramento. Sem confirmação altimétrica oficial. Monitoramento experimental via visão computacional.',
  },
};

const THRESHOLD_ALIASES: Record<string, string> = {
  'natividade': 'natividade-rj',
  'porciuncula': 'porciuncula-rj',
  'carangola': 'carangola-mg',
  'tombos': 'tombos-mg-jusante',
  'itaperuna': 'itaperuna-rj',
  'patrocinio-do-muriae': 'patrocinio-do-muriae-mg',
  'cardoso-moreira': 'cardoso-moreira-rj',
  'orizania': 'orizania-mg',
};

/**
 * Obtém as cotas de referência para uma estação ou município
 */
export function getThresholds(slugOrKey: string): RiverThreshold | null {
  const direct = RIVER_THRESHOLDS[slugOrKey];
  if (direct) return direct;
  const alias = THRESHOLD_ALIASES[slugOrKey];
  if (alias) return RIVER_THRESHOLDS[alias] || null;
  return null;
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
