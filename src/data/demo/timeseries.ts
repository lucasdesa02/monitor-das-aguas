import { TimeSeriesDataPoint } from '@/types/hydrology';

export interface ProjectionDataPoint {
  timestamp: string;
  dateStr: string;
  observedValue: number | null;
  projectedValue: number | null;
  upperBound: number | null;
  lowerBound: number | null;
  type: 'observed' | 'projected';
}

/**
 * Gera uma série temporal demonstrativa e determinística de 30 dias (720 horas)
 * para exibição exclusiva no gráfico de demonstração.
 */
export function generateDemoTimeSeries(): TimeSeriesDataPoint[] {
  const points: TimeSeriesDataPoint[] = [];
  const now = new Date('2026-10-29T12:00:00Z');
  const totalHours = 30 * 24; // 30 dias

  for (let i = totalHours; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 60 * 60 * 1000);
    // Função determinística com base na hora e dia para simular oscilação de nível de rio
    const base = 210;
    const wave1 = Math.sin(i / 36) * 45;
    const wave2 = Math.cos(i / 12) * 15;
    const trend = Math.sin(i / 200) * 20;
    const value = Math.max(80, Math.round((base + wave1 + wave2 + trend) * 10) / 10);

    const dateStr = d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    points.push({
      timestamp: d.toISOString(),
      dateStr,
      value,
      unit: 'cm',
      provenance: 'demonstrative',
    });
  }

  return points;
}

export function generateDemoProjections(
  scenario: 'subida' | 'descida' | 'estabilidade'
): ProjectionDataPoint[] {
  const historical = generateDemoTimeSeries();
  const recentObs = historical.slice(-24); // últimas 24h observadas

  const results: ProjectionDataPoint[] = [];

  recentObs.forEach((pt) => {
    results.push({
      timestamp: pt.timestamp,
      dateStr: pt.dateStr,
      observedValue: pt.value,
      projectedValue: null,
      upperBound: null,
      lowerBound: null,
      type: 'observed',
    });
  });

  const lastVal = recentObs[recentObs.length - 1].value;
  const now = new Date('2026-10-29T12:00:00Z');

  for (let h = 1; h <= 12; h++) {
    const d = new Date(now.getTime() + h * 60 * 60 * 1000);
    let delta = 0;
    if (scenario === 'subida') delta = h * 3.5;
    if (scenario === 'descida') delta = -h * 3.0;
    if (scenario === 'estabilidade') delta = Math.sin(h / 2) * 2;

    const projVal = Math.round((lastVal + delta) * 10) / 10;
    const uncertainty = h * 2.5;

    const dateStr = d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    results.push({
      timestamp: d.toISOString(),
      dateStr,
      observedValue: null,
      projectedValue: projVal,
      upperBound: Math.round((projVal + uncertainty) * 10) / 10,
      lowerBound: Math.max(0, Math.round((projVal - uncertainty) * 10) / 10),
      type: 'projected',
    });
  }

  return results;
}

export function filterTimeSeries(
  points: TimeSeriesDataPoint[],
  period: '6h' | '12h' | '24h' | '7d' | '30d'
): TimeSeriesDataPoint[] {
  const hoursMap = {
    '6h': 6,
    '12h': 12,
    '24h': 24,
    '7d': 7 * 24,
    '30d': 30 * 24,
  };

  const count = hoursMap[period] || 24;
  return points.slice(-count);
}

