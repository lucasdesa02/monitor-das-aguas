// src/lib/services/hydrologySources.ts
// Serviços para buscar dados hidrológicos de fontes públicas (SGB, INEA, etc.)

import { Agent as UndiciAgent, fetch as undiciFetch } from 'undici';
import { Station } from '@/types/hydrology';
import { FloodEventProperties, FloodEventFeature } from '@/lib/services/floodEvents';
import { NatividadeFloodProperties } from '@/lib/services/natividadeFlood';
import {
  fetchAnaTelemetricSeries,
  normalizeWaterLevelData,
  getAnaStationCode,
  getValidStationSlugs
} from '@/lib/services/anaHidroWeb';

export interface RealTimeStationData {
  stationCode: string;
  stationName: string;
  riverName: string;
  municipality: string;
  state: string;
  latitude: number;
  longitude: number;
  waterLevel?: number;
  flowRate?: number;
  timestamp: string;
  unit: 'm' | 'm3s' | 'cm';
  source: 'SGB' | 'INEA' | 'CEMADEN' | 'ANA' | 'SGB-SACE';
  status: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
}

export interface SGBStationFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    CD_ESTACAO: string;
    NM_ESTACAO: string;
    NM_RIO: string;
    NM_BACIA_HIDROGRAFICA: string;
    NM_MUNICIPIO: string;
    NM_ESTADO: string;
    NM_TIPO_ESTACAO: string;
    SI_TIPO_ESTACAO: string;
    NM_OBSERVADOR: string;
    NU_CELULAR: string;
    DS_LOCALIZACAO_ESTACAO: string;
    DS_ACESSIBILIDADE_ESTACAO: string;
  };
}

export interface SGBStationsResponse {
  type: 'FeatureCollection';
  features: SGBStationFeature[];
}

const SGB_GEOPORTAL_BASE = 'https://geoportal.sgb.gov.br/server/rest/services';

const ENDPOINTS = {
  sgbStations: SGB_GEOPORTAL_BASE + '/Estacoes_SGIH/MapServer/0/query',
  sgbFloodExtent: SGB_GEOPORTAL_BASE + '/gestaoterritorial/inundacao/FeatureServer/0/query',
  baciaMuriaeBase: SGB_GEOPORTAL_BASE + '/hidrologia/BACIA_DO_RIO_MURIA%C3%89/MapServer',
  ineaMapa: 'https://alertadecheias.inea.rj.gov.br/mapa.php',
  ineaDados: 'https://alertadecheias.inea.rj.gov.br/dados.php',
};

// Tipos para cenários de inundaçào SGB
export type CotaLayer = 400 | 425 | 450 | 475 | 500 | 525 | 550 | 575 | 600 | 625 | 650 | 675 | 700 | 725 | 750;
export type PeriodoRetornoLayer = 2 | 5 | 10 | 15 | 20 | 50 | 100;

export const TARGET_STATIONS = [
  { code: '58930000', name: 'Carangola', river: 'RIO CARANGOLA', municipality: 'Carangola', state: 'MG', type: 'FDT', latitude: -20.7388, longitude: -42.0243 },
  { code: '58934000', name: 'Porciúncula', river: 'RIO CARANGOLA', municipality: 'Porciúncula', state: 'RJ', type: 'FDT', latitude: -20.9616, longitude: -42.0378 },
  { code: '58920000', name: 'Patrocínio do Muriaé', river: 'RIO MURIAÉ', municipality: 'Patrocínio do Muriaé', state: 'MG', type: 'FDT', latitude: -21.1509, longitude: -42.2148 },
  { code: '58940000', name: 'Itaperuna', river: 'RIO MURIAÉ', municipality: 'Itaperuna', state: 'RJ', type: 'FDT', latitude: -21.2075, longitude: -41.8922 },
  { code: '58960000', name: 'Cardoso Moreira', river: 'RIO MURIAÉ', municipality: 'Cardoso Moreira', state: 'RJ', type: 'FDST', latitude: -21.5005, longitude: -41.6106 },
  { code: '58934500', name: 'Natividade', river: 'RIO CARANGOLA', municipality: 'Natividade', state: 'RJ', type: 'FDT', latitude: -21.03186, longitude: -41.99336 }, // Bairro Balneário, Natividade-RJ, operadora Água & Solo Estudos e Projetos LTDA, código PLU 2141093
] as const;

export type TargetStationCode = typeof TARGET_STATIONS[number]['code'];

