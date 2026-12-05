import { NextResponse } from 'next/server';


const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const YOUTUBE_ID_RE = /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/g;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const source = searchParams.get('source');
  if (!source) return NextResponse.json({ error: 'source obrigatório' }, { status: 400 });

  try {
    const res = await fetch(source, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return NextResponse.json({ videoIds: [], error: `HTTP ${res.status}` });

    const html = await res.text();
    const ids: string[] = [];
    let m: RegExpExecArray | null;
    YOUTUBE_ID_RE.lastIndex = 0;
    while ((m = YOUTUBE_ID_RE.exec(html)) !== null) {
      if (!ids.includes(m[1])) ids.push(m[1]);
    }

    return NextResponse.json({ videoIds: ids, fetchedAt: new Date().toISOString() }, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro';
    return NextResponse.json({ videoIds: [], error: msg }, { status: 502 });
  }
}
