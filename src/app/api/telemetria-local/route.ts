import { NextResponse } from 'next/server';
import { fetchSnirhStation } from '@/lib/services/snirh';
import { getCurrentThresholdLevel } from '@/lib/hydrology/riverThresholds';
import { pushHistory, getHistory, HistoricalPoint } from '@/lib/services/serverReadingHistory';

export const maxDuration = 30;

const VALID_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
  'carangola-mg',
  'patrocinio-do-muriae-mg',
  'itaperuna-rj',
  'cardoso-moreira-rj',
  'tombos-mg-jusante',
] as const;

type StationSlug = typeof VALID_STATIONS[number];

const STATION_SLUG_TO_CODE: Record<StationSlug, number> = {
  'natividade-rj': 58934500,
  'porciuncula-rj': 58934000,
  'carangola-mg': 58930000,
  'patrocinio-do-muriae-mg': 58920000,
  'itaperuna-rj': 58940000,
  'cardoso-moreira-rj': 58960000,
  'tombos-mg-jusante': 58933000,
};

function formatDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stationSlug = searchParams.get('station') || 'natividade-rj';
  const days = Math.min(Math.max(parseInt(searchParams.get('days') || '7', 10), 1), 30);

  if (!VALID_STATIONS.includes(stationSlug as StationSlug)) {
    return NextResponse.json({ error: 'Estação não permitida', stationSlug }, { status: 400 });
  }

  const stationCode = STATION_SLUG_TO_CODE[stationSlug as StationSlug];
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

  try {
    const snirh = await fetchSnirhStation(stationCode);

    if (!snirh) {
      return NextResponse.json({
        stationSlug,
        anaCode: stationCode,
        source: 'SNIRH OWS',
        hydrologicalStatus: 'unknown',
        period: { start: formatDate(startDate), end: formatDate(endDate) },
        count: 0,
        waterLevel: null,
        rainfall: null,
        flowRate: null,
        fetchedAt: new Date().toISOString(),
        error: 'Estação não encontrada no SNIRH OWS',
      }, {
        status: 503,
        headers: { 'Cache-Control': 'public, max-age=60' },
      });
    }

    const hydrologicalStatus = snirh.waterLevelCm !== null
      ? (getCurrentThresholdLevel(snirh.waterLevelCm, stationSlug) ?? 'unknown')
      : 'unknown';

    // Acumula histórico de nível no servidor — SNIRH retorna apenas 1 ponto,
    // mas ao acumular entre requisições construímos série suficiente para projeção.
    let waterLevelHistory: HistoricalPoint[] = [];
    if (snirh.waterLevelCm !== null) {
      const freshPoint: HistoricalPoint = {
        stationCode: String(stationCode),
        observedAt: snirh.observedAt,
        updatedAt: new Date().toISOString(),
        valueCm: snirh.waterLevelCm,
        quality: 'good',
        provenance: 'official',
      };
      pushHistory(stationSlug, [freshPoint]);
      waterLevelHistory = getHistory(stationSlug, days);
      if (waterLevelHistory.length === 0) waterLevelHistory = [freshPoint];
    }

    const waterLevelData = waterLevelHistory;

    const rainfallData = snirh.rainfallMm !== null ? [{
      stationCode: String(stationCode),
      observedAt: snirh.observedAt,
      updatedAt: new Date().toISOString(),
      valueMm: snirh.rainfallMm,
      quality: 'good' as const,
      provenance: 'official' as const,
    }] : [];

    const flowRateData = snirh.flowRateM3s !== null ? [{
      stationCode: String(stationCode),
      observedAt: snirh.observedAt,
      updatedAt: new Date().toISOString(),
      valueM3s: snirh.flowRateM3s,
      quality: 'good' as const,
      provenance: 'official' as const,
    }] : [];

    return NextResponse.json({
      stationSlug,
      anaCode: stationCode,
      source: `SNIRH OWS — ${snirh.stationName}`,
      hydrologicalStatus,
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: waterLevelData.length,
      waterLevel: waterLevelData.length > 0 ? { data: waterLevelData, observedAt: snirh.observedAt } : null,
      rainfall: rainfallData.length > 0 ? { data: rainfallData, observedAt: snirh.observedAt } : null,
      flowRate: flowRateData.length > 0 ? { data: flowRateData, observedAt: snirh.observedAt } : null,
      fetchedAt: new Date().toISOString(),
      note: `Dados SNIRH OWS para ${snirh.stationName}. Nível: ${snirh.waterLevelCm ?? '—'} cm (${waterLevelData.length} ponto(s) histórico(s)), Chuva: ${snirh.rainfallMm ?? '—'} mm, Vazão: ${snirh.flowRateM3s ?? '—'} m³/s`,
    }, {
      headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=600' },
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    return NextResponse.json({
      stationSlug,
      anaCode: stationCode,
      source: 'Erro',
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: 0,
      waterLevel: null,
      rainfall: null,
      flowRate: null,
      fetchedAt: new Date().toISOString(),
      error: message,
    }, {
      status: 500,
      headers: { 'Cache-Control': 'public, max-age=60' },
    });
  }
}
