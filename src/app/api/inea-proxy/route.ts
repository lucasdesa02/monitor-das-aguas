/**
 * API route de fallback para scraping INEA — usada apenas em desenvolvimento local.
 * Em produção no Vercel, o /inea-proxy é tratado pelo rewrite em vercel.json (Cloudflare CDN).
 */
const INEA_PAGE_URL =
  'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php';

export interface IneaStationData {
  stationCode: string;
  stationName: string;
  waterLevelM: number;
  timestamp: string;
  status: string;
}

function cleanCell(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function parseBrazilianDateTime(dateStr: string): string | null {
  const m = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, day, month, year, hour, minute] = m;
  const iso = `${year}-${month}-${day}T${hour}:${minute}:00-03:00`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// Estações que precisamos monitorar nesta página INEA
const TARGET_NAMES: Record<string, string> = {
  Natividade: '58934500',
  Itaperuna: '58940000',
};

function parseIneaHtml(html: string): IneaStationData[] {
  const results: IneaStationData[] = [];

  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const rows = html.match(rowRegex) ?? [];

  for (const row of rows) {
    const cellRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const cells: string[] = [];
    let m;
    while ((m = cellRegex.exec(row)) !== null) {
      cells.push(cleanCell(m[1]));
    }

    if (cells.length < 16) continue;

    const stationName = cells[2];
    const code = TARGET_NAMES[stationName];
    if (!code) continue;

    const levelStr = cells[12];
    const level = parseFloat(levelStr.replace(',', '.'));
    if (isNaN(level)) continue;

    const timestamp = parseBrazilianDateTime(cells[4]);
    if (!timestamp) continue;

    results.push({
      stationCode: code,
      stationName,
      waterLevelM: level,
      timestamp,
      status: cells[5] ?? '',
    });
  }

  return results;
}

export async function GET() {
  try {
    const res = await fetch(INEA_PAGE_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9',
        Referer: 'https://alertadecheias.inea.rj.gov.br/',
      },
      // Edge Functions timeout nativo — sem signal necessário
    });

    if (!res.ok) {
      return Response.json(
        { ok: false, error: `HTTP ${res.status}`, stations: [] },
        { status: 502 }
      );
    }

    const html = await res.text();
    const stations = parseIneaHtml(html);

    return Response.json(
      { ok: true, stations, fetchedAt: new Date().toISOString() },
      { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' } }
    );
  } catch (e) {
    const err = e as Error & { cause?: { code?: string; message?: string } };
    return Response.json(
      {
        ok: false,
        error: err.message,
        cause: err.cause?.message ?? '',
        code: err.cause?.code ?? '',
        stations: [],
      },
      { status: 502 }
    );
  }
}
