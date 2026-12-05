/**
 * Projeção de transbordo para estações fluviométricas.
 *
 * Dois métodos:
 *  1. Extrapolação linear — usa taxa de variação das últimas 3h para estimar
 *     quando o nível atingirá a cota de inundação.
 *  2. Aviso upstream — detecta onda de cheia em estações acima e estima
 *     tempo de chegada usando tempos de viagem empíricos da bacia.
 *
 * Tempos de viagem são estimativas baseadas nas distâncias e velocidades
 * típicas de onda de cheia na bacia do Muriaé/Carangola. Recomenda-se
 * calibração com dados históricos da ANA (série adotada).
 */

import { CurrentReading } from './currentMonitoring';
import { RiverThreshold } from './riverThresholds';

// ----------------------------------------------------------------
// Tipos
// ----------------------------------------------------------------

export type RiverTrend = 'rising' | 'falling' | 'stable' | 'unknown';

export interface FloodProjection {
  method: 'linear' | 'upstream' | 'none';
  /** Tendência atual do nível */
  trend: RiverTrend;
  willFlood: boolean;
  /** Nível atual está acima da cota de inundação */
  isAboveFlood: boolean;
  /** Horas até atingir a cota de inundação (null se não projeta transbordo) */
  hoursToFlood: number | null;
  /** Timestamp estimado de transbordo (ms UTC) */
  estimatedFloodAt: number | null;
  /** Horas até retornar ao nível de atenção (null se não aplicável) */
  hoursToNormal: number | null;
  /** Timestamp estimado de retorno ao normal (ms UTC) */
  estimatedNormalAt: number | null;
  /** Taxa de variação atual em cm/h (positivo = subindo) */
  ratePerHour: number | null;
  confidence: 'high' | 'medium' | 'low';
  /** Número de leituras usadas no cálculo */
  basedOnReadings: number;
  /** Janela temporal usada em horas (null se método=upstream ou none) */
  windowHours: number | null;
  /** Timestamp de quando o estado atual começou (ms UTC) */
  stateStartedAt: number | null;
  /** Aviso de onda chegando de estação upstream */
  upstreamWarning: UpstreamWarning | null;
}

export interface UpstreamWarning {
  /** Slug da estação upstream */
  slug: string;
  /** Nome legível da estação upstream */
  label: string;
  /** Taxa de subida upstream em cm/h */
  ratePerHour: number;
  /** Nível atual upstream em metros */
  currentLevelM: number;
  /** Percentual do limiar de inundação upstream (0–1) */
  floodFraction: number;
  /** Horas até a onda chegar nesta estação */
  travelHours: number;
}

// ----------------------------------------------------------------
// Mapa de propagação de onda (upstream → downstream)
// Tempos de viagem em horas — estimativas empíricas, bacia Muriaé/Carangola
// ----------------------------------------------------------------

export const UPSTREAM_MAP: Record<string, Array<{ slug: string; label: string; travelHours: number }>> = {
  // Rio Carangola: Carangola/MG → Tombos/MG → Porciúncula/RJ → Natividade/RJ
  'tombos-mg-jusante': [
    { slug: 'carangola-mg', label: 'Carangola/MG', travelHours: 2.5 },
  ],
  'porciuncula-rj': [
    { slug: 'tombos-mg-jusante', label: 'Tombos/MG', travelHours: 4 },
    { slug: 'carangola-mg', label: 'Carangola/MG', travelHours: 6 },
  ],
  'natividade-rj': [
    { slug: 'porciuncula-rj', label: 'Porciúncula/RJ', travelHours: 3.5 },
    { slug: 'carangola-mg', label: 'Carangola/MG', travelHours: 9 },
  ],
  // Rio Muriaé: Patrocínio/MG → Itaperuna/RJ → Cardoso Moreira/RJ
  'itaperuna-rj': [
    { slug: 'patrocinio-do-muriae-mg', label: 'Patrocínio do Muriaé/MG', travelHours: 7 },
  ],
  'cardoso-moreira-rj': [
    { slug: 'itaperuna-rj', label: 'Itaperuna/RJ', travelHours: 11 },
    { slug: 'patrocinio-do-muriae-mg', label: 'Patrocínio do Muriaé/MG', travelHours: 18 },
  ],
};

// ----------------------------------------------------------------
// Cálculo da taxa de variação linear (cm/h)
// ----------------------------------------------------------------

interface LinearRate {
  ratePerHour: number;    // positivo = subindo, negativo = descendo
  currentLevelCm: number; // último nível registrado
  basedOnReadings: number;
  windowHours: number;    // janela temporal usada
}

