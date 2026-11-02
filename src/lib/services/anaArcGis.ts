/** Conector público para metadados de estações da API ArcGIS REST do SNIRH/ANA.
 * Nenhuma autenticação requerida. Fonte oficial: https://portal1.snirh.gov.br/
 * Campos disponíveis: NOME, CODIGOADICIONAL, LATITUDE, LONGITUDE, BACIANOME, SUBBACIANOME, ESTADONOME, ULTIMAATUALIZACAO, OPERANDO.
 */
export interface AnaStationMeta {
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

export interface ArcGisFeature {
  attributes: Record<string, unknown>;
  geometry?: { x: number; y: number };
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

export async function fetchAnaStations(query?: {
  basin?: string;
  subBasin?: string;
  state?: string;
  operating?: boolean;
  limit?: number;
}): Promise<AnaStationMeta[]> {
  const params = new URLSearchParams();
  params.set('f', 'json');
  const conditions: string[] = [];
  if (query?.basin) conditions.push(`BACIANOME LIKE '%${query.basin}%'`);
  if (query?.subBasin) conditions.push(`SUBBACIANOME LIKE '%${query.subBasin}%'`);
  if (query?.state) conditions.push(`ESTADONOME = '${query.state}'`);
  if (typeof query?.operating === 'boolean') conditions.push(`OPERANDO = ${query.operating ? 1 : 0}`);
  params.set('where', conditions.length ? conditions.join(' AND ') : '1=1');
  params.set('outFields', 'NOME,CODIGOADICIONAL,LATITUDE,LONGITUDE,BACIANOME,SUBBACIANOME,ESTADONOME,ULTIMAATUALIZACAO,OPERANDO');
  if (query?.limit) { params.set('resultRecordCount', String(query.limit)); }
  else { params.set('resultRecordCount', '200'); }
  const url = `${ANA_ARCGIS_URL}/query?${params.toString()}`;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`ArcGIS ${r.status}`);
    const json = await r.json() as { features: ArcGisFeature[]; exceededTransferLimit?: boolean };
    const list = json.features.map(metaFromFeature);
    return list;
  } catch (e) {
    console.error('ArcGIS fetch failed', e);
    return [];
  }
}

export function formatAnaUpdate(ms: number | null): string {
  if (!ms) return 'Desconhecida';
  const d = new Date(ms);
  return d.toLocaleString('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';
}

/** Associa estações oficiais às cadastradas usando código ou proximidade.
 * Não inventa correspondências. Retorna candidatos para revisão.
 */
export interface ExtendedStationMeta extends AnaStationMeta {
  distanceKm: number;
  originalSlug?: string;
}

export function matchToCatalog(
  catalog: { code: string; slug: string; lat?: number; lon?: number }[],
  anaStations: AnaStationMeta[]
): ExtendedStationMeta[] {
  const catalogMap = new Map(catalog.map(s => [s.code.toLowerCase(), s]));
  const results: ExtendedStationMeta[] = [];

  for (const ana of anaStations) {
    const match = ana.code ? catalogMap.get(ana.code.toLowerCase()) : null;
    let distanceKm = Infinity;
    if (ana.latitude && ana.longitude && match?.lat && match?.lon) {
      const d = haversine(ana.latitude, ana.longitude, match.lat, match.lon);
      distanceKm = d;
    }
    results.push({ ...ana, distanceKm, originalSlug: match?.slug });
  }
  return results;
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLon/2)**2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

export function getStationSummary(ana: AnaStationMeta): string {
  const ops = ana.operating === 1 ? 'Operando' : ana.operating === 0 ? 'Parada' : 'Desconhecida';
  const basin = ana.basin.split(',')[0].trim();
  return `${ana.name} (${ana.state}) • ${basin} • ${ops} • Atualização: ${ana.lastUpdate ? new Date(ana.lastUpdate).toLocaleDateString('pt-BR') : '?'}`;
}