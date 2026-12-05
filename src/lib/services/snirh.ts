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