// Mapeamento de códigos de estaçào para URLs das páginas regionais do INEA
// Note: INEA only covers Rio de Janeiro state. MG stations must come from ANA/SGB
// ANA: não verificado se há telemetria para esta estação
// Only Natividade and Itaperuna are currently available on INEA pages.
const INEA_REGIONAL_PAGES: Record<string, string> = {
  '58934500': 'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php', // Natividade - CONFIRMED
  '58940000': 'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php', // Itaperuna - CONFIRMED
  // The following stations are NOT on INEA pages:
  // '58934000': Porciúncula (RJ) - not listed on any INEA regional page
  // '58930000': Carangola (MG) - MG state, not covered by INEA RJ
  // '58920000': Patrocínio do Muriaé (MG) - MG state, not covered by INEA RJ
  // '58960000': Cardoso Moreira (RJ) - not listed on any INEA regional page
};

function buildQueryParams(params: Record<string, string>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => searchParams.append(key, value));
  return searchParams.toString();
}

async function fetchGeoJSON<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Accept': 'application/geo+json, application/json' },
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error('Erro ao buscar ' + url + ': ' + response.status + ' ' + response.statusText);
  return response.json();
}

export async function fetchSGBStations(): Promise<Station[]> {
  const whereClause = TARGET_STATIONS.map(s => 'CD_ESTACAO = ' + s.code).join(' OR ');
  const params = buildQueryParams({
    where: whereClause, outFields: '*', returnGeometry: 'true', f: 'geojson', outSR: '4326',
  });
  const url = ENDPOINTS.sgbStations + '?' + params;
  const data = await fetchGeoJSON<SGBStationsResponse>(url);
  return data.features.map((feature) => ({
    id: 'sgb-' + feature.properties.CD_ESTACAO,
    slug: feature.properties.CD_ESTACAO.toLowerCase(),
    code: feature.properties.CD_ESTACAO,
    name: feature.properties.NM_ESTACAO,
    river: feature.properties.NM_RIO,
    municipality: feature.properties.NM_MUNICIPIO,
    state: feature.properties.NM_ESTADO,
    latitude: feature.geometry.coordinates[1],
    longitude: feature.geometry.coordinates[0],
    institution: 'SGB',
    status: 'available' as const,
    lastObservationTime: undefined,
    currentLevel: undefined,
    currentFlow: undefined,
    unit: 'cm',
    provenance: 'official' as const,
    officialReference: undefined,
  }));
}

// ============================================================
// SERVIÇO SGB - DADOS TELEMÉTRICOS EM TEMPO REAL
// ============================================================

export interface SGBTelemetryReading {
  stationCode: string;
  timestamp: string;
  waterLevel?: number; // em cm
  flowRate?: number; // em m3/s
  rainfall?: number; // em mm
  raw: Record<string, unknown>;
}

// SGB Telemetry: The Estacoes_SGIH layer only provides metadata, not real-time telemetry.
// Real-time telemetry for SGB surface water stations is not publicly available via REST API.
// The RIMAS service (hidrologia/rimas) provides groundwater level data, not surface water.
// For surface water real-time data, we rely on INEA's web interface.
// This function is kept for future use if SGB exposes a telemetry endpoint.

async function fetchSGBTelemetry(stationCode: string, hours: number = 24): Promise<SGBTelemetryReading[]> {
  // SGB doesn't currently expose a public telemetry endpoint for surface water stations
  // The Estacoes_SGIH layer only has metadata (station location, type, etc.)
  // Return empty array - we'll use INEA for real-time data
  console.warn('[SGB] Telemetry endpoint not available for surface water stations. Using INEA instead.');
  return [];
}

// Since SGB doesn't expose a public telemetry endpoint for surface water stations,
// this function returns empty array. Real-time data comes from INEA.
// Station coordinates are available from SGB metadata (Estacoes_SGIH layer).
// If SGB telemetry becomes available in the future, this function can be updated.

export async function fetchSGBRealTimeData(): Promise<RealTimeStationData[]> {
  // SGB surface water telemetry not publicly available via REST API
  // Coordinates for target stations are available from SGB metadata (see TARGET_STATIONS)
  // Real-time data is sourced from INEA
  return [];
}

// ============================================================
// SERVIÇO SGB-SACE - DADOS DE ALERTA DE CHEIAS EM TEMPO REAL
// ============================================================
// NOTA: O SGB-SACE não expõe API JSON pública para dados em tempo real.
// Os dados estão disponíveis apenas via páginas HTML (ex: /niveis/estacoes_mapa.php)
// que requerem scraping. A fonte oficial para dados telemétricos destas estações
// é a ANA HidroWeb (fetchANARealTimeData).
// Esta função retorna array vazio para manter compatibilidade de interface.

