/** Conector para ANA HidroWebService - séries telemétricas (cota/nível/vazão/chuva).
 * Baseado no Manual Oficial ANA (20/02/2026).
 * Autenticação: OAUth/v1 com Identificador e Senha no header → Bearer Token (60 min).
 * Série adotada: HidroinfoanaSerieTelemetricaAdotada/v1 — 1 estação por requisição,
 * Range Intervalo enum (MINUTO_5 a DIAS_30), Tipo Filtro Data (DATA_LEITURA|DATA_ULTIMA_ATUALIZACAO).
 * Resposta: Cota_Adotada em cm, Cota_Adotada_Status (0=ok,1=suspeito,2=ruim),
 * Data_Hora_Medicao vs Data_Atualizacao, codigoestacao.
 */
export interface AnaHidroWebTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface AnaTelemetricSeriesParams {
  stationCode: number;
  startDate: string;
  endDate: string;
  filterType?: 'DATA_LEITURA' | 'DATA_ULTIMA_ATUALIZACAO';
}

export interface AnaTelemetricDataPointRaw {
  codigoestacao: string | number;
  Cota_Adotada: string | number;
  Cota_Adotada_Status: string | number;
  Data_Hora_Medicao: string;
  Data_Atualizacao: string;
  Chuva_Adotada?: string | number;
  Chuva_Adotada_Status?: string | number;
  Vazao_Adotada?: string | number;
  Vazao_Adotada_Status?: string | number;
}

export interface AnaTelemetricSeriesResponse {
  status: string;
  code: number;
  message: string;
  items: AnaTelemetricDataPointRaw[];
}

const ANA_BASE_URL = 'https://www.ana.gov.br/hidrowebservice';
const ANA_TOKEN_URL = `${ANA_BASE_URL}/EstacoesTelemetricas/OAUth/v1`;
const ANA_ADOTADA_URL = `${ANA_BASE_URL}/EstacoesTelemetricas/HidroinfoanaSerieTelemetricaAdotada/v1`;
const ANA_HIDROSAT_URL = `${ANA_BASE_URL}/EstacoesTelemetricas/HidrosatSerieDados/v1`;
const ANA_INVENTARIO_URL = `${ANA_BASE_URL}/EstacoesTelemetricas/HidroInventarioEstacoes/v1`;

// Cache em memória para séries telemétricas (TTL: 5 minutos)
interface CachedTelemetricData {
  data: AnaTelemetricDataPointRaw[];
  expiresAt: number;
}

const telemetricCache = new Map<string, CachedTelemetricData>();
const TELEMETRIC_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

function getCacheKey(stationCode: number, startDate: string, endDate: string, filterType: string): string {
  return `${stationCode}:${startDate}:${endDate}:${filterType}`;
}

function getCachedTelemetricData(key: string): AnaTelemetricDataPointRaw[] | null {
  const cached = telemetricCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }
  if (cached) {
    telemetricCache.delete(key);
  }
  return null;
}

function setCachedTelemetricData(key: string, data: AnaTelemetricDataPointRaw[]): void {
  telemetricCache.set(key, {
    data,
    expiresAt: Date.now() + TELEMETRIC_CACHE_TTL_MS,
  });
}

export function getRangeInterval(days: number): string {
  if (days <= 1) return 'HORA_24';
  if (days <= 2) return 'DIAS_2';
  if (days <= 7) return 'DIAS_7';
  if (days <= 14) return 'DIAS_14';
  if (days <= 21) return 'DIAS_21';
  return 'DIAS_30';
}

let cachedToken: string | null = null;
let tokenExpiry: number = 0;

async function getAnaToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && now < tokenExpiry - 60000) return cachedToken;

  const identifier = process.env.ANA_HIDROWEB_IDENTIFIER;
  const password = process.env.ANA_HIDROWEB_PASSWORD;

  if (!identifier || !password) {
    throw new Error('Credenciais ANA HidroWeb não configuradas (ANA_HIDROWEB_IDENTIFIER, ANA_HIDROWEB_PASSWORD)');
  }

  const response = await fetch(ANA_TOKEN_URL, {
    method: 'GET',
    headers: { 'Identificador': identifier, 'Senha': password, 'Accept': 'application/json' },
  });

  if (!response.ok) throw new Error(`ANA Auth failed: ${response.status} ${response.statusText}`);

  const data = await response.json() as AnaHidroWebTokenResponse;
  cachedToken = data.access_token;
  tokenExpiry = now + data.expires_in * 1000;
  return cachedToken;
}

