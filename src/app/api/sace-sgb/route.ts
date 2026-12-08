import { NextResponse } from 'next/server';
import { fetchSaceStation, SACE_STATIONS } from '@/lib/services/saceSgbService';

export const maxDuration = 30;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug') ?? '';

  if (!slug) {
    return NextResponse.json({
      error: 'Parâmetro slug obrigatório',
      available: SACE_STATIONS.map(s => s.slug),
    }, { status: 400 });
  }

  const data = await fetchSaceStation(slug);

  if (!data) {
    return NextResponse.json(
      { error: 'Estação não encontrada ou indisponível', slug },
      { status: 404 },
    );
  }

  return NextResponse.json(data, {
    headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=300' },
  });
}