export async function fetchSGBSCERealTimeData(): Promise<RealTimeStationData[]> {
  // SGB-SACE não tem endpoint JSON público.
  // Dados reais devem vir da ANA HidroWeb (requer credenciais).
  console.warn('[SGB-SACE] Nenhum endpoint JSON público disponível. Use ANA HidroWeb para dados telemétricos.');
  return [];
}

// ============================================================
// SERVIÇO INEA - HTML PARSING PARA DADOS EM TEMPO REAL
// ============================================================

export interface INEADataPoint {
  stationCode: string;
  stationName: string;
  riverName: string;
  municipality: string;
  state: string;
  latitude: number;
  longitude: number;
  waterLevel?: number;
  rainfall1h?: number;
  rainfall3h?: number;
  rainfall6h?: number;
  rainfall12h?: number;
  rainfall24h?: number;
  rainfall96h?: number;
  timestamp: string;
  unit: 'm' | 'mm';
  status: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
  source: 'INEA';
}

export async function fetchINEARealTimeData(): Promise<RealTimeStationData[]> {
  const results: RealTimeStationData[] = [];

  // Agrupar estações por página regional para minimizar requests
  const stationsByPage: Record<string, Array<typeof TARGET_STATIONS[number]>> = {};
  for (const station of TARGET_STATIONS) {
    const pageUrl = INEA_REGIONAL_PAGES[station.code];
    if (pageUrl) {
      if (!stationsByPage[pageUrl]) stationsByPage[pageUrl] = [];
      stationsByPage[pageUrl].push(station);
    }
  }

  // Fetch cada página regional uma vez
  for (const [pageUrl, stations] of Object.entries(stationsByPage)) {
    try {
      const pageData = await fetchINEAPageData(pageUrl);
      if (pageData) {
        for (const station of stations) {
          const stationData = pageData.find(d => d.stationName === station.name);
          if (stationData) {
            results.push({
              ...stationData,
              source: 'INEA',
            });
          }
        }
      }
    } catch (error) {
      console.warn('[INEA] Failed to fetch page ' + pageUrl + ':', error);
    }
  }

  return results;
}

// Nova função para buscar dados de pluviometria INEA (chuva acumulada)
export async function fetchINEARainfallData(): Promise<INEADataPoint[]> {
  const results: INEADataPoint[] = [];

  const stationsByPage: Record<string, Array<typeof TARGET_STATIONS[number]>> = {};
  for (const station of TARGET_STATIONS) {
    const pageUrl = INEA_REGIONAL_PAGES[station.code];
    if (pageUrl) {
      if (!stationsByPage[pageUrl]) stationsByPage[pageUrl] = [];
      stationsByPage[pageUrl].push(station);
    }
  }

  for (const [pageUrl, stations] of Object.entries(stationsByPage)) {
    try {
      const pageData = await fetchINEAPageDataWithRainfall(pageUrl);
      if (pageData) {
        for (const station of stations) {
          const stationData = pageData.find(d => d.stationName === station.name);
          if (stationData) {
            results.push(stationData);
          }
        }
      }
    } catch (error) {
      console.warn('[INEA] Failed to fetch rainfall page ' + pageUrl + ':', error);
    }
  }

  return results;
}

// Agente undici com TLS permissivo apenas para o host INEA.
// O servidor alertadecheias.inea.rj.gov.br não envia certificado intermediário
// Sectigo, causando falha de validação em Node.js >=18 com o módulo https legado.
const ineaTlsAgent = new UndiciAgent({ connect: { rejectUnauthorized: false } });

