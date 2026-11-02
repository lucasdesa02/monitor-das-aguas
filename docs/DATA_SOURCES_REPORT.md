# Relatório de Fontes de Dados Hidrológicos - Bacias Carangola/Muriaé

> **Data:** 31/10/2026  
> **Objetivo:** Mapear fontes públicas de dados hidrológicos para a Plataforma de Monitoramento Hidrológico das bacias do Rio Carangola e Rio Muriaé.

---

## 1. SGB/CPRM (Serviço Geológico do Brasil)

### 1.1 Geoportal SGB - Serviços REST/FeatureServer
**Base URL:** `https://geoportal.sgb.gov.br/server/rest/services/`

#### A. Estações SGIH (Rede Nacional de Monitoramento)
- **Serviço:** `Estacoes_SGIH/MapServer/0` (Feature Layer)
- **Geometria:** Ponto (WGS84 / EPSG:4326)
- **Capacidades:** Query, Data, GeoJSON output
- **Max Records:** 2000
- **Acesso:** Público (`allowOthersToQuery: true`)

**Campos principais:**
| Campo | Tipo | Descrição |
|-------|------|-----------|
| `CD_ESTACAO` | String (10) | Código da estação (ex: 58930000) |
| `NM_ESTACAO` | String (100) | Nome da estação |
| `NM_RIO` | String (200) | Nome do rio |
| `NM_BACIA_HIDROGRAFICA` | String (80) | Nome da bacia |
| `NM_MUNICIPIO` | String (200) | Município |
| `NM_ESTADO` | String (60) | Estado |
| `NM_TIPO_ESTACAO` | String (100) | Tipo (ex: Fluviométrica - Descarga líquida - Telemétrica) |
| `SI_TIPO_ESTACAO` | String (30) | Sigla tipo (FDT, FDST) |
| `NM_OBSERVADOR` | String (150) | Responsável local |
| `NU_CELULAR` | String (20) | Contato |
| `DS_LOCALIZACAO_ESTACAO` | String (1000) | Descrição detalhada localização |
| `DS_ACESSIBILIDADE_ESTACAO` | String (1000) | Instruções de acesso |

**Estações identificadas nas bacias Carangola/Muriaé:**

| Código | Nome | Rio | Município/UF | Tipo | Coordenadas (lon, lat) |
|--------|------|-----|--------------|------|------------------------|
| 58930000 | Carangola | RIO CARANGOLA | Carangola/MG | FDT | [-42.0243, -20.7388] |
| 58934000 | Porciúncula | RIO CARANGOLA | Porciúncula/RJ | FDT | [-42.0378, -20.9616] |
| 58920000 | Patrocínio do Muriaé | RIO MURIAÉ | Patrocínio do Muriaé/MG | FDT | [-42.2148, -21.1509] |
| 58940000 | Itaperuna | RIO MURIAÉ | Itaperuna/RJ | FDT | [-41.8922, -21.2075] |
| 58960000 | Cardoso Moreira | RIO MURIAÉ | Cardoso Moreira/RJ | FDST | [-41.6106, -21.5005] |

**Exemplo de consulta (GeoJSON):**
```
https://geoportal.sgb.gov.br/server/rest/services/Estacoes_SGIH/MapServer/0/query?where=NM_RIO%20LIKE%20%27%25Carangola%25%27%20OR%20NM_RIO%20LIKE%20%27%25Muria%C3%A9%25%27&outFields=*&returnGeometry=true&f=geojson
```

> ⚠️ **Limitação:** Este serviço fornece apenas **metadados das estações** (localização, tipo, responsável). **NÃO fornece dados de nível/dados de vazão em tempo real**.

---

---

## 2. INEA/RJ (Instituto Estadual do Ambiente)

### 2.1 Sistema de Alerta de Cheias
**URL:** `https://alertadecheias.inea.rj.gov.br/`

**Páginas:**
- `/mapa.php` - Mapa interativo das estações (HTML/JS, carrega dados via AJAX)
- `/dados.php` - Página de seleção de região hidrográfica (RH IX = Baixo Paraíba do Sul e Itabapoana)

**Robots.txt:** **Não encontrado (404)**

**Observações:**
- O mapa carrega dados dinamicamente via JavaScript
- Não há API REST documentada publicamente
- A página `/dados.php` permite selecionar região, mas não expõe download direto CSV/JSON
- Possível extração via scraping do mapa (requer engenharia reversa das chamadas AJAX)

**Estações conhecidas na bacia (códigos ANA/SGB):**
- 58930000 - Carangola (MG)
- 58934000 - Porciúncula (RJ)
- 58920000 - Patrocínio do Muriaé (MG)
- 58940000 - Itaperuna (RJ)
- 58960000 - Cardoso Moreira (RJ)

---

## 3. CEMADEN (Centro Nacional de Monitoramento de Desastres Naturais)

### 3.1 Mapa Interativo
**URL:** `https://mapainterativo.cemaden.gov.br/`

