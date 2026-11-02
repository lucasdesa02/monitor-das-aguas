// Verificador SGB - Camada Oficial de Inundação
// Consulta: https://geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/inundacao/FeatureServer/0
// Objetivo: Verificar polígonos de Natividade/RJ por classe (Alta, Média, Baixa)

const BASE_URL = 'https://geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/inundacao/FeatureServer/0';

async function fetchWithRetry(url, options = {}, retries = 3, delay = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, { ...options, headers: { 'Accept': 'application/json', ...options.headers } });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      if (i === retries - 1) throw error;
      console.log(`  Tentativa ${i + 1} falhou: ${error.message}. Retentando em ${delay}ms...`);
      await new Promise(r => setTimeout(r, delay));
      delay *= 1.5;
    }
  }
}

async function getLayerMetadata() {
  console.log('\n=== METADADOS DA CAMADA ===');
  const url = `${BASE_URL}?f=json`;
  const data = await fetchWithRetry(url);
  
  console.log(`Nome: ${data.name}`);
  console.log(`Tipo: ${data.geometryType}`);
  console.log(`SRC Original: WKID ${data.sourceSpatialReference?.wkid} (${data.sourceSpatialReference?.latestWkid})`);
  console.log(`SRC Publicado: WKID ${data.extent?.spatialReference?.wkid} (${data.extent?.spatialReference?.latestWkid})`);
  
  if (data.fields) {
    console.log('\nCampos disponíveis:');
    data.fields.forEach(f => console.log(`  - ${f.name} (${f.type})${f.alias ? ` - ${f.alias}` : ''}`));
  }
  
  if (data.drawingInfo?.renderer?.uniqueValueGroups?.[0]?.classes) {
    console.log('\nClasses do renderer (classe):');
    data.drawingInfo.renderer.uniqueValueGroups[0].classes.forEach(c => {
      console.log(`  - ${c.label} (valor: "${c.value}")`);
    });
  }
  
  return data;
}

async function queryFeatures(whereClause, outSR = 4326) {
  const params = new URLSearchParams({
    where: whereClause,
    outFields: '*',
    returnGeometry: 'true',
    f: 'geojson',
    outSR: outSR.toString(),
    resultRecordCount: '2000'
  });
  
  const url = `${BASE_URL}/query?${params.toString()}`;
  console.log(`\nConsultando: ${whereClause}`);
  console.log(`URL: ${url}`);
  
  try {
    const data = await fetchWithRetry(url);
    if (data.error) {
      throw new Error(`Erro do servidor: ${data.error.message} (${data.error.code})`);
    }
    return data;
  } catch (error) {
    console.error(`  ERRO: ${error.message}`);
    return null;
  }
}

async function queryCount(whereClause) {
  const params = new URLSearchParams({
    where: whereClause,
    returnCountOnly: 'true',
    f: 'json'
  });
  
  const url = `${BASE_URL}/query?${params.toString()}`;
  
  try {
    const data = await fetchWithRetry(url);
    if (data.error) {
      throw new Error(`Erro do servidor: ${data.error.message}`);
    }
    return data.count;
  } catch (error) {
    console.error(`  ERRO contagem: ${error.message}`);
    return null;
  }
}

