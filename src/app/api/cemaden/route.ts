import { NextRequest, NextResponse } from 'next/server';
import { fetchCemadenCity, hasCemadenStation } from '@/lib/services/cemaden';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug');
  if (!slug) {
    return NextResponse.json({ error: 'slug obrigatório' }, { status: 400 });
  }

  if (!hasCemadenStation(slug)) {
    return NextResponse.json({ error: 'Sem estação CEMADEN para esta cidade' }, { status: 404 });
  }

  const token = process.env.CEMADEN_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'CEMADEN_TOKEN não configurado' }, { status: 503 });
  }

  const result = await fetchCemadenCity(slug, token);

  return NextResponse.json(result, {
    headers: {
      'Cache-Control': 'public, max-age=900, stale-while-revalidate=1800',
    },
  });
}