**Funcionalidades:**
- Camadas: Estações Pluviométricas, Hidrológicas, Acqua, Geotécnicas
- **Download de dados:** Requer formulário com:
  - UF (obrigatório)
  - Município (opcional)
  - Mês/Ano
  - **CAPTCHA/Confirmação de segurança**
  - Para dados hidrológicos: **Nome + E-mail + CAPTCHA** → link por e-mail

**Robots.txt:** **Não encontrado (404)**

**Dados:**
- Pluviométricos: Chuva (mm), UTC
- Hidrológicos: Nível/vazão (requer cadastro + e-mail)
- **Todos timestamps em UTC** (Brasília = UTC-3)

**Limitações para automação:**
---

## 5. Resumo de Viabilidade para a Plataforma

| Fonte | Tempo Real | Estações | Dados Nível/Vazão | Polígonos Risco | Automatizável | Licença/Uso |
|-------|------------|----------|-------------------|-----------------|---------------|-------------|
| **SGB Geoportal (Estacoes_SGIH)** | ❌ Metadados apenas | ✅ 5 estações | ❌ | ❌ | ✅ REST/GeoJSON | Público |
| **SGB Geoportal (Inundação)** | ❌ Estático | ❌ | ❌ | ✅ Classes Alta/Média/Baixa | ✅ REST/GeoJSON | Público |
| **SGB Geoportal (Bacia Muriaé - Cotas/TR)** | ❌ Cenários | ❌ | ❌ | ✅ Cotas 400-750cm, TR 2-100a | ✅ REST/GeoJSON | Público |
| **INEA Alerta de Cheias** | ⚠️ Provável (via mapa) | ✅ Mesmas 5 | ⚠️ Via scraping | ❌ | ⚠️ Scraping JS | Não claro |
| **CEMADEN** | ❌ Mensal apenas | ✅ Rede própria | ✅ Histórico (com cadastro) | ❌ | ❌ CAPTCHA + e-mail | Público (com cadastro) |
| **ANA HidroWeb** | ✅ Oficial | ✅ Mesmas 5 + outras | ✅ Oficial | ❌ | ✅ API (c/ auth) | Público (c/ cadastro) |

---

## 6. Recomendações de Implementação

### Prioridade 1 - Imediata (Dados Estáticos/GeoJSON)
1. **Estações SGB** - Carregar via FeatureServer como camada de pontos no mapa
2. **Polígonos Inundação SGB** - Camada de susceptibilidade (Alta/Média/Baixa)
3. **Cenários Muriaé (Cotas/TR)** - Camadas opcionais para planejamento
4. **Eventos históricos demo** - JSON local (já implementado em `floodEvents.ts`)

### Prioridade 2 - Curto Prazo (Dados Quase Tempo Real)
1. **INEA Alerta de Cheias** - Implementar scraper das chamadas AJAX do mapa
   - Investigar endpoints internos (ex: `/api/estacoes`, `/api/leituras`)
   - Cache de 15-30 min para não sobrecarregar
2. **Proxy ANA HidroWeb** - Se houver credenciais institucionais, criar proxy backend

### Prioridade 3 - Médio Prazo
1. **CEMADEN** - Download manual periódico (mensal) para série histórica
2. **Integração ANA oficial** - Cadastro institucional para API HidroWeb

---

## 7. Exemplos de Código para Integração

### 7.1 Buscar Estações SGB (Carangola/Muriaé)
```typescript
// src/lib/services/sgbStations.ts
const SGB_STATIONS_URL = 
  'https://geoportal.sgb.gov.br/server/rest/services/Estacoes_SGIH/MapServer/0/query';

const params = new URLSearchParams({
  where: "NM_RIO LIKE '%Carangola%' OR NM_RIO LIKE '%Muriaé%'",
  outFields: '*',
  returnGeometry: 'true',
  f: 'geojson',
  outSR: '4326'
});

const response = await fetch(`${SGB_STATIONS_URL}?${params}`);
const geojson = await response.json();
```

### 7.2 Buscar Polígonos de Inundação (Natividade/RJ)
```typescript
// src/lib/services/sgbFloodExtent.ts
const SGB_FLOOD_URL = 
  'https://geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/inundacao/FeatureServer/0/query';

const params = new URLSearchParams({
  where: "municipio LIKE '%NATIVIDADE%'",
  outFields: '*',
  returnGeometry: 'true',
  f: 'geojson',
  outSR: '4326'
});
```

### 7.3 Buscar Cenários de Cota (Itaperuna - Rio Muriaé)
```typescript
// src/lib/services/sgbFloodScenarios.ts
const BACIA_MURIAE_BASE = 
  'https://geoportal.sgb.gov.br/server/rest/services/hidrologia/BACIA_DO_RIO_MURIA%C3%89/MapServer';

// Camadas: 3 a 11 = COTA_0400cm a COTA_0750cm
// Camadas: 13 a 19 = TR_002anos a TR_100anos
const layerId = 8; // COTA_0500cm
const url = `${BACIA_MURIAE_BASE}/${layerId}/query?where=1%3D1&outFields=*&returnGeometry=true&f=geojson&outSR=4326`;
```

