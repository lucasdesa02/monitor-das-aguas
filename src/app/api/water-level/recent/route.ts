import { NextResponse } from 'next/server';
import {
  fetchAnaFullSeries,
  NormalizedWaterLevelPoint,
} from '@/lib/services/anaHidroWeb';
import { getCurrentThresholdLevel } from '@/lib/hydrology/riverThresholds';
import { fetchSnirhSeries } from '@/lib/services/snirh';
import { pushHistory, getHistory, HistoricalPoint } from '@/lib/services/serverReadingHistory';
import { fetchINEAStationData } from '@/lib/services/hydrologySources';
import { fetchSaceStation, getSaceStation } from '@/lib/services/saceSgbService';

export const maxDuration = 60;

const VALID_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
  'divino-mg',
  'carangola-mg',
  'patrocinio-do-muriae-mg',
  'itaperuna-rj',
  'cardoso-moreira-rj',
  'tombos-mg-jusante',
] as const;

type StationSlug = typeof VALID_STATIONS[number];

const STATION_SLUG_TO_CODE: Record<StationSlug, number> = {
  'natividade-rj': 58934500,
  'porciuncula-rj': 58934000,
  'divino-mg': 58924000,
  'carangola-mg': 58930000,
  'patrocinio-do-muriae-mg': 58920000,
  'itaperuna-rj': 58940000,
  'cardoso-moreira-rj': 58960000,
  'tombos-mg-jusante': 58933000,
};

const INEA_STATIONS = new Set(['natividade-rj', 'itaperuna-rj']);

const MAX_DAYS = 30;
const MIN_DAYS = 1;

function formatDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stationSlug = searchParams.get('station') || 'natividade-rj';
  const days = Math.min(Math.max(parseInt(searchParams.get('days') || '7', 10), MIN_DAYS), MAX_DAYS);

  if (!VALID_STATIONS.includes(stationSlug as StationSlug)) {
    return NextResponse.json({
      error: 'Estação não permitida',
      stationSlug,
      available: VALID_STATIONS,
    }, { status: 400 });
  }

  const stationCode = STATION_SLUG_TO_CODE[stationSlug as StationSlug];
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

  try {
    let series: NormalizedWaterLevelPoint[] = [];
    let seriesSource = 'ANA HidroWebService';
    let seriesEndpoint: 'hidrosat' | 'adotada' | null = null;
    let ineaLatest: { waterLevel: number; timestamp: string; status: string } | null = null;
    let ineaError: string | null = null;

    // 1. Busca série histórica via ANA (Hidrosat → Adotada)
    try {
      const result = await fetchAnaFullSeries({
        stationCode,
        startDate: formatDate(startDate),
        endDate: formatDate(endDate),
        filterType: 'DATA_LEITURA',
      });
      series = result.items.sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());
      seriesEndpoint = result.source;
      seriesSource = result.source === 'hidrosat'
        ? 'ANA HidroSat (Série Histórica)'
        : 'ANA HidroWebService (Série Adotada)';
    } catch (anaErr) {
      console.warn(`[water-level/recent] ANA falhou para ${stationSlug}:`, anaErr);
    }

    // 2. Para estações INEA, busca leitura em tempo real via fetchINEAStationData
    // Erros propagados para captura e exposição no JSON de resposta (campo ineaError).
    if (INEA_STATIONS.has(stationSlug)) {
      try {
        const inea = await fetchINEAStationData(String(stationCode));
        if (inea?.waterLevel != null) {
          ineaLatest = { waterLevel: inea.waterLevel, timestamp: inea.timestamp, status: inea.status };
          const ineaPoint: NormalizedWaterLevelPoint = {
            stationCode: String(stationCode),
            observedAt: inea.timestamp,
            updatedAt: new Date().toISOString(),
            valueCm: Math.round(inea.waterLevel * 100),
            quality: 'good',
            provenance: 'official',
          };
          if (series.length > 0) {
            const lastAnaTime = new Date(series[series.length - 1].observedAt).getTime();
            const ineaTime = new Date(inea.timestamp).getTime();
            if (ineaTime > lastAnaTime + 5 * 60 * 1000) {
              series.push(ineaPoint);
            }
          } else {
            series = [ineaPoint];
            seriesSource = 'INEA Alerta de Cheias';
          }
        }
      } catch (ineaErr) {
        ineaError = ineaErr instanceof Error ? ineaErr.message : String(ineaErr);
        console.error('[water-level/recent] INEA falhou:', ineaError);
      }
    }

    // 3. Para estações SACE-SGB, suplementa com leitura em tempo real (mesmo padrão do INEA)
    if (getSaceStation(stationSlug)) {
      try {
        const sace = await fetchSaceStation(stationSlug);
        if (sace?.currentLevelCm != null && sace.lastUpdated) {
          const sacePoint: NormalizedWaterLevelPoint = {
            stationCode: String(stationCode),
            observedAt: sace.lastUpdated,
            updatedAt: new Date().toISOString(),
            valueCm: Math.round(sace.currentLevelCm),
            quality: 'good',
            provenance: 'official',
          };
          const saceTime = new Date(sace.lastUpdated).getTime();
          if (series.length === 0) {
            series = [sacePoint];
            seriesSource = 'SACE/SGB';
          } else {
            const lastTime = new Date(series[series.length - 1].observedAt).getTime();
            if (saceTime > lastTime + 5 * 60 * 1000) {
              series.push(sacePoint);
            }
          }
        }
      } catch {
        // SACE é suplementar — falha silenciosa
      }
    }

    // 5. Se a série tem poucos pontos (≤ 2), tenta SNIRH série histórica pública para enriquecer
    // Isso cobre: (a) ANA+INEA falharam, (b) INEA retornou só 1 ponto (Itaperuna tem histórico SNIRH)
    if (series.length <= 2) {
      try {
        const snirhSeries = await fetchSnirhSeries(stationCode, days);
        if (snirhSeries.length > series.length) {
          if (series.length === 0) {
            // Nenhuma outra fonte funcionou — usa SNIRH como única
            series = snirhSeries;
            seriesSource = 'SNIRH OWS (Série Histórica)';
          } else {
            // Tem 1-2 pontos INEA — complementa com histórico SNIRH (evita duplicatas)
            const existingTimes = new Set(series.map(p => p.observedAt));
            const latestSeriesTime = Math.max(...series.map(p => new Date(p.observedAt).getTime()));
            const olderSnirh = snirhSeries.filter(p =>
              !existingTimes.has(p.observedAt) &&
              new Date(p.observedAt).getTime() < latestSeriesTime
            );
            series = [...olderSnirh, ...series].sort((a, b) =>
              new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime()
            );
            seriesSource = `${seriesSource} + SNIRH (histórico)`;
          }
        }
      } catch {
        // Fallback SNIRH opcional
      }
    }

    // 6. Se ainda vazio e tem dados anteriores no servidor (SNIRH ponto único acumulado)
    if (series.length === 0) {
      const history = getHistory(stationSlug, days);
      if (history.length > 0) {
        series = history;
        seriesSource = 'SNIRH OWS (Histórico Acumulado)';
      }
    }

    if (series.length > 0) {
      const pts: HistoricalPoint[] = series.map(p => ({
        stationCode: p.stationCode,
        observedAt: p.observedAt,
        updatedAt: p.updatedAt,
        valueCm: p.valueCm,
        quality: p.quality,
        provenance: 'official' as const,
      }));
      pushHistory(stationSlug, pts);
    }

    if (series.length === 0) {
      return NextResponse.json({
        error: 'Sem leituras disponíveis — fonte indisponível',
        stationSlug,
        stationCode,
        anaCode: stationCode,
        source: 'Indisponível',
        period: { start: formatDate(startDate), end: formatDate(endDate) },
        count: 0,
        data: [],
        fetchedAt: new Date().toISOString(),
        note: 'Nenhum dado real disponível para este período.',
        ineaError: ineaError ?? undefined,
      }, {
        status: 503,
        headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
      });
    }

    const latest = series[series.length - 1];
    const latestLevelM = latest.valueCm / 100;
    const hydrologicalStatus = getCurrentThresholdLevel(latest.valueCm, stationSlug) ?? 'unknown';

    const sourceLabel = INEA_STATIONS.has(stationSlug)
      ? 'INEA Alerta de Cheias'
      : ineaLatest
        ? `${seriesSource} + INEA (última leitura)`
        : seriesSource;

    return NextResponse.json({
      stationSlug,
      stationCode,
      anaCode: stationCode,
      source: sourceLabel,
      endpoint: seriesEndpoint,
      hydrologicalStatus,
      currentLevelM: latestLevelM,
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: series.length,
      data: series,
      observedAt: latest.observedAt,
      fetchedAt: new Date().toISOString(),
      note: `${series.length} leituras de ${formatDate(startDate)} a ${formatDate(endDate)}. Última: ${latestLevelM.toFixed(2)}m (${latest.observedAt}).`,
      ineaError: ineaError ?? undefined,
    }, {
      headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=600' },
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    return NextResponse.json({
      error: message,
      stationSlug,
      stationCode,
      anaCode: stationCode,
      source: 'Erro na API',
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: 0,
      data: [],
      fetchedAt: new Date().toISOString(),
      note: `Erro ao buscar dados: ${message}`,
    }, {
      status: 500,
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  }
}