const TREND_THRESHOLD_CM_H = 2; // abaixo de ±2 cm/h = estável

function classifyRate(rate: number): RiverTrend {
  if (rate > TREND_THRESHOLD_CM_H) return 'rising';
  if (rate < -TREND_THRESHOLD_CM_H) return 'falling';
  return 'stable';
}

/** Encontra o timestamp em que o estado atual (trend) começou, olhando pares consecutivos. */
function computeStateStartedAt(readings: CurrentReading[], currentTrend: RiverTrend): number | null {
  if (readings.length < 3 || currentTrend === 'unknown') return null;
  const valid = readings.filter(r => r.value !== null && Number.isFinite(r.value));
  if (valid.length < 3) return null;

  let stateStart: number | null = null;
  for (let i = valid.length - 2; i >= 0; i--) {
    const r1 = valid[i];
    const r2 = valid[i + 1];
    const dtMs = r2.time - r1.time;
    if (dtMs <= 0) continue;
    const pairRate = ((r2.value! - r1.value!) / dtMs) * 3_600_000;
    if (classifyRate(pairRate) === currentTrend) {
      stateStart = r1.time;
    } else {
      break;
    }
  }
  return stateStart;
}

function computeLinearRate(
  readings: CurrentReading[],
  now: number,
): LinearRate | null {
  if (readings.length < 2) return null;

  const valid = readings.filter(r => r.value !== null && Number.isFinite(r.value));
  if (valid.length < 2) return null;

  // Tenta janelas progressivas; usa todos os dados disponíveis se necessário
  const WINDOWS = [3, 6, 12, 24, 48];
  for (const windowHours of WINDOWS) {
    const cutoff = now - windowHours * 3_600_000;
    const recent = valid.filter(r => r.time >= cutoff);
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const deltaMs = last.time - first.time;
      if (deltaMs === 0) continue;
      return {
        ratePerHour: ((last.value! - first.value!) / deltaMs) * 3_600_000,
        currentLevelCm: last.value!,
        basedOnReadings: recent.length,
        windowHours,
      };
    }
  }

  // Último recurso: usa todas as leituras disponíveis (qualquer idade)
  const first = valid[0];
  const last = valid[valid.length - 1];
  const deltaMs = last.time - first.time;
  if (deltaMs === 0) return null;
  const windowHours = deltaMs / 3_600_000;
  return {
    ratePerHour: ((last.value! - first.value!) / deltaMs) * 3_600_000,
    currentLevelCm: last.value!,
    basedOnReadings: valid.length,
    windowHours,
  };
}

// ----------------------------------------------------------------
// Projeção linear para uma estação
// ----------------------------------------------------------------

type LinearResult = Pick<FloodProjection,
  'trend' | 'isAboveFlood' | 'willFlood' |
  'hoursToFlood' | 'estimatedFloodAt' |
  'hoursToNormal' | 'estimatedNormalAt' |
  'ratePerHour' | 'confidence' | 'basedOnReadings' | 'windowHours' | 'stateStartedAt'
>;

