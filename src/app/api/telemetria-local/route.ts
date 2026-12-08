import { NextResponse } from 'next/server';
import { fetchSnirhStation, fetchSnirhSeries } from '@/lib/services/snirh';
import { getCurrentThresholdLevel } from '@/lib/hydrology/riverThresholds';

export const maxDuration = 30;

const VALID_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
  'divino-mg',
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
  'divino-mg': 58924000,
  'carangola-mg': 58930000,
  'patrocinio-do-muriae-mg': 58920000,
  'itaperuna-rj': 58940000,
  'cardoso-moreira-rj': 58960000,
  'tombos-mg-jusante': 58933000,
};

// Estações cobertas pelo SACE/SGB (latência ~40 min) — SNIRH tem 27h de lag, nunca exibido aqui
const SACE_COVERED = new Set<StationSlug>([
  'patrocinio-do-muriae-mg',
  'carangola-mg',
  'itaperuna-rj',
  'cardoso-moreira-rj',
  'porciuncula-rj',
]);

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

  if (SACE_COVERED.has(stationSlug as StationSlug)) {
    return NextResponse.json({
      stationSlug,
      anaCode: stationCode,
      source: 'SACE/SGB',
      hydrologicalStatus: 'unknown',
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: 0,
      waterLevel: null,
      rainfall: null,
      flowRate: null,
      fetchedAt: new Date().toISOString(),
      note: 'Coberto pelo SACE/SGB com maior frequência — SNIRH desabilitado para esta estação',
    }, { status: 503, headers: { 'Cache-Control': 'public, max-age=900' } });
  }

  try {
    // Busca série histórica + leitura atual em paralelo
    const [snirh, snirhSeries] = await Promise.allSettled([
      fetchSnirhStation(stationCode),
      fetchSnirhSeries(stationCode, days),
    ]);

    const latest = snirh.status === 'fulfilled' ? snirh.value : null;
    const historicalSeries = snirhSeries.status === 'fulfilled' ? snirhSeries.value : [];

    if (!latest && historicalSeries.length === 0) {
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

    const hydrologicalStatus = latest?.waterLevelCm !== null && latest?.waterLevelCm !== undefined
      ? (getCurrentThresholdLevel(latest.waterLevelCm, stationSlug) ?? 'unknown')
      : 'unknown';

    // Série de nível: histórico do SNIRH (7d diário + 24h em 15 min)
    const waterLevelData = historicalSeries.length > 0
      ? historicalSeries.map(p => ({
          stationCode: p.stationCode,
          observedAt: p.observedAt,
          updatedAt: p.updatedAt,
          valueCm: p.valueCm,
          quality: p.quality,
          provenance: p.provenance,
        }))
      : [];

    // Leitura mais recente de chuva e vazão (ponto único do SNIRH OWS)
    const observedAt = latest?.observedAt ?? (waterLevelData[waterLevelData.length - 1]?.observedAt);

    const rainfallData = latest?.rainfallMm !== null && latest?.rainfallMm !== undefined ? [{
      stationCode: String(stationCode),
      observedAt: latest!.observedAt,
      updatedAt: new Date().toISOString(),
      valueMm: latest!.rainfallMm!,
      quality: 'good' as const,
      provenance: 'official' as const,
    }] : [];

    const flowRateData = latest?.flowRateM3s !== null && latest?.flowRateM3s !== undefined ? [{
      stationCode: String(stationCode),
      observedAt: latest!.observedAt,
      updatedAt: new Date().toISOString(),
      valueM3s: latest!.flowRateM3s!,
      quality: 'good' as const,
      provenance: 'official' as const,
    }] : [];

    return NextResponse.json({
      stationSlug,
      anaCode: stationCode,
      source: 'SNIRH OWS',
      hydrologicalStatus,
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: waterLevelData.length,
      waterLevel: waterLevelData.length > 0 ? { data: waterLevelData, observedAt } : null,
      rainfall: rainfallData.length > 0 ? { data: rainfallData, observedAt } : null,
      flowRate: flowRateData.length > 0 ? { data: flowRateData, observedAt } : null,
      fetchedAt: new Date().toISOString(),
      note: `SNIRH OWS — ${waterLevelData.length} ponto(s) de nível, Chuva: ${latest?.rainfallMm ?? '—'} mm, Vazão: ${latest?.flowRateM3s ?? '—'} m³/s`,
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
