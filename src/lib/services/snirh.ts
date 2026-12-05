/**
 * SNIRH OWS — API pública do SNIRH/ANA para dados telemétricos em tempo real.
 * Endpoint: https://ows.snirh.gov.br/ords/servicos/hidro/mapa/{stationCode}
 * Sem autenticação. Atualiza a cada ~15 minutos na fonte.
 * Retorna: último nível (cm), chuva (mm) e vazão (m³/s) + metadados da estação.
 */

export interface SnirhStationItem {
  codigo: number;
  nome: string;
  latitude: number;
  longitude: number;
  bacia: string;
  subbacia: string;
  rio: string | null;
  estado: string;
  municipio: string;
  tipoestacao: string;
  responsavel: string;
  operadora: string;
  data_ult: string;
  chuva_ult: number | null;
  nivel_ult: number | null;
  vazao_ult: number | null;
}

export interface SnirhResponse {
  items: SnirhStationItem[];
  hasMore: boolean;
  limit: number;
  offset: number;
  count: number;
  links?: Array<{ rel: string; href: string }>;
}

export interface SnirhReading {
  stationCode: string;
  stationName: string;
  river: string | null;
  municipality: string;
  state: string;
  latitude: number;
  longitude: number;
  stationType: string;
  operator: string;
  observedAt: string;        // ISO 8601 UTC
  waterLevelCm: number | null;
  rainfallMm: number | null;
  flowRateM3s: number | null;
  source: 'SNIRH-OWS';
}

const SNIRH_BASE = 'https://ows.snirh.gov.br/ords/servicos/hidro/mapa';

// Cache em memória — TTL de 5 minutos
const cache = new Map<string, { data: SnirhReading; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

/** Normaliza timestamp do SNIRH para ISO 8601 UTC válido.
 *  SNIRH pode retornar "YYYY-MM-DD HH:MM:SS" (sem T, sem Z) — tratar como UTC. */
function normalizeDate(raw: string | null | undefined): string {
  if (!raw) return new Date().toISOString();
  if (/T.*[Z+\-]\d*$/.test(raw)) return raw;          // já tem T e offset/Z
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)) return raw.replace(' ', 'T') + 'Z';
  return raw;
}

export async function fetchSnirhStation(stationCode: string | number): Promise<SnirhReading | null> {
  const code = String(stationCode);
  const cached = cache.get(code);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  const url = `${SNIRH_BASE}/${code}?t=${Date.now()}`;

  try {
    const res = await fetch(url, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'MonitorDasAguas/1.0' },
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 0 },
    });

    if (!res.ok) {
      console.warn(`[SNIRH OWS] HTTP ${res.status} para estação ${code}`);
      return null;
    }

    const json = await res.json() as SnirhResponse;
    // Ordena por data descendente — SNIRH pode retornar múltiplos registros
    // para o mesmo código (ex: Itaperuna tem registro de 2014 junto com o atual)
    const sorted = (json.items ?? [])
      .filter(i => i.data_ult != null)
      .sort((a, b) => new Date(b.data_ult).getTime() - new Date(a.data_ult).getTime());
    const item = sorted[0] ?? json.items?.[0];
    if (!item) return null;

    const reading: SnirhReading = {
      stationCode: code,
      stationName: item.nome,
      river: item.rio,
      municipality: item.municipio,
      state: item.estado,
      latitude: item.latitude,
      longitude: item.longitude,
      stationType: item.tipoestacao,
      operator: item.operadora,
      observedAt: normalizeDate(item.data_ult),
      waterLevelCm: item.nivel_ult,
      rainfallMm: item.chuva_ult,
      flowRateM3s: item.vazao_ult,
      source: 'SNIRH-OWS',
    };

    cache.set(code, { data: reading, expiresAt: Date.now() + CACHE_TTL_MS });
    return reading;
  } catch (err) {
    console.error(`[SNIRH OWS] Erro ao buscar ${code}:`, err);
    return null;
  }
}

