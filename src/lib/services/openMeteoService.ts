export interface MunicipalityCoordinates {
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  slug: string;
}

export const MUNICIPIOS_METEO: MunicipalityCoordinates[] = [
  { name: 'Natividade',           state: 'RJ', latitude: -21.0422, longitude: -41.9728, slug: 'natividade' },
  { name: 'Porciúncula',          state: 'RJ', latitude: -20.9678, longitude: -42.0411, slug: 'porciuncula' },
  { name: 'Divino',               state: 'MG', latitude: -20.6222, longitude: -42.1428, slug: 'divino' },
  { name: 'Carangola',            state: 'MG', latitude: -20.7328, longitude: -42.5186, slug: 'carangola' },
  { name: 'Tombos',               state: 'MG', latitude: -20.9144, longitude: -42.0353, slug: 'tombos' },
  { name: 'Itaperuna',            state: 'RJ', latitude: -21.2075, longitude: -41.8922, slug: 'itaperuna' },
  { name: 'Patrocínio do Muriaé', state: 'MG', latitude: -21.1509, longitude: -42.2148, slug: 'patrocinio-do-muriae' },
  { name: 'Cardoso Moreira',      state: 'RJ', latitude: -21.4883, longitude: -41.6167, slug: 'cardoso-moreira' },
  { name: 'Orizânia',            state: 'MG', latitude: -20.1486, longitude: -41.9739, slug: 'orizania' },
];

export interface HourlyForecast {
  time: string; // ISO string or formatted time
  timestamp: number;
  precipitation: number; // mm
  precipitationProbability: number; // %
  temperature: number; // °C
}

export interface WeatherForecastResult {
  municipality: string;
  state: string;
  latitude: number;
  longitude: number;
  fetchedAt: string;
  source: string;
  license: string;
  hourly: HourlyForecast[];
  accumulated: {
    next6h: number;
    next12h: number;
    next24h: number;
    next48h: number;
    next120h: number;
  };
  error?: string;
}

// In-memory cache with 30 minutes TTL
interface CacheEntry {
  data: WeatherForecastResult;
  timestamp: number;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const forecastCache = new Map<string, CacheEntry>();

/**
 * Busca dados de previsão meteorológica da API Open-Meteo para um município específico.
 * Inclui timeout, tratamento de erros, nulos e cache em memória (30 min).
 */
export async function getOpenMeteoForecast(municipalitySlug: string = 'natividade'): Promise<WeatherForecastResult> {
  const muni = MUNICIPIOS_METEO.find((m) => m.slug === municipalitySlug) || MUNICIPIOS_METEO[0];
  const cacheKey = muni.slug;
  const now = Date.now();

  // Check cache
  const cached = forecastCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${muni.latitude}&longitude=${muni.longitude}&hourly=precipitation,precipitation_probability,temperature_2m&past_days=7&timezone=America%2FSao_Paulo`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(url, {
      signal: controller.signal,
      next: { revalidate: 1800 }, // Next.js ISR cache hint
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP error: ${response.status}`);
    }

    const json = await response.json();

    if (!json.hourly || !json.hourly.time || !json.hourly.precipitation) {
      throw new Error('Invalid response structure from Open-Meteo');
    }

    const times: string[] = json.hourly.time;
    const precipitations: number[] = json.hourly.precipitation;
    const probabilities: number[] = json.hourly.precipitation_probability || [];
    const temperatures: number[] = json.hourly.temperature_2m || [];

    const currentTimeMs = Date.now();
    const hourly: HourlyForecast[] = [];

    for (let i = 0; i < times.length; i++) {
      const timeStr = times[i];
      const timeMs = new Date(timeStr.includes('T') ? timeStr : timeStr.replace(' ', 'T')).getTime();
      
      // Keep from current hour onwards or all available forecast hours
      const precip = typeof precipitations[i] === 'number' ? precipitations[i] : 0;
      const prob = typeof probabilities[i] === 'number' ? probabilities[i] : 0;
      const temp = typeof temperatures[i] === 'number' ? temperatures[i] : 0;

      hourly.push({
        time: timeStr,
        timestamp: timeMs,
        precipitation: Math.max(0, precip),
        precipitationProbability: Math.max(0, Math.min(100, prob)),
        temperature: temp,
      });
    }

    // Find index corresponding to current or next upcoming hour
    let startIndex = hourly.findIndex((h) => h.timestamp >= currentTimeMs);
    if (startIndex === -1 || startIndex >= hourly.length) {
      startIndex = 0;
    }

    // Calculate precise hourly accumulations without duplication
    const getSum = (hoursCount: number) => {
      let sum = 0;
      const end = Math.min(startIndex + hoursCount, hourly.length);
      for (let i = startIndex; i < end; i++) {
        sum += hourly[i].precipitation;
      }
      return Math.round(sum * 100) / 100;
    };

    const accumulated = {
      next6h: getSum(6),
      next12h: getSum(12),
      next24h: getSum(24),
      next48h: getSum(48),
      next120h: getSum(120),
    };

    const result: WeatherForecastResult = {
      municipality: muni.name,
      state: muni.state,
      latitude: muni.latitude,
      longitude: muni.longitude,
      fetchedAt: new Date().toISOString(),
      source: 'Open-Meteo Forecast API',
      license: 'Creative Commons Attribution 4.0 (CC BY 4.0)',
      hourly,
      accumulated,
    };

    // Store in cache
    forecastCache.set(cacheKey, { data: result, timestamp: now });
    return result;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown error connecting to Open-Meteo';
    
    // Fallback data structure in case of offline/timeout/error
    const fallbackResult: WeatherForecastResult = {
      municipality: muni.name,
      state: muni.state,
      latitude: muni.latitude,
      longitude: muni.longitude,
      fetchedAt: new Date().toISOString(),
      source: 'Open-Meteo Forecast API (Fallback/Offline)',
      license: 'Creative Commons Attribution 4.0 (CC BY 4.0)',
      hourly: [],
      accumulated: { next6h: 0, next12h: 0, next24h: 0, next48h: 0, next120h: 0 },
      error: errorMsg,
    };

    return fallbackResult;
  }
}
