import { NextResponse } from 'next/server';
import {
  fetchAnaFullSeries,
  NormalizedWaterLevelPoint,
} from '@/lib/services/anaHidroWeb';
import { fetchINEARealTimeData } from '@/lib/services/hydrologySources';
import { getCurrentThresholdLevel } from '@/lib/hydrology/riverThresholds';
import { fetchSnirhStation } from '@/lib/services/snirh';
import { pushHistory, getHistory, HistoricalPoint } from '@/lib/services/serverReadingHistory';

export const maxDuration = 60;

const VALID_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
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
  'carangola-mg': 58930000,
  'patrocinio-do-muriae-mg': 58920000,
  'itaperuna-rj': 58940000,
  'cardoso-moreira-rj': 58960000,
  'tombos-mg-jusante': 58933000,
};

// Estações com cobertura INEA (complementa a leitura mais recente)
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
    // 1. Busca série histórica via ANA (Hidrosat → Adotada)
    let series: NormalizedWaterLevelPoint[] = [];
    let seriesSource = 'ANA HidroWebService';
    let seriesEndpoint: 'hidrosat' | 'adotada' | null = null;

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

    // 2. Para estações INEA, tenta complementar com leitura mais recente do scraping
    let ineaLatest: { waterLevel: number; timestamp: string; status: string } | null = null;
    if (INEA_STATIONS.has(stationSlug)) {
      try {
        const ineaData = await fetchINEARealTimeData();
        const inea = ineaData.find(d => d.stationCode === String(stationCode));
        if (inea?.waterLevel !== undefined) {
          ineaLatest = {
            waterLevel: inea.waterLevel,
            timestamp: inea.timestamp,
            status: inea.status,
          };
          // Se INEA tem leitura mais recente que a última da ANA, adiciona
          if (series.length > 0) {
            const lastAnaTime = new Date(series[series.length - 1].observedAt).getTime();
            const ineaTime = new Date(inea.timestamp).getTime();
            if (ineaTime > lastAnaTime + 5 * 60 * 1000) {
              series.push({
                stationCode: String(stationCode),
                observedAt: inea.timestamp,
                updatedAt: new Date().toISOString(),
                valueCm: Math.round(inea.waterLevel * 100),
                quality: 'good',
                provenance: 'official',
              });
            }
          } else if (series.length === 0) {
            // ANA não retornou nada, usa INEA como único ponto
            series = [{
              stationCode: String(stationCode),
              observedAt: inea.timestamp,
              updatedAt: new Date().toISOString(),
              valueCm: Math.round(inea.waterLevel * 100),
              quality: 'good',
              provenance: 'official',
            }];
            seriesSource = 'INEA Alerta de Cheias';
          }
        }
      } catch {
        // INEA scraping opcional, não bloqueia
      }
    }

    // 3. Para TODAS as estações: se ANA e INEA falharam, tenta SNIRH OWS como fallback
    if (series.length === 0) {
      try {
        const snirh = await fetchSnirhStation(stationCode);
        if (snirh?.waterLevelCm !== null && snirh) {
          const freshPoint: HistoricalPoint = {
            stationCode: String(stationCode),
            observedAt: snirh.observedAt,
            updatedAt: new Date().toISOString(),
            valueCm: snirh.waterLevelCm!,
            quality: 'good',
            provenance: 'official',
          };
          // Acumula no histórico servidor — retorna série completa
          pushHistory(stationSlug, [freshPoint]);
          series = getHistory(stationSlug, days);
          if (series.length === 0) series = [freshPoint]; // segurança
          seriesSource = `SNIRH OWS — ${snirh.stationName}`;
        }
      } catch {
        // SNIRH fallback opcional
      }
    } else {
      // ANA ou INEA retornaram dados — acumula também para enriquecer histórico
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
        source: 'Indisponível',
        period: { start: formatDate(startDate), end: formatDate(endDate) },
        count: 0,
        data: [],
        fetchedAt: new Date().toISOString(),
        note: 'Nenhum dado real disponível para este período. Configure credenciais ANA_HIDROWEB_IDENTIFIER e ANA_HIDROWEB_PASSWORD.',
      }, {
        status: 503,
        headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
      });
    }

    const latest = series[series.length - 1];
    const latestLevelM = latest.valueCm / 100;
    const hydrologicalStatus = getCurrentThresholdLevel(latest.valueCm, stationSlug) ?? 'unknown';

    const sourceLabel = ineaLatest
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
      note: `${series.length} leituras reais de ${formatDate(startDate)} a ${formatDate(endDate)}. Última: ${latestLevelM.toFixed(2)}m (${latest.observedAt}).`,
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
      note: `Erro ao buscar dados reais: ${message}`,
      hint: 'Verifique as credenciais ANA_HIDROWEB_IDENTIFIER e ANA_HIDROWEB_PASSWORD no ambiente.',
    }, {
      status: 500,
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=120' },
    });
  }
}
