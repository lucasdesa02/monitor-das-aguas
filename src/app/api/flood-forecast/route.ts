import { NextResponse } from 'next/server';
import { fetchFloodForecast, FLOOD_FORECAST_COORDS } from '@/lib/services/floodForecastService';

export const maxDuration = 30;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const station = searchParams.get('station');

  if (!station || !FLOOD_FORECAST_COORDS[station]) {
    return NextResponse.json(
      { error: 'Estação inválida', available: Object.keys(FLOOD_FORECAST_COORDS) },
      { status: 400 }
    );
  }

  try {
    const result = await fetchFloodForecast(station);
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=1800, stale-while-revalidate=3600' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido';
    return NextResponse.json({ error: message, station }, { status: 502 });
  }
}