function linearProjection(
  readings: CurrentReading[],
  threshold: RiverThreshold,
  now: number
): LinearResult {
  const rate = computeLinearRate(readings, now);

  if (!rate) {
    return {
      trend: 'unknown',
      isAboveFlood: false,
      willFlood: false,
      hoursToFlood: null,
      estimatedFloodAt: null,
      hoursToNormal: null,
      estimatedNormalAt: null,
      ratePerHour: null,
      confidence: 'low',
      basedOnReadings: 0,
      windowHours: null,
      stateStartedAt: null,
    };
  }

  const floodCm = threshold.flood * 100;
  const attentionCm = threshold.attention * 100;
  const currentCm = rate.currentLevelCm;
  const isAboveFlood = currentCm >= floodCm;
  const trend = classifyRate(rate.ratePerHour);
  const stateStartedAt = computeStateStartedAt(readings, trend);

  // Projeção de retorno ao normal (descendo + acima da cota de atenção)
  let hoursToNormal: number | null = null;
  let estimatedNormalAt: number | null = null;
  if (trend === 'falling' && currentCm > attentionCm && rate.ratePerHour < 0) {
    const h = (currentCm - attentionCm) / (-rate.ratePerHour);
    if (h <= 72) {
      hoursToNormal = h;
      estimatedNormalAt = now + h * 3_600_000;
    }
  }

  // Confiança degradada para janelas maiores
  const baseConfidence: FloodProjection['confidence'] =
    rate.windowHours > 24 ? 'low' :
    rate.windowHours > 6 ? 'medium' :
    rate.ratePerHour > 15 && rate.basedOnReadings >= 4 ? 'high' :
    rate.ratePerHour > 5 && rate.basedOnReadings >= 3 ? 'medium' :
    'low';

  // Já acima da cota — ainda pode subir mais ou está descendo
  if (isAboveFlood) {
    return {
      trend,
      isAboveFlood: true,
      willFlood: true,
      hoursToFlood: 0,
      estimatedFloodAt: now,
      hoursToNormal,
      estimatedNormalAt,
      ratePerHour: rate.ratePerHour,
      confidence: 'high',
      basedOnReadings: rate.basedOnReadings,
      windowHours: rate.windowHours,
      stateStartedAt,
    };
  }

  // Descendo ou estável abaixo da cota
  if (trend !== 'rising') {
    return {
      trend,
      isAboveFlood: false,
      willFlood: false,
      hoursToFlood: null,
      estimatedFloodAt: null,
      hoursToNormal,
      estimatedNormalAt,
      ratePerHour: rate.ratePerHour,
      confidence: rate.basedOnReadings >= 4 ? 'high' : 'medium',
      basedOnReadings: rate.basedOnReadings,
      windowHours: rate.windowHours,
      stateStartedAt,
    };
  }

  // Subindo — projeta transbordo
  const remaining = floodCm - currentCm;
  const hoursToFlood = remaining / rate.ratePerHour;

  if (hoursToFlood > 48) {
    return {
      trend,
      isAboveFlood: false,
      willFlood: false,
      hoursToFlood: null,
      estimatedFloodAt: null,
      hoursToNormal: null,
      estimatedNormalAt: null,
      ratePerHour: rate.ratePerHour,
      confidence: 'low',
      basedOnReadings: rate.basedOnReadings,
      windowHours: rate.windowHours,
      stateStartedAt,
    };
  }

  return {
    trend,
    isAboveFlood: false,
    willFlood: true,
    hoursToFlood,
    estimatedFloodAt: now + hoursToFlood * 3_600_000,
    hoursToNormal: null,
    estimatedNormalAt: null,
    ratePerHour: rate.ratePerHour,
    confidence: baseConfidence,
    basedOnReadings: rate.basedOnReadings,
    windowHours: rate.windowHours,
    stateStartedAt,
  };
}

// ----------------------------------------------------------------
// Aviso de onda upstream
// ----------------------------------------------------------------

function checkUpstreamWarning(
  slug: string,
  allReadings: Record<string, CurrentReading[]>,
  allThresholds: Record<string, RiverThreshold | null>,
  now: number
): UpstreamWarning | null {
  const upstreamList = UPSTREAM_MAP[slug];
  if (!upstreamList) return null;

  for (const upstream of upstreamList) {
    const upReadings = allReadings[upstream.slug];
    if (!upReadings || upReadings.length < 2) continue;

    const upThreshold = allThresholds[upstream.slug];
    if (!upThreshold) continue;

    const rate = computeLinearRate(upReadings, now);
    if (!rate || rate.ratePerHour <= 5) continue; // Só avisa se subindo > 5 cm/h

    const currentLevelM = rate.currentLevelCm / 100;
    const floodFraction = currentLevelM / upThreshold.flood;

    // Avisa se upstream está subindo E já está acima de 60% da cota de inundação
    if (floodFraction >= 0.6 && rate.ratePerHour > 5) {
      return {
        slug: upstream.slug,
        label: upstream.label,
        ratePerHour: rate.ratePerHour,
        currentLevelM,
        floodFraction,
        travelHours: upstream.travelHours,
      };
    }
  }

  return null;
}

// ----------------------------------------------------------------
// Função principal
// ----------------------------------------------------------------

export function computeFloodProjection(
  slug: string,
  readings: CurrentReading[],
  threshold: RiverThreshold,
  now: number,
  allReadings: Record<string, CurrentReading[]>,
  allThresholds: Record<string, RiverThreshold | null>
): FloodProjection {
  const sorted = [...readings].sort((a, b) => a.time - b.time);

  const linear = linearProjection(sorted, threshold, now);
  const upstreamWarning = checkUpstreamWarning(slug, allReadings, allThresholds, now);

  // Determina método principal usado
  const method: FloodProjection['method'] =
    linear.basedOnReadings >= 2 ? 'linear' :
    upstreamWarning ? 'upstream' :
    'none';

  return {
    method,
    ...linear,
    upstreamWarning,
  };
}
