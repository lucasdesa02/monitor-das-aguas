// Open-Meteo Flood API (GloFAS/Copernicus) — previsão de vazão fluvial
// Sem autenticação. Dados baseados em GloFAS v4.0.

export interface FloodForecastDay {
  date: string;
  discharge: number | null;      // vazão central (m³/s)
  dischargeP25: number | null;   // percentil 25
  dischargeP75: number | null;   // percentil 75
  dischargeMax: number | null;   // máximo do ensemble
  isPast: boolean;
}

export interface FloodForecastResult {
  stationSlug: string;
  latitude: number;
  longitude: number;
  days: FloodForecastDay[];
  today: FloodForecastDay | null;
  peak7d: { value: number; date: string } | null;
  trend: 'rising' | 'falling' | 'stable';
  fetchedAt: string;
}

// Coordenadas das estações monitoradas
export const FLOOD_FORECAST_COORDS: Record<string, { lat: number; lon: number }> = {
  'natividade-rj':          { lat: -21.0319, lon: -41.9934 },
  'porciuncula-rj':         { lat: -20.9678, lon: -42.0411 },
  'divino-mg':              { lat: -20.6222, lon: -42.1428 },
  'carangola-mg':           { lat: -20.7328, lon: -42.5186 },
  'tombos-mg-jusante':      { lat: -20.9144, lon: -42.0353 },
  'itaperuna-rj':           { lat: -21.2075, lon: -41.8922 },
  'patrocinio-do-muriae-mg':{ lat: -21.1509, lon: -42.2148 },
  'cardoso-moreira-rj':     { lat: -21.4883, lon: -41.6167 },
  'orizania-mg':            { lat: -20.1486, lon: -41.9739 },
};

export interface FloodRiskAssessment {
  level: 'low' | 'medium' | 'high';
  label: 'Baixa' | 'Média' | 'Alta';
  color: string;
  reason: string;
  score: number;
  dischargePeak5d: number | null;
  dischargeToday: number | null;
  rain5d: number | null;
}

export function computeFloodRisk(
  forecast: FloodForecastResult | null,
  rain5d: number | null,
  currentLevelM: number | null,
  thresholds: { attention: number; alert: number; flood: number } | null
): FloodRiskAssessment {
  let score = 0;
  const reasons: string[] = [];

  const dischargeToday = forecast?.today?.discharge ?? null;
  const future5 = forecast?.days.filter(d => !d.isPast).slice(0, 5) ?? [];
  const dischargePeak5d = future5.reduce<number | null>((best, d) => {
    if (d.discharge == null) return best;
    return best == null || d.discharge > best ? d.discharge : best;
  }, null);

  // 1. Tendência de vazão (GloFAS)
  if (dischargeToday != null && dischargePeak5d != null && dischargeToday > 0) {
    const ratio = dischargePeak5d / dischargeToday;
    if (ratio >= 2.0) { score += 3; reasons.push('rio com forte subida prevista'); }
    else if (ratio >= 1.5) { score += 2; reasons.push('rio em subida moderada'); }
    else if (ratio >= 1.2) { score += 1; reasons.push('rio em subida leve'); }
    else if (ratio <= 0.8) { reasons.push('rio em queda'); }
    else { reasons.push('rio estável'); }
  }

  // 2. Precipitação acumulada 5 dias / 120h (Open-Meteo) — limiares para janela de 5 dias
  if (rain5d != null) {
    if (rain5d >= 100) { score += 3; reasons.push(`chuvas intensas (${rain5d.toFixed(0)}mm/5d)`); }
    else if (rain5d >= 50)  { score += 2; reasons.push(`chuvas moderadas (${rain5d.toFixed(0)}mm/5d)`); }
    else if (rain5d >= 20)  { score += 1; reasons.push(`chuvas leves (${rain5d.toFixed(0)}mm/5d)`); }
    else { reasons.push('tempo seco previsto'); }
  }

  // 3. Nível atual vs cotas (observado)
  if (currentLevelM != null && thresholds != null) {
    if (currentLevelM >= thresholds.flood) { score += 3; reasons.push('acima da cota de inundação'); }
    else if (currentLevelM >= thresholds.alert) { score += 2; reasons.push('acima da cota de alerta'); }
    else if (currentLevelM >= thresholds.attention) { score += 1; reasons.push('acima da cota de atenção'); }
  }

  let level: 'low' | 'medium' | 'high';
  let label: 'Baixa' | 'Média' | 'Alta';
  let color: string;

  if (score >= 5) { level = 'high'; label = 'Alta'; color = 'bg-red-100 text-red-800 border-red-300'; }
  else if (score >= 3) { level = 'medium'; label = 'Média'; color = 'bg-amber-100 text-amber-800 border-amber-300'; }
  else { level = 'low'; label = 'Baixa'; color = 'bg-emerald-100 text-emerald-800 border-emerald-300'; }

  const reason = reasons.length
    ? reasons[0].charAt(0).toUpperCase() + reasons[0].slice(1) +
      (reasons.length > 1 ? ' + ' + reasons.slice(1).join(', ') : '')
    : 'Dados insuficientes para avaliação';

  return { level, label, color, reason, score, dischargePeak5d, dischargeToday, rain5d };
}

