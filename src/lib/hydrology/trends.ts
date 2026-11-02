import { DataProvenance, DataQuality } from '@/types/hydrology';

export type TrendDirection = 'rising' | 'falling' | 'stable' | 'insufficient_data';

export interface TrendAnalysisResult {
  direction: TrendDirection;
  rateCmPerHour: number | null;
  formattedRate: string;
  status: 'success' | 'insufficient_data' | 'abnormal_interval' | 'invalid';
  provenance: DataProvenance;
}

/**
 * Analisa a tendência hidrológica entre uma série de observações recentes.
 * Utiliza horários de observação e diferencia proveniência e qualidade dos dados.
 */
export interface ObservationPoint {
  timestamp: string;
  value: number | null;
  quality: DataQuality;
  provenance: DataProvenance;
}

export function analyzeTrend(
  observations: ObservationPoint[],
  stabilityToleranceCmPerHour: number = 1.0
): TrendAnalysisResult {
  if (!observations || observations.length < 2) {
    return {
      direction: 'insufficient_data',
      rateCmPerHour: null,
      formattedRate: '—',
      status: 'insufficient_data',
      provenance: 'experimental',
    };
  }

  // Ordena por timestamp cronológico
  const sorted = [...observations].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const latest = sorted[sorted.length - 1];
  const previous = sorted[sorted.length - 2];

  if (
    latest.value === null ||
    previous.value === null ||
    latest.quality === 'missing' ||
    previous.quality === 'missing' ||
    latest.quality === 'invalid' ||
    previous.quality === 'invalid'
  ) {
    return {
      direction: 'insufficient_data',
      rateCmPerHour: null,
      formattedRate: '—',
      status: 'insufficient_data',
      provenance: latest.provenance,
    };
  }

  const t1 = new Date(previous.timestamp).getTime();
  const t2 = new Date(latest.timestamp).getTime();
  const hoursElapsed = (t2 - t1) / (1000 * 60 * 60);

  if (hoursElapsed <= 0 || isNaN(hoursElapsed)) {
    return {
      direction: 'insufficient_data',
      rateCmPerHour: null,
      formattedRate: '—',
      status: 'abnormal_interval',
      provenance: latest.provenance,
    };
  }

  const diff = latest.value - previous.value;
  const rate = Math.round((diff / hoursElapsed) * 100) / 100;

  if (!isFinite(rate)) {
    return {
      direction: 'insufficient_data',
      rateCmPerHour: null,
      formattedRate: '—',
      status: 'invalid',
      provenance: latest.provenance,
    };
  }

  let direction: TrendDirection = 'stable';
  if (rate > stabilityToleranceCmPerHour) {
    direction = 'rising';
  } else if (rate < -stabilityToleranceCmPerHour) {
    direction = 'falling';
  }

  const sign = rate > 0 ? '+' : '';
  const formattedRate = `${sign}${rate} cm/h`;

  return {
    direction,
    rateCmPerHour: rate,
    formattedRate,
    status: 'success',
    provenance: latest.provenance,
  };
}
