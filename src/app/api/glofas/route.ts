import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 60;

interface GloFasPoint {
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone: string;
  daily: {
    time: string[];
    river_discharge: number[];
  };
  daily_units: { river_discharge: string };
}

const GLOFAS_URL = 'https://flood-api.open-meteo.com/v1/flood';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const latitude = searchParams.get('latitude');
  const longitude = searchParams.get('longitude');
  const forecastDays = Math.min(parseInt(searchParams.get('days') ?? '14', 10), 16);
  // past_days: histórico de vazão real medida (máx 92 dias no GloFAS/Open-Meteo)
  const pastDays = Math.min(Math.max(parseInt(searchParams.get('past_days') ?? '0', 10), 0), 92);

  if (!latitude || !longitude) {
    return NextResponse.json(
      { error: 'Parâmetros latitude e longitude obrigatórios' },
      { status: 400 }
    );
  }

  try {
    const params = new URLSearchParams();
    params.set('latitude', latitude);
    params.set('longitude', longitude);
    params.set('daily', 'river_discharge');
    params.set('forecast_days', String(forecastDays));
    if (pastDays > 0) params.set('past_days', String(pastDays));
    params.set('timezone', 'America/Sao_Paulo');

    const url = `${GLOFAS_URL}?${params.toString()}`;
    console.log('[GloFAS API] Fetching:', url);

    const response = await fetch(url, { 
      next: { revalidate: 86400 },
      headers: { 'User-Agent': 'Monitor-das-Aguas/1.0' }
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`[GloFAS API] HTTP ${response.status}:`, text.substring(0, 500));
      console.error(`[GloFAS API] URL tentada:`, url);
      return NextResponse.json(
        { error: 'Vazão modelada indisponível', status: response.status, url },
        { status: 503 }
      );
    }

    const json = await response.json() as GloFasPoint;
    const count = json.daily.time.length;
    console.log(`[GloFAS API] Success: ${count} data points (past_days=${pastDays}, forecast_days=${forecastDays})`);

    // Separar série histórica de previsão usando today como divisor
    const today = new Date().toISOString().split('T')[0];
    const historical = json.daily.time
      .map((t, i) => ({ date: t, discharge: json.daily.river_discharge[i] }))
      .filter(d => d.date < today);
    const forecast = json.daily.time
      .map((t, i) => ({ date: t, discharge: json.daily.river_discharge[i] }))
      .filter(d => d.date >= today);

    return NextResponse.json({
      data: json,
      historical,
      forecast,
      count,
      pastDays,
      forecastDays,
      source: 'GloFAS via Open-Meteo (flood-api.open-meteo.com)',
      fetchedAt: new Date().toISOString(),
    }, { status: 200 });
  } catch (error) {
    console.error('[GloFAS API] Fetch error:', error);
    return NextResponse.json(
      { error: 'Vazão modelada indisponível', details: String(error) },
      { status: 503 }
    );
  }
}
