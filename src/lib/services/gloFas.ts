/** Conector público para vazão modelada GloFAS (Open-Meteo).
 * Fonte: Global Flood Awareness System - ECMWF.
 * Resolução: ~5 km, temporal: diária.
 * NÃO é medição de régua. NÃO deve ser confundido com nível local.
 */
export interface GloFasPoint {
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone: string;
  daily: {
    time: string[];
    riverDischarge: number[];
  };
  daily_units: { riverDischarge: string };
}

export interface GloFasConfig {
  latitude: number;
  longitude: number;
  days?: number; // forecast_days (0-210), default 92
  pastDays?: number; // past_days (0-90)
  timezone?: string; // default GMT
  cellSelection?: 'land' | 'sea' | 'nearest';
}

const GLOFAS_URL = 'https://flood-api.open-meteo.com/v1/flood';

export async function fetchGloFas(cfg: GloFasConfig): Promise<GloFasPoint | null> {
  const params = new URLSearchParams();
  params.set('latitude', String(cfg.latitude));
  params.set('longitude', String(cfg.longitude));
  params.set('daily', 'river_discharge');
  if (cfg.days !== undefined) params.set('forecast_days', String(cfg.days));
  if (cfg.pastDays !== undefined) params.set('past_days', String(cfg.pastDays));
  if (cfg.timezone) params.set('timezone', cfg.timezone);
  if (cfg.cellSelection) params.set('cell_selection', cfg.cellSelection);
  try {
    const r = await fetch(`${GLOFAS_URL}?${params.toString()}`);
    if (!r.ok) throw new Error(`GloFAS ${r.status}`);
    const json = await r.json() as GloFasPoint;
    return json;
  } catch (e) {
    console.error('GloFAS fetch failed', e);
    return null;
  }
}

export function formatDischarge(m3s: number | null): string {
  if (m3s === null) return '—';
  return `${m3s.toFixed(1)} m³/s`;
}

export const GLOFAS_ATTRIBUTION = 'GloFAS v4 (ECMWF) • Open-Meteo • Resolução ~5 km • NÃO é medição local';