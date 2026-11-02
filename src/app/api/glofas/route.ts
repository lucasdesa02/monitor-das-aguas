import { NextRequest, NextResponse } from 'next/server';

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
  const days = searchParams.get('days') ?? '14';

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
    params.set('forecast_days', days);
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
    console.log(`[GloFAS API] Success: ${json.daily.time.length} data points`);

    return NextResponse.json({ data: json }, { status: 200 });
  } catch (error) {
    console.error('[GloFAS API] Fetch error:', error);
    return NextResponse.json(
      { error: 'Vazão modelada indisponível', details: String(error) },
      { status: 503 }
    );
  }
}
