/**
 * CEMADEN PED API — Plataforma de Estações de Dados
 * Base: https://sws.cemaden.gov.br/PED/rest/
 * Auth: header `token: <JWT>`
 * Endpoint principal: /pcds-acum/acumulados-recentes?codibge=&codestacao=
 *
 * Token env: CEMADEN_TOKEN (nunca expor no cliente)
 */

export interface CemadenaAccum {
  /** Código da estação */
  codestacao: string;
  /** Nome da estação */
  nome: string;
  /** Acumulado última 1h (mm) */
  acc1h: number | null;
  /** Acumulado últimas 6h (mm) */
  acc6h: number | null;
  /** Acumulado últimas 12h (mm) */
  acc12h: number | null;
  /** Acumulado últimas 24h (mm) */
  acc24h: number | null;
  /** Acumulado últimas 48h (mm) */
  acc48h: number | null;
  /** Acumulado últimas 72h (mm) */
  acc72h: number | null;
  /** Horário da última leitura (ISO) */
  lastUpdated: string | null;
}

export interface CemadenCityResult {
  /** Slug da cidade */
  slug: string;
  /** Estação com maior acumulado em 24h (representativa) */
  primary: CemadenaAccum | null;
  /** Todas as estações da cidade */
  stations: CemadenaAccum[];
}

// ---------------------------------------------------------------------------
// Mapeamento cidade → estações CEMADEN
// codibge: código IBGE 7 dígitos do município
// stations: lista de codestacao com dados confirmados
// ---------------------------------------------------------------------------

export const CEMADEN_CITY_MAP: Record<string, { codibge: string; stations: string[] }> = {
  'itaperuna-rj':          { codibge: '3302205', stations: ['330220501A', '330220502A'] },
  'porciuncula-rj':        { codibge: '3304110', stations: ['330411001A'] },
  'carangola-mg':          { codibge: '3113305', stations: ['311330501A', '311330502A', '311330503A'] },
  'tombos-mg-jusante':     { codibge: '3169208', stations: ['316920801A', '316920802A', '316920803A'] },
  'divino-mg':             { codibge: '3122009', stations: ['312200901A', '312200902A', '312200903A'] },
  // Estações pendentes de verificação de código IBGE:
  // 'natividade-rj':      { codibge: '????', stations: [] },
  // 'cardoso-moreira-rj': { codibge: '????', stations: [] },
  // 'patrocinio-do-muriae-mg': { codibge: '????', stations: [] },
};

export function hasCemadenStation(slug: string): boolean {
  const entry = CEMADEN_CITY_MAP[slug];
  return !!entry && entry.stations.length > 0;
}

// ---------------------------------------------------------------------------
// Parser da resposta JSON do endpoint acumulados-recentes
// ---------------------------------------------------------------------------

function parseAccum(raw: Record<string, unknown>, code: string): CemadenaAccum {
  const num = (k: string) => {
    const v = raw[k];
    if (v == null || v === '' || v === '-' || v === 'null') return null;
    const n = parseFloat(String(v));
    return isNaN(n) ? null : n;
  };

  return {
    codestacao: code,
    nome: String(raw['nomeEstacao'] ?? raw['nome'] ?? code),
    acc1h:  num('acumulado1h')  ?? num('acc1hr')  ?? null,
    acc6h:  num('acumulado6h')  ?? num('acc6hr')  ?? null,
    acc12h: num('acumulado12h') ?? num('acc12hr') ?? null,
    acc24h: num('acumulado24h') ?? num('acc24hr') ?? null,
    acc48h: num('acumulado48h') ?? num('acc48hr') ?? null,
    acc72h: num('acumulado72h') ?? num('acc72hr') ?? null,
    lastUpdated: String(raw['dataMedicao'] ?? raw['data'] ?? raw['dataHora'] ?? ''),
  };
}

// ---------------------------------------------------------------------------
// Fetch para uma estação — chamado server-side via /api/cemaden
// ---------------------------------------------------------------------------

const BASE = 'https://sws.cemaden.gov.br/PED/rest';

export async function fetchCemadenAccum(
  codibge: string,
  codestacao: string,
  token: string,
): Promise<CemadenaAccum | null> {
  const url = `${BASE}/pcds-acum/acumulados-recentes?codibge=${codibge}&codestacao=${codestacao}&formato=JSON`;
  try {
    const res = await fetch(url, {
      headers: { token },
      next: { revalidate: 900 }, // cache 15 min no servidor
    });
    if (!res.ok) return null;
    const json = await res.json();

    // A API pode retornar array ou objeto único
    if (Array.isArray(json) && json.length > 0) {
      return parseAccum(json[0] as Record<string, unknown>, codestacao);
    }
    if (json && typeof json === 'object' && !('Info' in json) && !('Alerta' in json)) {
      return parseAccum(json as Record<string, unknown>, codestacao);
    }
    return null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Busca todas as estações de uma cidade e retorna a mais representativa
// ---------------------------------------------------------------------------

export async function fetchCemadenCity(slug: string, token: string): Promise<CemadenCityResult> {
  const entry = CEMADEN_CITY_MAP[slug];
  if (!entry || entry.stations.length === 0) {
    return { slug, primary: null, stations: [] };
  }

  const results = await Promise.all(
    entry.stations.map(code => fetchCemadenAccum(entry.codibge, code, token))
  );

  const stations = results.filter((s): s is CemadenaAccum => s !== null);

  // Estação representativa = a que tem maior acumulado em 24h
  const primary = stations.reduce<CemadenaAccum | null>((best, s) => {
    if (best === null) return s;
    return (s.acc24h ?? 0) > (best.acc24h ?? 0) ? s : best;
  }, null);

  return { slug, primary, stations };
}