async function fetchINEAHtml(pageUrl: string): Promise<string> {
  const browserHeaders = {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Referer': 'https://alertadecheias.inea.rj.gov.br/',
    'Accept-Language': 'pt-BR,pt;q=0.9',
  };

  const isVercel = !!process.env.VERCEL_URL;

  if (isVercel) {
    const errors: string[] = [];

    // Estrategia 1: api.allorigins.win — proxy externo com IP proprio (nao AWS/Cloudflare)
    try {
      const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(pageUrl)}`;
      const r = await fetch(proxyUrl, { signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        const html = await r.text();
        if (html.includes('<tr') && html.length > 1000) return html;
        errors.push(`allorigins: html vazio ou invalido (${html.length} chars)`);
      } else {
        errors.push(`allorigins: HTTP ${r.status}`);
      }
    } catch (e) {
      errors.push(`allorigins: ${(e as Error).message}`);
    }

    // Estrategia 2: middleware.ts rodando na edge Cloudflare (/inea-data)
    try {
      const vercelUrl = process.env.VERCEL_URL!;
      const r = await fetch(`https://${vercelUrl}/inea-data`, {
        signal: AbortSignal.timeout(20000),
        headers: { 'Accept': 'text/html' },
      });
      if (r.ok) {
        const html = await r.text();
        if (html.includes('<tr') && html.length > 1000) return html;
        errors.push(`middleware: html vazio ou invalido (${html.length} chars, preview: ${html.slice(0,100)})`);
      } else {
        errors.push(`middleware: HTTP ${r.status}`);
      }
    } catch (e) {
      errors.push(`middleware: ${(e as Error).message}`);
    }

    // Estrategia 3: fetch nativo direto ao INEA (ultima tentativa)
    try {
      const r = await fetch(pageUrl, { signal: AbortSignal.timeout(10000), headers: browserHeaders });
      if (r.ok) return r.text();
      errors.push(`direto: HTTP ${r.status}`);
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      errors.push(`direto: ${err.message} (cause: ${err.cause?.code ?? '?'})`);
    }

    throw new Error(`INEA inacessivel do Vercel. Tentativas: ${errors.join(' | ')}`);
  }

  // Desenvolvimento local: undici com TLS permissivo (INEA nao envia cert intermediario Sectigo)
  const res = await undiciFetch(pageUrl, {
    dispatcher: ineaTlsAgent,
    signal: AbortSignal.timeout(20000),
    headers: browserHeaders,
  });
  if (!res.ok) throw new Error(`INEA HTTP ${res.status}`);
  return res.text();
}

async function fetchINEAPageData(pageUrl: string): Promise<Omit<RealTimeStationData, 'source'>[] | null> {
  const html = await fetchINEAHtml(pageUrl);
  return parseINEARegionalHTML(html);
}

async function fetchINEAPageDataWithRainfall(pageUrl: string): Promise<INEADataPoint[] | null> {
  const html = await fetchINEAHtml(pageUrl);
  return parseINEARegionalHTMLWithRainfall(html);
}

// Funcao exportada que propaga o erro de fetchINEAHtml para o caller.
// Usar esta funcao no route para capturar e expor erros de INEA no JSON de resposta.
export async function fetchINEAStationData(stationCode: string): Promise<RealTimeStationData | null> {
  const pageUrl = INEA_REGIONAL_PAGES[stationCode];
  if (!pageUrl) return null;

  const html = await fetchINEAHtml(pageUrl); // lanca se todas as estrategias falharem
  const pageData = parseINEARegionalHTML(html);

  const station = TARGET_STATIONS.find(s => s.code === stationCode);
  if (!station) return null;

  const stationData = pageData.find(d => d.stationName === station.name);
  if (!stationData) return null;

  return { ...stationData, source: 'INEA' };
}

function parseINEARegionalHTML(html: string): Omit<RealTimeStationData, 'source'>[] {
  const results: Omit<RealTimeStationData, 'source'>[] = [];

  // Extrair todas as linhas da tabela
  const tableRowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const rows = html.match(tableRowRegex) || [];

  for (const row of rows) {
    const cellRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const cells: string[] = [];
    let match;
    while ((match = cellRegex.exec(row)) !== null) {
      cells.push(cleanHtml(match[1]));
    }

    // Esperamos 16 colunas (baseado na estrutura observada)
    if (cells.length >= 16) {
      const municipality = cells[0];
      const river = cells[1];
      const stationName = cells[2];
      // cells[3] = status do rio (imagem)
      const lastReadingStr = cells[4]; // '31/10/2026 21:45'
      const monitorStatus = cells[5]; // 'VIGILÂNCIA'
      // cells[6] a cells[11] = chuvas acumuladas
      const levelStr = cells[12]; // Nível Último em metros

      const level = parseFloat(levelStr.replace(',', '.'));

      if (!isNaN(level)) {
        const stationInfo = TARGET_STATIONS.find(s => s.name === stationName);
        const timestamp = parseBrazilianDateTime(lastReadingStr);

        results.push({
          stationCode: stationInfo?.code || 'unknown',
          stationName,
          riverName: river,
          municipality,
          state: stationInfo?.state || 'RJ',
          latitude: stationInfo?.latitude || 0,
          longitude: stationInfo?.longitude || 0,
          waterLevel: level,
          flowRate: undefined,
          timestamp,
          unit: 'm',
          status: mapMonitorStatus(monitorStatus),
        });
      }
    }
  }

  return results;
}