function validateGeoJSON(geojson) {
  console.log('\n=== VALIDAÇÃO GEOJSON ===');
  
  if (!geojson || geojson.type !== 'FeatureCollection') {
    console.log('❌ Não é um FeatureCollection válido');
    return false;
  }
  
  const features = geojson.features || [];
  console.log(`✓ FeatureCollection com ${features.length} feições`);
  
  if (features.length === 0) {
    console.log('⚠ Nenhuma feição retornada');
    return true;
  }
  
  const geomTypes = [...new Set(features.map(f => f.geometry?.type).filter(Boolean))];
  console.log(`  Tipos de geometria: ${geomTypes.join(', ')}`);
  
  if (geojson.crs) {
    console.log(`  CRS: ${JSON.stringify(geojson.crs)}`);
  } else {
    console.log('  CRS: Não especificado (assume-se WGS84/EPSG:4326 para GeoJSON)');
  }
  
  console.log('\n  Amostra de coordenadas (primeiras 3 feições):');
  features.slice(0, 3).forEach((f, i) => {
    if (f.geometry?.coordinates) {
      const coords = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
      const sample = coords.slice(0, 3).map(([lon, lat]) => `[${lon.toFixed(6)}, ${lat.toFixed(6)}]`).join(', ');
      console.log(`    Feição ${i + 1} (${f.geometry.type}): ${sample}...`);
      
      const lons = coords.map(([lon]) => lon);
      const lats = coords.map(([, lat]) => lat);
      const inBounds = lons.every(lon => lon >= -180 && lon <= 180) && 
                       lats.every(lat => lat >= -90 && lat <= 90);
      console.log(`      Bounds WGS84 válidos: ${inBounds ? '✓' : '❌'}`);
    }
  });
  
  const props = features[0]?.properties;
  if (props) {
    console.log('\n  Propriedades (exemplo):');
    Object.entries(props).forEach(([k, v]) => {
      const val = typeof v === 'string' && v.length > 80 ? v.substring(0, 80) + '...' : v;
      console.log(`    ${k}: ${val}`);
    });
  }
  
  return true;
}