export async function fetchSnirhStations(codes: (string | number)[]): Promise<SnirhReading[]> {
  const results = await Promise.allSettled(codes.map(c => fetchSnirhStation(c)));
  return results
    .filter((r): r is PromiseFulfilledResult<SnirhReading | null> => r.status === 'fulfilled')
    .map(r => r.value)
    .filter((r): r is SnirhReading => r !== null);
}

// ----------------------------------------------------------------
// Endpoints históricos SNIRH OWS (públicos, sem autenticação)
// /estacao/24h/{code} → ~93 pontos a cada 15 min (últimas 24h)
// /estacao/7d/{code}  → 7 pontos diários (últimos 7 dias)
// /estacao/30d/{code} → 30 pontos diários (últimos 30 dias)
// ----------------------------------------------------------------

const SNIRH_ESTACAO_BASE = 'https://ows.snirh.gov.br/ords/servicos/hidro/estacao';

interface SnirhHistoricalItem {
  codigo: number;
  data: string;
  chuva: number | null;
  nivel: number | null;
  vazao: number | null;
}

interface SnirhHistoricalResponse {
  items?: SnirhHistoricalItem[];
}

export interface SnirhNormalizedPoint {
  stationCode: string;
  observedAt: string;
  updatedAt: string;
  valueCm: number;
  quality: 'good' | 'suspect' | 'bad';
  provenance: 'official';
}

const seriesCache = new Map<string, { data: SnirhNormalizedPoint[]; expiresAt: number }>();
const SERIES_CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchSnirhEndpointRaw(url: string): Promise<SnirhHistoricalItem[]> {
  try {
    const res = await fetch(url, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'MonitorDasAguas/1.0' },
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 0 },
    });
    if (!res.ok) return [];
    const json = await res.json() as SnirhHistoricalResponse;
    return json.items ?? [];
  } catch {
    return [];
  }
}

/**
 * Busca série histórica pública do SNIRH combinando:
 * - /24h/ → ~93 pontos a cada 15 min (últimas 24h, alta granularidade)
 * - /7d/  → 7 pontos diários (dias anteriores à janela de 24h)
 * Resultado: ~100 pontos cobrindo 7 dias — sem autenticação.
 */
export async function fetchSnirhSeries(stationCode: string | number, days = 7): Promise<SnirhNormalizedPoint[]> {
  const code = String(stationCode);
  const cacheKey = `series_${code}_${days}`;
  const cached = seriesCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) return cached.data;

  const rangeSlug = days <= 7 ? '7d' : '30d';

  const [hourlyResult, dailyResult] = await Promise.allSettled([
    fetchSnirhEndpointRaw(`${SNIRH_ESTACAO_BASE}/24h/${code}`),
    fetchSnirhEndpointRaw(`${SNIRH_ESTACAO_BASE}/${rangeSlug}/${code}`),
  ]);

  const hourlyItems = hourlyResult.status === 'fulfilled' ? hourlyResult.value : [];
  const dailyItems = dailyResult.status === 'fulfilled' ? dailyResult.value : [];

  const oldestHourlyMs = hourlyItems.length > 0
    ? Math.min(...hourlyItems.map(p => new Date(p.data).getTime()))
    : Date.now();
  const hourlyDates = new Set(hourlyItems.map(p => p.data));

  const combined: SnirhNormalizedPoint[] = [];

  for (const p of dailyItems) {
    if (p.nivel === null) continue;
    const t = new Date(p.data).getTime();
    if (t < oldestHourlyMs && !hourlyDates.has(p.data)) {
      combined.push({
        stationCode: code,
        observedAt: p.data,
        updatedAt: p.data,
        valueCm: p.nivel,
        quality: 'good',
        provenance: 'official',
      });
    }
  }

  for (const p of hourlyItems) {
    if (p.nivel === null) continue;
    combined.push({
      stationCode: code,
      observedAt: p.data,
      updatedAt: p.data,
      valueCm: p.nivel,
      quality: 'good',
      provenance: 'official',
    });
  }

  const result = combined.sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());
  seriesCache.set(cacheKey, { data: result, expiresAt: Date.now() + SERIES_CACHE_TTL_MS });
  return result;
}