// Novo parser que extrai também os dados de chuva acumulada (colunas 6-11)
function parseINEARegionalHTMLWithRainfall(html: string): INEADataPoint[] {
  const results: INEADataPoint[] = [];

  const tableRowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const rows = html.match(tableRowRegex) || [];

  for (const row of rows) {
    const cellRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const cells: string[] = [];
    let match;
    while ((match = cellRegex.exec(row)) !== null) {
      cells.push(cleanHtml(match[1]));
    }

    // Estrutura esperada (16+ colunas):
    // 0: Município, 1: Rio, 2: Estação, 3: Status imagem, 4: Última leitura, 5: Status monitoramento
    // 6: Chuva 1h, 7: Chuva 3h, 8: Chuva 6h, 9: Chuva 12h, 10: Chuva 24h, 11: Chuva 96h
    // 12: Nível último (m), 13: Nível máximo, 14: Cota alerta, 15: Cota transbordamento
    if (cells.length >= 16) {
      const municipality = cells[0];
      const river = cells[1];
      const stationName = cells[2];
      const lastReadingStr = cells[4];
      const monitorStatus = cells[5];

      // Chuva acumulada (mm) - colunas 6 a 11
      const parseRain = (val: string) => {
        const n = parseFloat(val.replace(',', '.'));
        return isNaN(n) ? undefined : n;
      };

      const rainfall1h = parseRain(cells[6]);
      const rainfall3h = parseRain(cells[7]);
      const rainfall6h = parseRain(cells[8]);
      const rainfall12h = parseRain(cells[9]);
      const rainfall24h = parseRain(cells[10]);
      const rainfall96h = parseRain(cells[11]);

      const levelStr = cells[12];
      const level = parseFloat(levelStr.replace(',', '.'));

      if (!isNaN(level) || rainfall1h !== undefined || rainfall3h !== undefined || rainfall6h !== undefined || rainfall12h !== undefined || rainfall24h !== undefined || rainfall96h !== undefined) {
        const stationInfo = TARGET_STATIONS.find(s => s.name === stationName);
        const timestamp = parseBrazilianDateTime(lastReadingStr);

        results.push({
          stationCode: stationInfo?.code || 'unknown',
          stationName,
          riverName: river,
          municipality,
          state: stationInfo?.state || 'RJ',
          latitude: stationInfo?.latitude || 0,
          longitude: stationInfo?.longitude || 0,
          waterLevel: isNaN(level) ? undefined : level,
          rainfall1h,
          rainfall3h,
          rainfall6h,
          rainfall12h,
          rainfall24h,
          rainfall96h,
          timestamp,
          unit: 'm',
          status: mapMonitorStatus(monitorStatus),
          source: 'INEA',
        });
      }
    }
  }

  return results;
}

function parseBrazilianDateTime(dateStr: string): string {
  // Formato: '31/10/2026 21:45'
  const match = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  
  if (!match) {
    throw new Error(`Formato de data inválido do INEA: ${dateStr}`);
  }
  
  const [, day, month, year, hour, minute] = match;
  // Converter para ISO com offset fixo -03:00 (horário de Brasília, sem horário de verão)
  const isoDate = `${year}-${month}-${day}T${hour}:${minute}:00-03:00`;
  
  // Validar se a data é válida
  const parsed = new Date(isoDate);
  if (isNaN(parsed.getTime())) {
    throw new Error(`Data inválida após parse: ${isoDate}`);
  }
  
  return parsed.toISOString();
}

/**
 * Normaliza o status hidrológico reportado pelo INEA ou outras fontes.
 * Usa Unicode NFD (Normalization Form Decomposed) para remover diacríticos.
 * 
 * Mapeamentos oficiais do INEA:
 * - NORMAL → normal
 * - ATENÇÃO → attention
 * - ALERTA → alert
 * - CRÍTICO → critical
 * - Outros → unknown
 * 
 * @param status Status textual da estação (ex: "ATENÇÃO", "NORMAL", etc)
 * @returns Status normalizado
 */
export function mapMonitorStatus(status: string): 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' {
  // Normalização Unicode NFD + remoção de diacríticos (acentos)
  const normalized = status
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // Remove diacríticos (combining characters)
  
  // Ordem de prioridade: crítico > alerta > atenção > normal
  if (normalized.includes('CRITICO')) return 'critical';
  if (normalized.includes('ALERTA')) return 'alert';
  if (normalized.includes('ATENCAO')) return 'attention';
  if (normalized.includes('NORMAL')) return 'normal';
  
  return 'unknown';
}

function cleanHtml(text: string): string {
  return text
    .replace(/<[^>]*>/g, '') // Remove tags HTML
    .replace(/&nbsp;/g, ' ')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/á/g, 'á')
    .replace(/ç/g, 'ç')
    .replace(/à/g, 'à')
    .replace(/õ/g, 'õ')
    .replace(/ê/g, 'ê')
    .replace(/í/g, 'í')
    .replace(/ó/g, 'ó')
    .replace(/àº/g, 'ú')
    .replace(/â/g, 'â')
    .replace(/à/g, 'à')
    .replace(/àI/g, 'É')
    .replace(/àM/g, 'Í')
    .replace(/àS/g, 'Ó')
    .replace(/àZ/g, 'Ú')
    .replace(/àB/g, 'Â')
    .replace(/àC/g, 'à')
    .trim();
}

