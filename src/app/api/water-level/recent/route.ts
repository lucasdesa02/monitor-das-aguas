import { NextResponse } from 'next/server';
import { 
  fetchAllRealTimeData,
  RealTimeStationData 
} from '@/lib/services/hydrologySources';

const VALID_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
  'carangola-mg',
  'patrocinio-do-muriae-mg',
  'itaperuna-rj',
  'cardoso-moreira-rj',
] as const;

const MAX_DAYS = 30;
const MIN_DAYS = 1;

// Mapear slug da estação para código da estação
const STATION_SLUG_TO_CODE: Record<string, string> = {
  'natividade-rj': '58934500',
  'porciuncula-rj': '58934000',
  'carangola-mg': '58930000',
  'patrocinio-do-muriae-mg': '58920000',
  'itaperuna-rj': '58940000',
  'cardoso-moreira-rj': '58960000',
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stationSlug = searchParams.get('station') || 'natividade-rj';
  const days = Math.min(Math.max(parseInt(searchParams.get('days') || '7', 10), MIN_DAYS), MAX_DAYS);

  if (!VALID_STATIONS.includes(stationSlug as typeof VALID_STATIONS[number])) {
    return NextResponse.json({ 
      error: 'Estação não permitida',
      stationSlug,
      available: VALID_STATIONS,
    }, { status: 400 });
  }

  const stationCode = STATION_SLUG_TO_CODE[stationSlug];
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);
  const formatDate = (d: Date) => d.toISOString().split('T')[0];

  try {
    // Tentar buscar dados reais do INEA/SGB
    const realTimeData = await fetchAllRealTimeData();
    const stationRealData = realTimeData.find(d => d.stationCode === stationCode);
    
    if (!stationRealData || stationRealData.waterLevel === undefined) {
      return NextResponse.json({
        error: 'Sem leitura atual — fonte indisponível',
        stationSlug,
        stationCode,
        source: 'Indisponível',
        period: { start: formatDate(startDate), end: formatDate(endDate) },
        count: 0,
        data: [],
        fetchedAt: new Date().toISOString(),
        note: 'Dados em tempo real não disponíveis para esta estação. Nenhum dado simulado é fornecido.',
      }, { 
        status: 503,
        headers: {
          'Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
        },
      });
    }

    // Usar apenas o dado real - NÃO gerar série histórica simulada
    const source = `${stationRealData.source} (Tempo Real)`;
    const provenance = 'official' as const;
    const baseLevelCm = Math.round(stationRealData.waterLevel * 100); // metros para cm
    
    // Horário da consulta (fetchedAt) e horário da medição (observedAt) são separados
    const fetchedAt = new Date().toISOString();
    const observedAt = stationRealData.timestamp; // Horário da medição reportado pela fonte
    
    // Retornar apenas a leitura real mais recente
    const data = [{
      stationCode,
      observedAt,
      updatedAt: fetchedAt,
      valueCm: baseLevelCm,
      quality: 'good' as const,
      provenance,
    }];
    
    const note = `Dados em tempo real do ${stationRealData.source}. Última leitura: ${observedAt}. Nível: ${stationRealData.waterLevel}m. Status hidrológico: ${stationRealData.status}. Apenas leitura real disponível — sem série histórica simulada.`;

    return NextResponse.json({
      stationSlug,
      stationCode,
      source,
      hydrologicalStatus: stationRealData.status,
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: data.length,
      data,
      observedAt, // Horário da medição
      fetchedAt,  // Horário da consulta
      note,
    }, {
      headers: {
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    const isAuthError = message.includes('credenciais') || message.includes('token') || message.includes('401');
    
    return NextResponse.json({
      error: message,
      stationSlug,
      stationCode,
      source: 'Erro na API',
      period: { start: formatDate(startDate), end: formatDate(endDate) },
      count: 0,
      data: [],
      fetchedAt: new Date().toISOString(),
      note: `Erro ao buscar dados reais: ${message}. Nenhum dado simulado é fornecido.`,
      hint: isAuthError ? 'Configure credenciais ANA/INEA/SGB no ambiente do servidor' : 'Tente novamente ou verifique conectividade',
    }, { 
      status: isAuthError ? 503 : 500,
      headers: {
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
      },
    });
  }
}