export async function fetchFloodForecast(stationSlug: string): Promise<FloodForecastResult | null> {
  const coords = FLOOD_FORECAST_COORDS[stationSlug];
  if (!coords) return null;

  const url = new URL('https://flood-api.open-meteo.com/v1/flood');
  url.searchParams.set('latitude', String(coords.lat));
  url.searchParams.set('longitude', String(coords.lon));
  url.searchParams.set('daily', 'river_discharge,river_discharge_p25,river_discharge_p75,river_discharge_max');
  url.searchParams.set('forecast_days', '16');
  url.searchParams.set('past_days', '3');

  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Open-Meteo Flood API: HTTP ${res.status}`);

  const json = await res.json();
  const daily = json.daily as {
    time: string[];
    river_discharge: (number | null)[];
    river_discharge_p25: (number | null)[];
    river_discharge_p75: (number | null)[];
    river_discharge_max: (number | null)[];
  };

  const todayStr = new Date().toISOString().split('T')[0];

  const days: FloodForecastDay[] = daily.time.map((date, i) => ({
    date,
    discharge: daily.river_discharge[i],
    dischargeP25: daily.river_discharge_p25[i],
    dischargeP75: daily.river_discharge_p75[i],
    dischargeMax: daily.river_discharge_max[i],
    isPast: date < todayStr,
  }));

  const today = days.find(d => d.date === todayStr) ?? days.find(d => !d.isPast) ?? null;

  // Pico nos próximos 7 dias (apenas futuro)
  const future7 = days.filter(d => !d.isPast).slice(0, 7);
  const peak7d = future7.reduce<{ value: number; date: string } | null>((best, d) => {
    if (d.discharge == null) return best;
    if (!best || d.discharge > best.value) return { value: d.discharge, date: d.date };
    return best;
  }, null);

  // Tendência: comparar media dos próximos 3 dias vs hoje
  let trend: 'rising' | 'falling' | 'stable' = 'stable';
  if (today?.discharge != null && future7.length >= 3) {
    const next3avg = future7.slice(1, 4).reduce((s, d) => s + (d.discharge ?? 0), 0) / 3;
    const diff = next3avg - today.discharge;
    if (diff > today.discharge * 0.1) trend = 'rising';
    else if (diff < -today.discharge * 0.1) trend = 'falling';
  }

  return {
    stationSlug,
    latitude: coords.lat,
    longitude: coords.lon,
    days,
    today,
    peak7d,
    trend,
    fetchedAt: new Date().toISOString(),
  };
}