export async function checkINEAAvailability(): Promise<boolean> {
  try {
    await fetchINEAHtml(ENDPOINTS.ineaDados);
    return true;
  } catch {
    return false;
  }
}

export async function fetchAllRealTimeData(): Promise<RealTimeStationData[]> {
  const [sgbSaceData, ineaData, anaData, sgbData] = await Promise.allSettled([
    fetchSGBSCERealTimeData(), // Retorna [] - SGB-SACE não tem API JSON pública
    fetchINEARealTimeData(),
    fetchANARealTimeData(),
    fetchSGBRealTimeData(),
  ]);

  const combined: RealTimeStationData[] = [];

  // Ordem de prioridade (maior prioridade primeiro):
  // 1. INEA (sistema de alerta do estado do RJ) - cobre Natividade, Itaperuna
  // 2. ANA (telemetria nacional via HidroWebService) - cobre Carangola, Porciúncula, Patrocínio do Muriaé, Cardoso Moreira
  // 3. SGB-SACE - sem API JSON pública (retorna vazio)
  // 4. SGB (metadados apenas, sem telemetria em tempo real)
  if (ineaData.status === 'fulfilled') {
    const validIneaData = ineaData.value.filter(d => d.waterLevel !== undefined && d.waterLevel !== null);
    combined.push(...validIneaData);
  }
  if (anaData.status === 'fulfilled') {
    const validAnaData = anaData.value.filter(d => d.waterLevel !== undefined && d.waterLevel !== null);
    combined.push(...validAnaData);
  }
  if (sgbSaceData.status === 'fulfilled') {
    const validSgbSaceData = sgbSaceData.value.filter(d => d.waterLevel !== undefined && d.waterLevel !== null);
    combined.push(...validSgbSaceData);
  }
  if (sgbData.status === 'fulfilled') combined.push(...sgbData.value);

  // Deduplicar por código da estaçào, mantendo a primeira ocorrência (maior prioridade)
  const seen = new Set<string>();
  return combined.filter((d) => {
    if (seen.has(d.stationCode)) return false;
    seen.add(d.stationCode);
    return true;
  });
}

async function fetchANARealTimeData(): Promise<RealTimeStationData[]> {
  const results: RealTimeStationData[] = [];

  // Verificar credenciais ANA antes de tentar
  const identifier = process.env.ANA_HIDROWEB_IDENTIFIER;
  const password = process.env.ANA_HIDROWEB_PASSWORD;

  if (!identifier || !password || identifier === 'your_identifier_here' || password === 'your_password_here') {
    console.error('[ANA] CRÍTICO: Credenciais ANA HidroWeb não configuradas! Configure ANA_HIDROWEB_IDENTIFIER e ANA_HIDROWEB_PASSWORD no ambiente do servidor (.env.local ou variáveis de ambiente). Sem credenciais, estações MG e fronteira RJ não terão dados de nível.');
    return results;
  }

  // Mapeamento dos 4 códigos de estaçào que precisam da ANA (MG + fronteira RJ)
  const anaStations = [
    { slug: 'carangola-mg', name: 'Carangola', river: 'Rio Carangola', municipality: 'Carangola', state: 'MG', latitude: -20.8833, longitude: -42.0333 },
    { slug: 'patrocinio-do-muriae-mg', name: 'Patrocínio do Muriaé', river: 'Rio Muriaé', municipality: 'Patrocínio do Muriaé', state: 'MG', latitude: -21.1333, longitude: -42.1500 },
    { slug: 'porciuncula-rj', name: 'Porciúncula', river: 'Rio Muriaé', municipality: 'Porciúncula', state: 'RJ', latitude: -20.9833, longitude: -41.9500 },
    { slug: 'cardoso-moreira-rj', name: 'Cardoso Moreira', river: 'Rio Muriaé', municipality: 'Cardoso Moreira', state: 'RJ', latitude: -21.2667, longitude: -41.6667 },
  ];

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000); // 7 dias
  const formatDate = (d: Date) => d.toISOString().split('T')[0];

  for (const station of anaStations) {
    const stationCode = getAnaStationCode(station.slug);
    if (!stationCode) continue;

    try {
      const rawData = await fetchAnaTelemetricSeries({
        stationCode,
        startDate: formatDate(startDate),
        endDate: formatDate(endDate),
        filterType: 'DATA_LEITURA',
      });

      const normalizedData = normalizeWaterLevelData(rawData);

      if (normalizedData.length > 0) {
        // Pegar o último valor para determinar nível atual e status
        const latest = normalizedData[normalizedData.length - 1];
        const waterLevelM = latest.valueCm / 100; // cm para metros

        // Determinar status baseado no nível (simplificado)
        let status: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' = 'unknown';
        if (waterLevelM > 5) status = 'critical';
        else if (waterLevelM > 4) status = 'alert';
        else if (waterLevelM > 3) status = 'attention';
        else status = 'normal';

        results.push({
          stationCode: String(stationCode),
          stationName: station.name,
          riverName: station.river,
          municipality: station.municipality,
          state: station.state,
          latitude: station.latitude,
          longitude: station.longitude,
          waterLevel: waterLevelM,
          flowRate: undefined,
          timestamp: latest.observedAt,
          unit: 'm',
          source: 'ANA',
          status,
        });
      }
    } catch (error) {
      console.error(`[ANA] Erro ao buscar dados para ${station.slug} (${stationCode}):`, error);
    }
  }

  return results;
}

