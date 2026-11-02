/**
 * Verificação somente de leitura do serviço ArcGIS do SGB para Natividade/RJ.
 * Node.js 20+; não exige dependências; não modifica Supabase ou o projeto.
 * Executar: node verify-sgb-natividade.mjs
 */
const LAYER = 'https://geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/inundacao/FeatureServer/0';
const EXPECTED = { municipio: 'NATIVIDADE', uf: 'RJ' };
const CLASSES = ['Alta', 'Média', 'Baixa'];
const WHERE = "uf = 'RJ' AND municipio = 'NATIVIDADE'";
const normalize = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

async function query(params, timeout = 25000) {
  const url = new URL(`${LAYER}/query`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} consultando ${url.pathname}`);
  const value = await res.json();
  if (value.error) throw new Error(`ArcGIS ${value.error.code}: ${value.error.message}; ${(value.error.details || []).join('; ')}`);
  return value;
}

async function count(where) {
  const payload = await query({ where, returnCountOnly: true, f: 'json' });
  if (!Number.isInteger(payload.count) || payload.count < 0) throw new Error(`Contagem inválida: ${JSON.stringify(payload).slice(0, 300)}`);
  return payload.count;
}

function collectCoordinates(item, out) {
  if (!Array.isArray(item)) throw new Error('Coordenadas não são uma matriz');
  if (item.length >= 2 && typeof item[0] === 'number' && typeof item[1] === 'number') {
    const [lon, lat] = item;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90)
      throw new Error(`Coordenada fora dos limites WGS84: ${lon}, ${lat}`);
    out.push([lon, lat]);
    return;
  }
  for (const child of item) collectCoordinates(child, out);
}

function validateGeoJson(collection) {
  if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) throw new Error('Resposta não é FeatureCollection GeoJSON');
  let checkedCoords = 0;
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  const counts = Object.fromEntries(CLASSES.map((c) => [c, 0]));
  const years = new Set();
  for (const feature of collection.features) {
    if (feature.type !== 'Feature' || !feature.geometry || !['Polygon', 'MultiPolygon'].includes(feature.geometry.type))
      throw new Error('Feição sem geometria poligonal válida');
    const p = feature.properties || {};
    if (normalize(p.municipio) !== EXPECTED.municipio || normalize(p.uf) !== EXPECTED.uf)
      throw new Error(`Feição de outro município: ${p.municipio}/${p.uf}`);
    if (!CLASSES.includes(p.classe)) throw new Error(`Classe desconhecida: ${p.classe}`);
    counts[p.classe]++;
    if (p.ano != null) years.add(p.ano);
    const points = [];
    collectCoordinates(feature.geometry.coordinates, points);
    if (!points.length) throw new Error('Polígono sem coordenadas');
    for (const [x, y] of points) {
      checkedCoords++;
      bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
      bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
    }
  }
  return { counts, checkedCoords, bounds: checkedCoords ? bounds : null, years: [...years].sort() };
}

async function main() {
  console.log('SGB — consulta de Natividade/RJ (somente leitura)');
  const totals = await Promise.all([count(WHERE), ...CLASSES.map((name) => count(`${WHERE} AND classe = '${name}'`))]);
  const [total, alta, media, baixa] = totals;
  console.log('Contagens verificadas no serviço:', JSON.stringify({ total, Alta: alta, 'Média': media, Baixa: baixa }));
  if (total !== alta + media + baixa) console.warn('ATENÇÃO: total não corresponde às três classes; verificar classes nulas ou adicionais.');
  if (total === 0) {
    console.log('A API não retornou polígonos nesse filtro. Isso NÃO prova inexistência de mapeamento do município.');
    console.log('Dados SIG locais: https://rigeo.sgb.gov.br/items/ffc7db3c-b897-4b27-aa8a-28594d0d70d7');
    return;
  }
  const features = [];
  for (let offset = 0; offset < total; offset += 100) {
    const page = await query({ where: WHERE, outFields: 'objectid,uf,municipio,classe,ano,fonte', outSR: 4326,
      returnGeometry: true, orderByFields: 'objectid', resultOffset: offset, resultRecordCount: 100, f: 'geojson' }, 45000);
    if (page.type !== 'FeatureCollection' || !Array.isArray(page.features) || page.features.length === 0) throw new Error(`Paginação vazia em offset ${offset}`);
    features.push(...page.features);
  }
  if (features.length !== total) throw new Error(`Feições retornadas ${features.length} != contagem oficial ${total}`);
  const result = validateGeoJson({ type: 'FeatureCollection', features });
  console.log('GeoJSON válido:', JSON.stringify({ features: features.length, ...result }));
  const [minLon, minLat, maxLon, maxLat] = result.bounds;
  if (minLon < -46 || maxLon > -39 || minLat < -25 || maxLat > -19)
    console.warn('ATENÇÃO: coordenadas fora da área regional ampla esperada. Conferir outSR e os polígonos no mapa antes de publicar.');
  if (JSON.stringify(result.counts) !== JSON.stringify({ Alta: alta, 'Média': media, Baixa: baixa }))
    throw new Error('Contagens GeoJSON divergentes das contagens oficiais por classe.');
  console.log('Camada pronta para INSPEÇÃO VISUAL LOCAL no Leaflet. Este teste não verifica o navegador.');
}

main().catch((error) => { console.error('FALHA DE VERIFICAÇÃO:', error.message); process.exitCode = 1; });
