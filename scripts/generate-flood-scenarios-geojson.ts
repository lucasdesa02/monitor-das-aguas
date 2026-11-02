// scripts/generate-flood-scenarios-geojson.ts
// Gera o arquivo flood_events_carangola.geojson com cenários SGB (cotas e períodos de retorno)

import { fetchSGBFloodCota, fetchSGBFloodPeriodoRetorno, CotaLayer, PeriodoRetornoLayer } from '../src/lib/services/hydrologySources';
import { writeFileSync } from 'fs';

async function generateFloodScenariosGeoJSON() {
  console.log('🔄 Buscando cenários de inundação SGB para Rio Carangola/Muriaé...');
  
  const allFeatures = [];
  
  // Buscar todas as cotas (400cm a 625cm)
  const cotaLayers: CotaLayer[] = [400, 425, 450, 475, 500, 525, 550, 575, 600, 625];
  
  for (const cota of cotaLayers) {
    try {
      console.log(`  Buscando cota ${cota}cm...`);
      const features = await fetchSGBFloodCota(cota);
      allFeatures.push(...features);
      console.log(`    ✓ ${features.length} feições`);
    } catch (error) {
      console.error(`    ✗ Erro ao buscar cota ${cota}cm:`, error);
    }
  }
  
  // Buscar todos os períodos de retorno (2 a 100 anos)
  const trLayers: PeriodoRetornoLayer[] = [2, 5, 10, 15, 20, 50, 100];
  
  for (const tr of trLayers) {
    try {
      console.log(`  Buscando período de retorno ${tr} anos...`);
      const features = await fetchSGBFloodPeriodoRetorno(tr);
      allFeatures.push(...features);
      console.log(`    ✓ ${features.length} feições`);
    } catch (error) {
      console.error(`    ✗ Erro ao buscar TR ${tr} anos:`, error);
    }
  }
  
  const geojson = {
    type: 'FeatureCollection' as const,
    features: allFeatures,
  };
  
  // Salvar no arquivo público
  const outputPath = 'public/flood_events_carangola.geojson';
  writeFileSync(outputPath, JSON.stringify(geojson, null, 2));
  
  console.log(`\n✅ GeoJSON gerado com sucesso: ${outputPath}`);
  console.log(`   Total de feições: ${allFeatures.length}`);
  console.log(`   Cenários de cota: ${cotaLayers.length}`);
  console.log(`   Cenários de período de retorno: ${trLayers.length}`);
  
  // Estatísticas por tipo
  const observed = allFeatures.filter(f => f.properties.event_type === 'observed').length;
  const scenarios = allFeatures.filter(f => f.properties.event_type === 'scenario').length;
  console.log(`   Eventos observados: ${observed}`);
  console.log(`   Cenários simulados: ${scenarios}`);
}

generateFloodScenariosGeoJSON().catch(console.error);