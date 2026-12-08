import { NextResponse } from 'next/server';
import { MUNICIPIOS_METEO } from '@/lib/services/openMeteoService';
import { fetchCptecForecast } from '@/lib/services/cptecService';

export const maxDuration = 20;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug') ?? 'natividade';

  const muni = MUNICIPIOS_METEO.find(m => m.slug === slug) ?? MUNICIPIOS_METEO[0];
  const forecast = await fetchCptecForecast(muni.latitude, muni.longitude);

  if (!forecast) {
    return NextResponse.json(
      { error: 'CPTEC/INPE indisponível' },
      { status: 503, headers: { 'Cache-Control': 'public, max-age=60' } }
    );
  }

  return NextResponse.json(forecast, {
    headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=1800' },
  });
}