// ============================================================
// SERVIÇO SGB - EVENTOS DE INUNDAÇàO (EXTENSàO DE ALAGAMENTO)
// ============================================================

export async function fetchSGBFloodEvents(): Promise<FloodEventFeature[]> {
  const params = buildQueryParams({
    where: '1=1',
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = ENDPOINTS.sgbFloodExtent + '?' + params;

  try {
    const data = await fetchGeoJSON<{ type: 'FeatureCollection'; features: FloodEventFeature[] }>(url);
    return data.features.filter((f) => f.geometry && f.geometry.coordinates.length > 0);
  } catch (error) {
    console.warn('[SGB] Failed to fetch flood events:', error);
    return [];
  }
}

export async function fetchSGBFloodEventsByBacia(bacia: string): Promise<FloodEventFeature[]> {
  const params = buildQueryParams({
    where: 'NM_BACIA_HIDROGRAFICA LIKE ' + bacia.toUpperCase(),
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = ENDPOINTS.sgbFloodExtent + '?' + params;

  try {
    const data = await fetchGeoJSON<{ type: 'FeatureCollection'; features: FloodEventFeature[] }>(url);
    return data.features.filter((f) => f.geometry && f.geometry.coordinates.length > 0);
  } catch (error) {
    console.warn('[SGB] Failed to fetch flood events for bacia ' + bacia + ':', error);
    return [];
  }
}

// ============================================================
// SERVIÇO SGB - CENÁRIOS DE INUNDAÇàO (COTAS E PERÍODOS DE RETORNO)
// ============================================================

const BACIA_MURIAE_BASE = SGB_GEOPORTAL_BASE + '/hidrologia/BACIA_DO_RIO_MURIA%C3%89/MapServer';

export async function fetchSGBFloodCota(cota: CotaLayer): Promise<FloodEventFeature[]> {
  // Camadas 3 a 17 = COTA_0400cm a COTA_0750cm (incremento de 25cm)
  const layerId = 3 + ((cota - 400) / 25);
  const params = buildQueryParams({
    where: '1=1',
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = BACIA_MURIAE_BASE + '/' + layerId + '/query?' + params;

  try {
    const data = await fetchGeoJSON<{ type: 'FeatureCollection'; features: FloodEventFeature[] }>(url);
    return data.features
      .filter((f) => f.geometry && f.geometry.coordinates.length > 0)
      .map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          event_type: 'scenario' as const,
          scenario_type: 'cota' as const,
          scenario_value: cota,
        },
      }));
  } catch (error) {
    console.warn('[SGB] Failed to fetch flood cota ' + cota + ':', error);
    return [];
  }
}

export async function fetchSGBFloodPeriodoRetorno(tr: PeriodoRetornoLayer): Promise<FloodEventFeature[]> {
  // Camadas 18 a 24 = TR_002anos a TR_100anos
  const trValues: PeriodoRetornoLayer[] = [2, 5, 10, 15, 20, 50, 100];
  const layerIndex = trValues.indexOf(tr);
  if (layerIndex === -1) return [];
  const layerId = 18 + layerIndex;
  
  const params = buildQueryParams({
    where: '1=1',
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = BACIA_MURIAE_BASE + '/' + layerId + '/query?' + params;

  try {
    const data = await fetchGeoJSON<{ type: 'FeatureCollection'; features: FloodEventFeature[] }>(url);
    return data.features
      .filter((f) => f.geometry && f.geometry.coordinates.length > 0)
      .map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          event_type: 'scenario' as const,
          scenario_type: 'periodo_retorno' as const,
          scenario_value: tr,
        },
      }));
  } catch (error) {
    console.warn('[SGB] Failed to fetch flood periodo retorno ' + tr + ':', error);
    return [];
  }
}