---

## 8. Arquivos GeoJSON de Demonstração (Público)

Para desenvolvimento offline/demo, recomenda-se baixar e versionar:

| Arquivo | Origem | Descrição |
|---------|--------|-----------|
| `public/stations_carangola_muriae.geojson` | SGB Estacoes_SGIH | 5 estações das bacias |
| `public/natividade_flood_extent.geojson` | SGB Inundação | Polígonos Natividade (Alta/Média/Baixa) |
| `public/itaperuna_cota_500cm.geojson` | SGB Bacia Muriaé | Cenário cota 500cm |
| `public/itaperuna_tr_100anos.geojson` | SGB Bacia Muriaé | Período retorno 100 anos |
| `public/flood_events_carangola.geojson` | Demo/Histórico | Eventos observados + cenários |
| `public/natividade_flood_extent.geojson` | SGB/Estudos | Extensão cheias Natividade |

---

## 9. Próximos Passos

1. ✅ Criar serviços TypeScript para SGB (estações, inundação, cenários)
2. ✅ Criar componentes React/Leaflet para visualização (popups, legendas)
3. 🔄 Implementar scraper INEA (investigar Network tab do mapa)
4. 📋 Documentar fluxo de atualização de dados estáticos (scripts de download)
5. 🔐 Avaliar credenciais ANA HidroWeb para dados oficiais tempo real

---

*Documento gerado automaticamente com base em investigação de APIs públicas em 31/10/2026.*
- ❌ CAPTCHA obrigatório
- ❌ Dados hidrológicos requerem e-mail + link
- ❌ Não há API REST pública documentada
- ❌ Download apenas mensal, não tempo real

---

## 4. ANA (Agência Nacional de Águas) - HidroWeb
**URL:** `https://www.snirh.gov.br/hidroweb/`

**Status:** Não investigado diretamente nesta análise, mas é a **fonte oficial** dos dados telemétricos das estações SGB (códigos 589xxxxx).

**Características conhecidas:**
- Dados históricos e tempo real das estações fluviométricas
- Requer cadastro/autenticação para downloads em massa
- API REST disponível para usuários cadastrados
- Dados em série temporal (nível, vazão, chuva)
#### B. Camada Oficial de Inundação (Gestão Territorial)
- **Serviço:** `gestaoterritorial/inundacao/FeatureServer/0`
- **Geometria:** Polígono/MultiPolígono (SIRGAS 2000 / EPSG:4674 → Web Mercator / EPSG:3857)
- **Renderer:** UniqueValue por campo `classe` (Alta, Média, Baixa)
- **Campos:**
  - `municipio` (String)
  - `classe` (String): "Alta", "Média", "Baixa"
  - `fonte` (String): ex: "SGB/CPRM"
  - `metodologia` (String)
  - `ano` (Integer)
  - `escala` (String)
  - `observacao` (String)
  - `objectid` (OID)

**Uso:** Polígonos de áreas inundáveis por classe de susceptibilidade. Validado para Natividade/RJ via script `verify-sgb-inundacao.js`.

---

#### C. Bacias Hidrológicas - Modelo de Inundação (Rio Muriaé)
- **Serviço:** `hidrologia/BACIA_DO_RIO_MURIAÉ/MapServer`
- **Subcamadas (Modelagem Itaperuna):**
  - **Cotas de inundação:** `COTA_0400cm` a `COTA_0750cm` (Feature Layers, polígonos)
  - **Períodos de retorno:** `TR_002anos` a `TR_100anos` (Feature Layers, polígonos)

**Campos das camadas de cota/período retorno:**
| Campo | Tipo | Descrição |
|-------|------|-----------|
| `MUNICIPIO` | String (10) | Município |
| `ESTACAO` | String (8) | Código estação referência |
| `COTA_cm` / `TR_anos` | SmallInteger | Cota (cm) ou Período retorno (anos) |
| `BACIA` | String (10) | Nome bacia |
| `ESTADO` | String (2) | UF |

> ⚠️ **Limitação:** Estas são **cenários de modelagem estáticos** (não tempo real). Úteis para planejamento e mapas de risco.

---

#### D. Serviço CEMADEN no Geoportal SGB
- **Serviço:** `Cemaden/FeatureServer` e `Cemaden/MapServer` (raiz)
- **Status:** Disponível no catálogo, requer investigação adicional das subcamadas

---

### 1.2 SGB/SACE - Boletins e Dados Históricos
**URL base:** `https://www.sgb.gov.br/sace/`

**Robots.txt:** Permissivo (`User-Agent: *` + `Disallow:`)

**Endpoints investigados:**
- `/sace/boletins.php?idbacia=5` → **404** (não existe)
- `/sace/monitoramento-hidrologico` → **404**
- `/hidrologia/monitoramento` → **404**
- `/acesso-a-informacao/dados-abertos/hidrologia` → **404**

**Conclusão:** O portal SACE moderno não expõe mais endpoints públicos óbvios para dados de tempo real. O sistema parece ter migrado para o Geoportal (ArcGIS Server).