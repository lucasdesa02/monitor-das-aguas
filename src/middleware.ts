/**
 * Middleware de edge (Cloudflare) para proxiar o INEA Alerta de Cheias.
 * Rodando na edge da Cloudflare, usa IPs que o INEA não bloqueia (ao contrário das
 * funções serverless na AWS). Intercepta GET /inea-data e devolve o HTML do INEA.
 */
import { NextRequest, NextResponse } from 'next/server';

const INEA_URL =
  'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php';

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname !== '/inea-data') {
    return NextResponse.next();
  }

  try {
    const ineaRes = await fetch(INEA_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Referer: 'https://alertadecheias.inea.rj.gov.br/',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
    });

    if (!ineaRes.ok) {
      return NextResponse.json(
        { error: `INEA HTTP ${ineaRes.status}` },
        { status: 502 }
      );
    }

    const html = await ineaRes.text();
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-cache',
        'X-Inea-Proxy': 'edge',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}

export const config = {
  matcher: ['/inea-data'],
};