// ============================================================
// SERVIÇO NATIVIDADE - EVENTOS DE INUNDAÇàO HISTÓRICOS
// ============================================================

export async function fetchNatividadeFloodEvents(): Promise<FloodEventFeature[]> {
  try {
    const response = await fetch('/api/flood-events/natividade', {
      headers: { 'Accept': 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    return data.features || [];
  } catch (error) {
    console.warn('[Natividade] Failed to fetch flood events:', error);
    return [];
  }
}

export async function fetchNatividadeFloodEventsByYear(year: number): Promise<FloodEventFeature[]> {
  try {
    const response = await fetch('/api/flood-events/natividade?year=' + year, {
      headers: { 'Accept': 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    return data.features || [];
  } catch (error) {
    console.warn('[Natividade] Failed to fetch flood events for year ' + year + ':', error);
    return [];
  }
}

// ============================================================
// SERVIÇO SGB - ESTAÇÕES SGIH PARA MAPA
// ============================================================

export async function fetchSGIHStations(): Promise<Station[]> {
  // Buscar todas as estações SGIH da bacia do Rio Muriaé
  const params = buildQueryParams({
    where: 'NM_BACIA_HIDROGRAFICA LIKE ' + '%MURIAÉ%',
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = ENDPOINTS.sgbStations + '?' + params;
  const data = await fetchGeoJSON<SGBStationsResponse>(url);
  return data.features.map((feature) => ({
    id: 'sgih-' + feature.properties.CD_ESTACAO,
    slug: feature.properties.CD_ESTACAO.toLowerCase(),
    code: feature.properties.CD_ESTACAO,
    name: feature.properties.NM_ESTACAO,
    river: feature.properties.NM_RIO,
    municipality: feature.properties.NM_MUNICIPIO,
    state: feature.properties.NM_ESTADO,
    latitude: feature.geometry.coordinates[1],
    longitude: feature.geometry.coordinates[0],
    institution: 'SGB',
    status: 'available' as const,
    lastObservationTime: undefined,
    currentLevel: undefined,
    currentFlow: undefined,
    unit: 'cm',
    provenance: 'official' as const,
    officialReference: undefined,
  }));
}

export async function fetchSGIHStationsByMunicipality(municipality: string): Promise<Station[]> {
  const params = buildQueryParams({
    where: 'NM_MUNICIPIO LIKE ' + '%' + municipality.toUpperCase() + '%',
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = ENDPOINTS.sgbStations + '?' + params;
  const data = await fetchGeoJSON<SGBStationsResponse>(url);
  return data.features.map((feature) => ({
    id: 'sgih-' + feature.properties.CD_ESTACAO,
    slug: feature.properties.CD_ESTACAO.toLowerCase(),
    code: feature.properties.CD_ESTACAO,
    name: feature.properties.NM_ESTACAO,
    river: feature.properties.NM_RIO,
    municipality: feature.properties.NM_MUNICIPIO,
    state: feature.properties.NM_ESTADO,
    latitude: feature.geometry.coordinates[1],
    longitude: feature.geometry.coordinates[0],
    institution: 'SGB',
    status: 'available' as const,
    lastObservationTime: undefined,
    currentLevel: undefined,
    currentFlow: undefined,
    unit: 'cm',
    provenance: 'official' as const,
    officialReference: undefined,
  }));
}

export async function fetchSGIHStationsByRiver(river: string): Promise<Station[]> {
  const params = buildQueryParams({
    where: 'NM_RIO LIKE ' + '%' + river.toUpperCase() + '%',
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: '4326',
  });
  const url = ENDPOINTS.sgbStations + '?' + params;
  const data = await fetchGeoJSON<SGBStationsResponse>(url);
  return data.features.map((feature) => ({
    id: 'sgih-' + feature.properties.CD_ESTACAO,
    slug: feature.properties.CD_ESTACAO.toLowerCase(),
    code: feature.properties.CD_ESTACAO,
    name: feature.properties.NM_ESTACAO,
    river: feature.properties.NM_RIO,
    municipality: feature.properties.NM_MUNICIPIO,
    state: feature.properties.NM_ESTADO,
    latitude: feature.geometry.coordinates[1],
    longitude: feature.geometry.coordinates[0],
    institution: 'SGB',
    status: 'available' as const,
    lastObservationTime: undefined,
    currentLevel: undefined,
    currentFlow: undefined,
    unit: 'cm',
    provenance: 'official' as const,
    officialReference: undefined,
  }));
}

