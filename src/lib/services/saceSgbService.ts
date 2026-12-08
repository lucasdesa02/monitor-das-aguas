/**
 * Serviço para consumir dados públicos do SACE/SGB (Sistema de Alerta de Cheias)
 * Endpoints: https://sace.sgb.gov.br/niveis/api/dados/muriae_{pm}_{tipo}.csv
 * Dados a cada 15 min, últimos ~8 dias, sem autenticação.
 */

export interface SaceSgbReading {
  /** Timestamp em ms (UTC) */
  time: number;
  /** Valor em centímetros */
  valueCm: number;
}

export interface SaceSgbStation {
  slug: string;
  pm: number;
  name: string;
  /** Cotas de alerta em centímetros */
  thresholds: { attention: number; alert: number; flood: number };
}

export interface SaceSgbData {
  station: SaceSgbStation;
  currentLevelCm: number | null;
  lastUpdated: string | null;
  alertStatus: 'normal' | 'attention' | 'alert' | 'flood' | 'no_data';
  levelHistory: SaceSgbReading[];
  /** Chuva acumulada nas últimas 24h em mm */
  rainfall24hMm: number;
  /** Histórico de chuva (mm por intervalo de 15min) */
  rainfallHistory: SaceSgbReading[];
}

// Mapeamento slug → parâmetros SACE
export const SACE_STATIONS: SaceSgbStation[] = [
  { slug: 'patrocinio-do-muriae-mg', pm: 1, name: 'Patrocínio do Muriaé', thresholds: { attention: 400, alert: 450, flood: 500 } },
  { slug: 'carangola-mg',            pm: 2, name: 'Carangola',            thresholds: { attention: 200, alert: 300, flood: 390 } },
  { slug: 'itaperuna-rj',            pm: 3, name: 'Itaperuna',            thresholds: { attention: 290, alert: 340, flood: 400 } },
  { slug: 'cardoso-moreira-rj',      pm: 4, name: 'Cardoso Moreira',      thresholds: { attention: 300, alert: 500, flood: 750 } },
  { slug: 'porciuncula-rj',          pm: 5, name: 'Porciúncula',          thresholds: { attention: 300, alert: 370, flood: 460 } },
];

export function getSaceStation(slug: string): SaceSgbStation | null {
  return SACE_STATIONS.find(s => s.slug === slug) ?? null;
}

function parseCsv(text: string): SaceSgbReading[] {
  const lines = text.trim().split('\n').slice(1); // pula cabeçalho
  const result: SaceSgbReading[] = [];
  for (const line of lines) {
    const [datePart, valuePart] = line.trim().split(';');
    if (!datePart || valuePart === undefined) continue;
    // O SACE usa horário de Brasília (UTC-3); forçamos o parse como BRT
    const isoLocal = datePart.replace(' ', 'T') + '-03:00';
    const time = new Date(isoLocal).getTime();
    const valueCm = parseFloat(valuePart);
    if (!isNaN(time) && !isNaN(valueCm)) {
      result.push({ time, valueCm });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

function computeAlertStatus(
  levelCm: number | null,
  thresholds: SaceSgbStation['thresholds'],
): SaceSgbData['alertStatus'] {
  if (levelCm === null) return 'no_data';
  if (levelCm >= thresholds.flood)   return 'flood';
  if (levelCm >= thresholds.alert)   return 'alert';
  if (levelCm >= thresholds.attention) return 'attention';
  return 'normal';
}

const BASE = 'https://sace.sgb.gov.br/niveis/api/dados';

export async function fetchSaceStation(slug: string): Promise<SaceSgbData | null> {
  const station = getSaceStation(slug);
  if (!station) return null;

  const { pm } = station;

  try {
    const [cotaRes, chuvaRes] = await Promise.all([
      fetch(`${BASE}/muriae_${pm}_cota.csv`,  { next: { revalidate: 900 }, signal: AbortSignal.timeout(10_000) }),
      fetch(`${BASE}/muriae_${pm}_chuva.csv`, { next: { revalidate: 900 }, signal: AbortSignal.timeout(10_000) }),
    ]);

    const [cotaText, chuvaText] = await Promise.all([
      cotaRes.ok  ? cotaRes.text()  : Promise.resolve(''),
      chuvaRes.ok ? chuvaRes.text() : Promise.resolve(''),
    ]);

    const levelHistory   = cotaText  ? parseCsv(cotaText)  : [];
    const rainfallHistory = chuvaText ? parseCsv(chuvaText) : [];

    const latest = levelHistory.at(-1) ?? null;
    const currentLevelCm = latest?.valueCm ?? null;
    const lastUpdated = latest
      ? new Date(latest.time).toISOString()
      : null;

    // Chuva acumulada 24h
    const cutoff24h = (latest?.time ?? Date.now()) - 86_400_000;
    const rainfall24hMm = rainfallHistory
      .filter(r => r.time >= cutoff24h)
      .reduce((sum, r) => sum + r.valueCm, 0);

    return {
      station,
      currentLevelCm,
      lastUpdated,
      alertStatus: computeAlertStatus(currentLevelCm, station.thresholds),
      levelHistory,
      rainfall24hMm: Math.round(rainfall24hMm * 10) / 10,
      rainfallHistory,
    };
  } catch {
    return null;
  }
}
