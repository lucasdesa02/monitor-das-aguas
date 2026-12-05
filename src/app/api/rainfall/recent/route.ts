import { NextResponse } from 'next/server';
import { fetchSnirhStation } from '@/lib/services/snirh';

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

    if (!snirh || snirh.rainfallMm === null) {
      return NextResponse.json({
        stationSlug,
        stationCode,
        source: 'SNIRH OWS',
        period: { start: formatDate(startDate), end: formatDate(endDate) },
        count: 0,
        data: [],
        fetchedAt: new Date().toISOString(),
        error: 'Sem dados de chuva disponíveis para esta estação',
      }, {
        status: 503,
        headers: { 'Cache-Control': 'public, max-age=60' },
      });
    }

    const data = [{
      stationCode: String(stationCode),
      observedAt: snirh.observedAt,
      updatedAt: new Date().toISOString(),
      valueMm: snirh.rainfallMm,
      quality: 'good' as const,
      provenance: 'official' as const,
    }];

    return NextResponse.json({
      stationSlug,
      stationCode,
      source: `SNIRH OWS — ${snirh.stationName}`,
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: data.length,
      data,
      observedAt: snirh.observedAt,
      fetchedAt: new Date().toISOString(),
      note: `Chuva: ${snirh.rainfallMm} mm (última leitura SNIRH OWS)`,
    }, {
      headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=600' },
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    return NextResponse.json({
      stationSlug,
      stationCode,
      source: 'Erro',
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: 0,
      data: [],
      fetchedAt: new Date().toISOString(),
      error: message,
    }, {
      status: 500,
      headers: { 'Cache-Control': 'public, max-age=60' },
    });
  }
}