function buildSeriesUrl(stationCode: number, filterType: 'DATA_LEITURA' | 'DATA_ULTIMA_ATUALIZACAO', rangeInterval: string): string {
  const params = new URLSearchParams();
  params.set('Código da Estação', String(stationCode));
  params.set('Tipo Filtro Data', filterType);
  params.set('Range Intervalo de busca', rangeInterval);
  return `${ANA_ADOTADA_URL}?${params.toString()}`;
}

async function doFetchAnaSeries(url: string): Promise<AnaTelemetricDataPointRaw[]> {
  const token = await getAnaToken();
  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    if (response.status === 401) {
      // Token inválido — invalida cache e tenta uma vez com token fresco
      cachedToken = null;
      const freshToken = await getAnaToken();
      const retry = await fetch(url, {
        headers: { 'Authorization': `Bearer ${freshToken}`, 'Accept': 'application/json' },
        signal: AbortSignal.timeout(30000),
      });
      if (!retry.ok) throw new Error(`ANA series fetch failed after retry: ${retry.status} ${retry.statusText}`);
      const retryData = await retry.json() as AnaTelemetricSeriesResponse;
      if (retryData.code !== 200 && retryData.code !== 201) {
        throw new Error(`ANA API error (retry): ${retryData.message} (code ${retryData.code})`);
      }
      return retryData.items || [];
    }
    throw new Error(`ANA series fetch failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as AnaTelemetricSeriesResponse;
  if (data.code !== 200 && data.code !== 201) {
    throw new Error(`ANA API error: ${data.message} (code ${data.code})`);
  }
  return data.items || [];
}

export async function fetchAnaTelemetricSeries(params: AnaTelemetricSeriesParams): Promise<AnaTelemetricDataPointRaw[]> {
  const cacheKey = getCacheKey(params.stationCode, params.startDate, params.endDate, params.filterType ?? 'DATA_LEITURA');

  const cachedData = getCachedTelemetricData(cacheKey);
  if (cachedData) {
    console.log(`[ANA] Cache hit for ${params.stationCode}`);
    return cachedData;
  }

  const daysDiff = Math.ceil((new Date(params.endDate).getTime() - new Date(params.startDate).getTime()) / (1000 * 60 * 60 * 24));
  const rangeInterval = getRangeInterval(Math.max(1, daysDiff));
  const url = buildSeriesUrl(params.stationCode, params.filterType ?? 'DATA_LEITURA', rangeInterval);

  const items = await doFetchAnaSeries(url);
  setCachedTelemetricData(cacheKey, items);
  console.log(`[ANA] Cached data for ${params.stationCode} (${items.length} items)`);
  return items;
}

export interface NormalizedWaterLevelPoint {
  stationCode: string;
  observedAt: string;
  updatedAt: string;
  valueCm: number;
  quality: 'good' | 'suspect' | 'bad';
  provenance: 'official';
}

export function normalizeWaterLevelData(raw: AnaTelemetricDataPointRaw[]): NormalizedWaterLevelPoint[] {
  // Fuso horário de Brasília (BRT = UTC-3, sem DST nas datas do manual)
  const BRT_OFFSET_MS = -3 * 60 * 60 * 1000;

  return raw
    .filter(item => item.Cota_Adotada !== undefined && item.Cota_Adotada !== null && item.Cota_Adotada !== '')
    .map(item => {
      const status = Number(item.Cota_Adotada_Status);
      
      // Parse timestamps as BRT (local time in Brazil) and convert to UTC ISO
      const parseBRT = (dateStr: string) => {
        const [datePart, timePart] = dateStr.split(' ');
        const [year, month, day] = datePart.split('-').map(Number);
        const [hour, minute, secondMs] = timePart.split(':');
        const [second, ms] = secondMs.split('.').map(s => Number(s));
        // Create date in BRT and convert to UTC
        return new Date(Date.UTC(year, month - 1, day, Number(hour), Number(minute), second, ms || 0) - BRT_OFFSET_MS).toISOString();
      };

      return {
        stationCode: String(item.codigoestacao),
        observedAt: parseBRT(item.Data_Hora_Medicao),
        updatedAt: parseBRT(item.Data_Atualizacao),
        valueCm: Number(item.Cota_Adotada),
        quality: status === 0 ? 'good' : status === 1 ? 'suspect' : 'bad',
        provenance: 'official' as const,
      };
    });
}

function buildHidrosatUrl(stationCode: number, startDate: string, endDate: string, filterType: 'DATA_LEITURA' | 'DATA_ULTIMA_ATUALIZACAO'): string {
  const params = new URLSearchParams();
  params.set('Código da Estação', String(stationCode));
  params.set('Tipo Filtro Data', filterType);
  params.set('Data Inicial (yyyy-MM-dd)', startDate);
  params.set('Data Final (yyyy-MM-dd)', endDate);
  return `${ANA_HIDROSAT_URL}?${params.toString()}`;
}

/** Busca série histórica via HidrosatSerieDados/v1 (suporta range de datas explícito — melhor para histórico). */
export async function fetchAnaHidrosatSeries(params: AnaTelemetricSeriesParams): Promise<AnaTelemetricDataPointRaw[]> {
  const cacheKey = `hidrosat:${getCacheKey(params.stationCode, params.startDate, params.endDate, params.filterType ?? 'DATA_LEITURA')}`;

  const cachedData = getCachedTelemetricData(cacheKey);
  if (cachedData) {
    console.log(`[ANA Hidrosat] Cache hit for ${params.stationCode}`);
    return cachedData;
  }

  const token = await getAnaToken();
  const url = buildHidrosatUrl(params.stationCode, params.startDate, params.endDate, params.filterType ?? 'DATA_LEITURA');

  const items = await doFetchAnaSeries(url);
  setCachedTelemetricData(cacheKey, items);
  console.log(`[ANA Hidrosat] Cached ${items.length} points for ${params.stationCode}`);
  return items;
}

/** Busca série histórica tentando HidrosatSerieDados (melhor) e caindo para HidroinfoanaSerieTelemetrica (fallback). */
export async function fetchAnaFullSeries(params: AnaTelemetricSeriesParams): Promise<{ items: NormalizedWaterLevelPoint[]; source: 'hidrosat' | 'adotada' }> {
  try {
    const raw = await fetchAnaHidrosatSeries(params);
    if (raw.length > 0) {
      return { items: normalizeWaterLevelData(raw), source: 'hidrosat' };
    }
  } catch (err) {
    console.warn(`[ANA] Hidrosat falhou para ${params.stationCode}, tentando série adotada:`, err);
  }

  const raw = await fetchAnaTelemetricSeries(params);
  return { items: normalizeWaterLevelData(raw), source: 'adotada' };
}

export const STATION_SLUG_TO_ANA_CODE: Record<string, number> = {
  'carangola-mg': 58930000,
  'porciuncula-rj': 58934000,
  'natividade-rj': 58934500,
  'itaperuna-rj': 58940000,
  'patrocinio-do-muriae-mg': 58920000,
  'cardoso-moreira-rj': 58960000,
};

export function getAnaStationCode(slug: string): number | null {
  return STATION_SLUG_TO_ANA_CODE[slug] ?? null;
}

export function getValidStationSlugs(): string[] {
  return Object.keys(STATION_SLUG_TO_ANA_CODE);
}

export async function validateStationCodes(): Promise<Record<string, boolean>> {
  const results: Record<string, boolean> = {};
  for (const [slug, code] of Object.entries(STATION_SLUG_TO_ANA_CODE)) {
    try {
      const token = await getAnaToken();
      const url = `${ANA_INVENTARIO_URL}?Código da Estação=${code}`;
      const resp = await fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' } });
      const data = await resp.json() as AnaTelemetricSeriesResponse;
      results[slug] = data.code === 200 && data.items && data.items.length > 0;
    } catch {
      results[slug] = false;
    }
  }
  return results;
}