import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 60;

interface ArcGisFeature {
  attributes: Record<string, unknown>;
  geometry?: { x: number; y: number };
}

interface AnaStationMeta {
  objectId: number;
  name: string;
  code: string | null;
  latitude: number | null;
  longitude: number | null;
  basin: string;
  subBasin: string;
  state: string;
  lastUpdate: number | null;
  operating: number | null;
}

const ANA_ARCGIS_URL = 'https://portal1.snirh.gov.br/server/rest/services/dados_abertos/Estacao_Telemetrica/FeatureServer/0';

function metaFromFeature(f: ArcGisFeature): AnaStationMeta {
  const a = f.attributes;
  return {
    objectId: (a.OBJECTID as number) ?? 0,
    name: (a.NOME as string) ?? '',
    code: (a.CODIGOADICIONAL as string) ?? null,
    latitude: (a.LATITUDE as number) ?? f.geometry?.y ?? null,
    longitude: (a.LONGITUDE as number) ?? f.geometry?.x ?? null,
    basin: (a.BACIANOME as string) ?? '',
    subBasin: (a.SUBBACIANOME as string) ?? '',
    state: (a.ESTADONOME as string) ?? '',
    lastUpdate: (a.ULTIMAATUALIZACAO as number) ?? null,
    operating: (a.OPERANDO as number) ?? null,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const basin = searchParams.get('basin');
  const state = searchParams.get('state');
  const limit = searchParams.get('limit') ?? '200';

  try {
    const params = new URLSearchParams();
    params.set('f', 'json');
    const conditions: string[] = [];
    if (basin) conditions.push(`BACIANOME LIKE '%${basin}%'`);
    if (state) conditions.push(`ESTADONOME = '${state}'`);
    params.set('where', conditions.length ? conditions.join(' AND ') : '1=1');
    params.set('outFields', 'NOME,CODIGOADICIONAL,LATITUDE,LONGITUDE,BACIANOME,SUBBACIANOME,ESTADONOME,ULTIMAATUALIZACAO,OPERANDO');
    params.set('resultRecordCount', limit);

    const url = `${ANA_ARCGIS_URL}/query?${params.toString()}`;
    console.log('[ANA API] Fetching:', url);

    const response = await fetch(url, { 
      next: { revalidate: 86400 },
      headers: { 'User-Agent': 'Monitor-das-Aguas/1.0' }
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(`[ANA API] HTTP ${response.status}:`, text.substring(0, 500));
      return NextResponse.json(
        { error: 'Metadados da ANA indisponíveis no momento', status: response.status },
        { status: 503 }
      );
    }

    const json = await response.json() as { features: ArcGisFeature[] };
    const stations = json.features.map(metaFromFeature);
    console.log(`[ANA API] Success: ${stations.length} stations`);

    return NextResponse.json({ stations }, { status: 200 });
  } catch (error) {
    console.error('[ANA API] Fetch error:', error);
    return NextResponse.json(
      { error: 'Metadados da ANA indisponíveis no momento', details: String(error) },
      { status: 503 }
    );
  }
}