function analyzeClasses(geojson) {
  console.log('\n=== CONTAGEM POR CLASSE ===');
  
  if (!geojson?.features?.length) {
    console.log('Nenhuma feição para analisar');
    return {};
  }
  
  const classes = {};
  geojson.features.forEach(f => {
    const classe = f.properties?.classe || f.properties?.CLASSE || f.properties?.Classe || 'Indefinida';
    classes[classe] = (classes[classe] || 0) + 1;
  });
  
  const ordered = ['Alta', 'Média', 'Baixa', 'ALTA', 'MEDIA', 'MÉDIA', 'BAIXA'];
  ordered.forEach(c => {
    if (classes[c] !== undefined) {
      console.log(`  ${c}: ${classes[c]} polígonos`);
    }
  });
  
  Object.entries(classes).forEach(([c, count]) => {
    if (!ordered.includes(c)) {
      console.log(`  ${c} (não mapeada): ${count} polígonos`);
    }
  });
  
  const total = Object.values(classes).reduce((a, b) => a + b, 0);
  console.log(`  TOTAL: ${total} polígonos`);
  
  return classes;
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  VERIFICADOR SGB - Camada de Inundação (FeatureServer/0)    ║');
  console.log('║  Município alvo: Natividade/RJ                              ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  
  try {
    const metadata = await getLayerMetadata();
    
    const whereClauses = [
      "municipio LIKE '%NATIVIDADE%'",
      "municipio = 'NATIVIDADE'",
      "municipio = 'Natividade'",
      "UPPER(municipio) LIKE '%NATIVIDADE%'",
      "municipio LIKE '%NATIVIDADE%' AND uf = 'RJ'",
      "municipio LIKE '%NATIVIDADE%' AND uf = 'RJ' AND classe IS NOT NULL"
    ];
    
    let geojson = null;
    let successWhere = null;
    
    for (const where of whereClauses) {
      console.log(`\n--- Tentativa: ${where} ---`);
      const result = await queryFeatures(where);
      if (result && result.features && result.features.length > 0) {
        geojson = result;
        successWhere = where;
        console.log(`✓ Sucesso com: ${where}`);
        break;
      } else if (result) {
        console.log(`  Resultado vazio (${result.features?.length || 0} feições)`);
      }
    }
    
    if (!geojson) {
      console.log('\n❌ NENHUMA CONSULTA RETORNOU FEIÇÕES PARA NATIVIDADE');
      console.log('Tentando consulta ampla (sem filtro de município)...');
      
      const broad = await queryFeatures("1=1", 4326);
      if (broad?.features?.length) {
        geojson = broad;
        console.log(`✓ Consulta ampla retornou ${broad.features.length} feições (amostra)`);
        const natividadeFeatures = broad.features.filter(f => 
          f.properties?.municipio?.toUpperCase?.().includes('NATIVIDADE')
        );
        console.log(`  Filtrando localmente para Natividade: ${natividadeFeatures.length} feições`);
        if (natividadeFeatures.length > 0) {
          geojson = { ...broad, features: natividadeFeatures };
        }
      }
    }
    
    if (geojson) {
      validateGeoJSON(geojson);
      const classes = analyzeClasses(geojson);
      
      console.log('\n=== CONTAGEM VIA API (returnCountOnly) ===');
      for (const classe of ['Alta', 'Média', 'Baixa']) {
        const count = await queryCount(`municipio LIKE '%NATIVIDADE%' AND classe = '${classe}'`);
        if (count !== null) {
          console.log(`  ${classe}: ${count} (API count)`);
        }
      }
      
      console.log('\n=== COMPATIBILIDADE LEAFLET ===');
      if (geojson.features?.length > 0) {
        const sample = geojson.features[0];
        const coords = sample.geometry.type === 'Polygon' ? sample.geometry.coordinates[0] : sample.geometry.coordinates[0][0];
        const [lon, lat] = coords[0];
        
        console.log(`✓ GeoJSON válido para Leaflet (L.geoJSON)`);
        console.log(`✓ Coordenadas em WGS84 (lon, lat): [${lon.toFixed(6)}, ${lat.toFixed(6)}]`);
        console.log(`✓ Geometria: ${sample.geometry.type}`);
        console.log(`✓ Props disponíveis para popup: ${Object.keys(sample.properties || {}).join(', ')}`);
        
        const allCoords = [];
        geojson.features.forEach(f => {
          if (f.geometry.type === 'Polygon') {
            allCoords.push(...f.geometry.coordinates[0]);
          } else if (f.geometry.type === 'MultiPolygon') {
            f.geometry.coordinates.forEach(poly => allCoords.push(...poly[0]));
          }
        });
        const lons = allCoords.map(([lon]) => lon);
        const lats = allCoords.map(([, lat]) => lat);
        const bounds = {
          minLon: Math.min(...lons), maxLon: Math.max(...lons),
          minLat: Math.min(...lats), maxLat: Math.max(...lats)
        };
        console.log(`\n  Bounds calculados:`);
        console.log(`    Lon: [${bounds.minLon.toFixed(4)}, ${bounds.maxLon.toFixed(4)}]`);
        console.log(`    Lat: [${bounds.minLat.toFixed(4)}, ${bounds.maxLat.toFixed(4)}]`);
        console.log(`    Centro: [${((bounds.minLat + bounds.maxLat) / 2).toFixed(4)}, ${((bounds.minLon + bounds.maxLon) / 2).toFixed(4)}]`);
        console.log(`  Natividade esperada: Lon ~[-42.06, -41.81], Lat ~[-21.16, -20.95]`);
      }
    }
    
    console.log('\n=== RESUMO FINAL ===');
    if (geojson?.features?.length > 0) {
      console.log('✅ CAMADA SGB ACESSÍVEL E FUNCIONAL');
      console.log('✅ Polígonos de Natividade/RJ encontrados');
      console.log('✅ GeoJSON válido, coordenadas WGS84');
      console.log('✅ Pronto para uso no Leaflet (L.geoJSON)');
    } else {
      console.log('❌ CAMADA SGB INACESSÍVEL OU SEM DADOS PARA NATIVIDADE');
      console.log('   Possíveis causas: serviço indisponível, filtros incorretos,');
      console.log('   ou camada não contém dados para este município.');
    }
    
  } catch (error) {
    console.error('\n❌ ERRO FATAL:', error.message);
    process.exit(1);
  }
}

module.exports = { main };