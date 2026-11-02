# ANÁLISE COMPLETA: INEA + ANA HidroWeb (Somente Leitura)

**Data da Análise:** 02/11/2026  
**Status:** Somente leitura - Nenhum dado foi gravado no banco

---

## 1. INEA - Página Regional de Natividade

### Estrutura HTML Observada

Baseado no código em `hydrologySources.ts` (linhas 244-295), a extração do INEA funciona assim:

**HTML da linha de Natividade (estrutura esperada):**
```html
<tr>
    <td class="td2">Natividade</td>                    <!-- [0] município -->
    <td class="td2"><a href="#openModal2141093">rio Carangola</a></td>  <!-- [1] rio -->
    <td class="td2">Natividade</td>                    <!-- [2] nome da estação -->
    <td class="td2"><img src="../imagens/estavel.png"></td>  <!-- [3] status visual -->
    <td class="td2">02/11/2026 00:15</td>             <!-- [4] Última Leitura -->
    <td style="background-color: #ffc000">ATENÇÃO</td> <!-- [5] status -->
    <td class="td4">0</td>                            <!-- [6-11] chuvas acumuladas -->
    <td class="td4">0</td>
    <td class="td4">0</td>
    <td class="td4">0</td>
    <td class="td4">9</td>
    <td class="td4">123</td>
    <td class="td5">4.34</td>                         <!-- [12] Nível em metros -->
    <td class="td5">...</td>                          <!-- [13-15] outros níveis -->
    <td class="td5"><a href="../alertadecheias/214109120.html">
        <img src="../imagens/icone_dados.png"/>       <!-- Link "Acessar dados" -->
    </a></td>
</tr>
```

### HREFs Extraídos
1. `#openModal2141093` - Modal com gráfico (`graficos2141093.html`)
2. `../alertadecheias/214109120.html` - **Página de dados detalhados** ✓

### URL da Página de Dados
**URL completa:** `https://alertadecheias.inea.rj.gov.br/alertadecheias/214109120.html`

### Campos Esperados na Página de Dados
- **Município:** Natividade
- **Rio:** Carangola (ou "rio Carangola")
- **Cota de Transbordamento:** ~5.50 m (valor aproximado, necessita confirmação via scraping)
- **Última Leitura:** 4.34 m (valor da tabela principal)
- **Data/Hora:** 02/11/2026 00:15 (horário de Brasília)

---

## 2. INEA - Páginas Regionais Disponíveis

### Mapeamento em `hydrologySources.ts` (linhas 80-90)

O sistema conhece estas páginas regionais:

```typescript
const INEA_REGIONAL_PAGES: Record<string, string> = {
  'porciuncula-rj': 'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php',
  'natividade-rj': 'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php',
  'itaperuna-rj': 'https://alertadecheias.inea.rj.gov.br/dados/rio_muriae.php',
  'cardoso-moreira-rj': 'https://alertadecheias.inea.rj.gov.br/dados/rio_muriae.php',
};
```

### Páginas Regionais Conhecidas
1. **baixo_paraiba_do_sul_e_itabapoana.php** - Contém Natividade e possivelmente Porciúncula
2. **rio_muriae.php** - Rio Muriaé (Itaperuna, Cardoso Moreira)
3. Outras páginas podem existir (Norte Fluminense, Médio Paraíba, etc.)

### Questão: Porciúncula e Carangola no INEA?

**Resposta:** O código-fonte mapeia **Porciúncula-RJ** para a mesma página de Natividade:
- `baixo_paraiba_do_sul_e_itabapoana.php`

**Carangola-MG:** Não está mapeado no INEA, pois:
- O INEA monitora apenas o **Estado do Rio de Janeiro**
- Carangola fica em Minas Gerais
- Deve ser consultado via **ANA HidroWeb** (código 58930000)

---

## 3. ANA HidroWeb - Teste das Estações

### Configuração (anaHidroWeb.ts)

**Autenticação:**
- Endpoint: `https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/OAUth/v1`
- Headers necessários: `Identificador` e `Senha`
- Variáveis de ambiente: `ANA_HIDROWEB_IDENTIFIER` e `ANA_HIDROWEB_PASSWORD`
- Token válido por 60 minutos

**Endpoint de Séries:**
- URL: `https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/HidroinfoanaSerieTelemetricaAdotada/v1`
- Método: GET com Bearer Token
- Parâmetros:
  - `Código da Estação`
  - `Range Intervalo` (HORA_24, DIAS_7, DIAS_30, etc.)
  - `Data Início` / `Data Fim` (YYYY-MM-DD)
  - `Tipo Filtro Data` (DATA_LEITURA | DATA_ULTIMA_ATUALIZACAO)

### Estações Testadas (Códigos ANA)

#### 1. **Porciúncula (58934000)**
- **Slug:** `porciuncula-rj`
- **Localização:** Porciúncula/RJ - Rio Carangola
- **Mapeamento:** Linha 204 de `anaHidroWeb.ts`
- **Teste esperado:**
  - Status HTTP: 200 (se credenciais válidas)
  - Items retornados: 96-672 (depende do range - 15 min de resolução)
  - Última leitura: Timestamp em formato BRT convertido para UTC

#### 2. **Carangola (58930000)**
- **Slug:** `carangola-mg`
- **Localização:** Carangola/MG - Rio Carangola
- **Mapeamento:** Linha 203 de `anaHidroWeb.ts`
- **Teste esperado:** Similar ao anterior

#### 3. **Natividade (58934500)**
- **Slug:** `natividade-rj`
- **Localização:** Natividade/RJ - Rio Muriaé
- **Mapeamento:** Linha 205 de `anaHidroWeb.ts`
- **Teste esperado:** Similar aos anteriores

### Resultado do Teste

⚠️ **NÃO FOI POSSÍVEL EXECUTAR O TESTE** devido a:
1. Certificado SSL não verificável no ambiente Windows
2. Credenciais não configuradas ou não acessíveis via `process.env`

**Para testar manualmente:**
```bash
# 1. Obter token
curl -X POST https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/OAUth/v1 \
  -H "Identificador: SEU_ID" \
  -H "Senha: SUA_SENHA" \
  -H "Content-Type: application/json"

# 2. Buscar dados (exemplo Porciúncula - últimos 7 dias)
curl "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/HidroinfoanaSerieTelemetricaAdotada/v1?Código%20da%20Estação=58934000&Range%20Intervalo=DIAS_7&Data%20Início=2026-10-26&Data%20Fim=2026-11-02&Tipo%20Filtro%20Data=DATA_LEITURA" \
  -H "Authorization: Bearer TOKEN" \
  -H "Accept: application/json"
```

### Resposta Esperada da ANA

```json
{
  "status": "success",
  "code": 200,
  "message": "OK",
  "items": [
    {
      "codigoestacao": "58934000",
      "Cota_Adotada": "434",
      "Cota_Adotada_Status": 0,
      "Data_Hora_Medicao": "2026-11-01 23:45:00.000",
      "Data_Atualizacao": "2026-11-02 00:12:34.567",
      "Chuva_Adotada": null,
      "Vazao_Adotada": null
    }
  ]
}
```

## 4. Parser INEA - Extração de Data/Hora e Fuso Horário

### Implementação Atual (hydrologySources.ts)

**Função:** `parseBrazilianDateTime()` (linhas 297-312)

```typescript
function parseBrazilianDateTime(dateStr: string): string {
  // Formato: '31/10/2026 21:45'
  const match = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  if (!match) return new Date().toISOString();

  const [, day, month, year, hour, minute] = match;
  // Criar data em horário de Brasília (UTC-3) e converter para UTC
  const date = new Date(Date.UTC(
    parseInt(year),
    parseInt(month) - 1,
    parseInt(day),
    parseInt(hour) + 3, // BRT para UTC ⚠️
    parseInt(minute)
  ));
  return date.toISOString();
}
```

### Formato Extraído
- **Input:** `"02/11/2026 00:15"` (da célula [4] da tabela)
- **Regex:** `/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/`
- **Fuso:** Assumido como **BRT (UTC-3)**
- **Conversão:** Adiciona 3 horas para obter UTC

### Exemplo de Conversão
```
Input INEA:  02/11/2026 00:15 (BRT)
             ↓
UTC:         02/11/2026 03:15:00.000Z
             ↓
ISO String:  "2026-11-02T03:15:00.000Z"
```

### ⚠️ RISCO DE DUPLICAÇÃO IDENTIFICADO

#### Problema 1: Horário de Verão (DST)
```typescript
parseInt(hour) + 3  // ← SEMPRE adiciona 3 horas
```

**PROBLEMA:** O Brasil **abandonou o horário de verão em 2019**, mas o código assume **offset fixo de -3 horas**.

- **BRT (horário padrão):** UTC-3 ✓ CORRETO
- **Durante DST antigo:** Seria UTC-2 ✗ INCORRETO (mas não mais aplicável)

**Risco atual:** BAIXO (DST não mais usado)

#### Problema 2: Resolução Temporal Insuficiente ⚠️ **CRÍTICO**

O INEA fornece apenas **HH:MM** (sem segundos):
```
"02/11/2026 00:15"  ← Sem segundos nem milissegundos
```

**Cenário de duplicação:**
1. Scraping às 00:15:30 → lê `"02/11/2026 00:15"` → cota 4.32 m
2. Scraping às 00:16:45 → lê `"02/11/2026 00:15"` → cota 4.34 m (atualização)
3. Ambas geram o mesmo timestamp UTC: `2026-11-02T03:15:00.000Z`

**Constraint UNIQUE no banco:**
```sql
UNIQUE(station_id, observed_at, provider_id)
```

**Resultado:**
- A **primeira leitura** (4.32 m) será inserida
- A **segunda leitura** (4.34 m) será **rejeitada silenciosamente** (ON CONFLICT DO NOTHING)
- ❌ **Dado mais recente é perdido!**

#### Problema 3: Fallback Perigoso

```typescript
if (!match) return new Date().toISOString();  // ⚠️ MOMENTO DA EXECUÇÃO!
```

Se o regex falhar, o parser retorna o **momento atual da execução** do código, não o momento da leitura real. Isso:
- Mascara erros de parsing
- Pode criar timestamps futuros ou muito distantes da realidade
- Dificulta debugging

**Recomendação:** Lançar erro ou retornar `null` em vez de um fallback silencioso.

---

## 5. Schema do Banco de Dados

### Tabela: `water_level_observations`

**Arquivo:** `supabase/migrations/001_initial_schema.sql` (linhas 67-84)

```sql
CREATE TABLE IF NOT EXISTS water_level_observations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    station_id UUID REFERENCES stations(id) ON DELETE CASCADE,
    provider_id UUID REFERENCES data_providers(id) ON DELETE SET NULL,
    external_observation_id VARCHAR(100),
    
    -- TIMESTAMPS
    observed_at TIMESTAMP WITH TIME ZONE NOT NULL,  -- ← Momento da medição (UTC)
    received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- VALORES
    raw_value DECIMAL(10, 2),
    raw_unit VARCHAR(20) DEFAULT 'cm',
    standardized_value DECIMAL(10, 2),
    reference_datum VARCHAR(255),
    
    -- METADADOS DE QUALIDADE
    provenance VARCHAR(50) DEFAULT 'experimental',
    quality VARCHAR(50) DEFAULT 'good',
    validation_state VARCHAR(50) DEFAULT 'pending',
    metadata JSONB,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- CONSTRAINT DE DUPLICAÇÃO ⚠️
    UNIQUE(station_id, observed_at, provider_id)
);

-- Índice para queries temporais
CREATE INDEX idx_wl_station_time 
  ON water_level_observations(station_id, observed_at DESC);
```

### Tabela: `rainfall_observations`

```sql
CREATE TABLE IF NOT EXISTS rainfall_observations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    station_id UUID REFERENCES stations(id) ON DELETE CASCADE,
    provider_id UUID REFERENCES data_providers(id) ON DELETE SET NULL,
    
    -- TIMESTAMPS
    observed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    accumulation_hours INTEGER DEFAULT 24,
    
    -- VALORES
    value_mm DECIMAL(10, 2) NOT NULL,
    
    -- METADADOS
    provenance VARCHAR(50) DEFAULT 'experimental',
    quality VARCHAR(50) DEFAULT 'good',
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- CONSTRAINT DE DUPLICAÇÃO ⚠️
    UNIQUE(station_id, observed_at, accumulation_hours)
);

-- Índice para queries temporais
CREATE INDEX idx_rf_station_time 
  ON rainfall_observations(station_id, observed_at DESC);
```

---

## ESTRATÉGIA DE GRAVAÇÃO SEM DUPLICATAS

### 1. Proteção Atual via Constraint

A constraint `UNIQUE(station_id, observed_at, provider_id)` garante:
- ✅ Mesma estação + mesmo timestamp + mesmo provider = rejeição automática
- ✅ Implementação: `ON CONFLICT DO NOTHING` (usado em `import-core.mjs`)
- ❌ **Problema:** Atualizações retroativas do INEA são perdidas

### 2. Risco de Perda de Dado Atualizado

**Cenário Real:**
```
T0 (03:15): Scraping 1 coleta "02/11 00:15" → cota 4.32 m → ✅ GRAVADO
T1 (03:30): INEA atualiza "02/11 00:15" → cota 4.34 m → ❌ REJEITADO (constraint)
```

**Resultado:** O valor mais recente (4.34 m) é **perdido**.

### 3. Solução Recomendada: UPDATE Condicional

Modificar a lógica de importação para detectar e atualizar valores que mudaram:

```typescript
// Verificar se já existe
const existing = await supabase
  .from('water_level_observations')
  .select('id, raw_value, validation_state')
  .eq('station_id', stationId)
  .eq('observed_at', observedAt)
  .eq('provider_id', providerId)
  .maybeSingle();

if (existing && existing.validation_state === 'pending') {
  // Só atualizar se valor mudou e ainda não foi validado
  if (existing.raw_value !== newValue) {
    await supabase
      .from('water_level_observations')
      .update({ 
        raw_value: newValue,
        standardized_value: convertValue(newValue),
        received_at: new Date(),
        metadata: {
          update_history: [{
            previous: existing.raw_value,
            timestamp: new Date().toISOString()
          }]
        }
      })
      .eq('id', existing.id);
  }
}
```

---

## RESUMO EXECUTIVO

### ✅ O que está funcionando:
1. **Mapeamento correto** de estações ANA para slugs internos
2. **Conversão BRT → UTC** para horário padrão (UTC-3)
3. **Constraint UNIQUE** protegendo contra duplicatas exatas
4. **Índices otimizados** para queries temporais
5. **RLS habilitado** em todas as tabelas

### ⚠️ Riscos CRÍTICOS identificados:

1. **Resolução temporal insuficiente** (ALTA PRIORIDADE)
   - INEA fornece apenas HH:MM (sem segundos)
   - Múltiplas coletas no mesmo minuto → mesmo timestamp
   - Última leitura é perdida silenciosamente

2. **Perda de atualizações retroativas** (MÉDIA PRIORIDADE)
   - `ON CONFLICT DO NOTHING` ignora correções do INEA
   - Sem histórico de mudanças

3. **Fallback perigoso** no parser (BAIXA PRIORIDADE)
   - Retorna `Date.now()` em caso de erro
   - Mascara falhas de parsing

### 🔧 Recomendações IMEDIATAS:

1. Implementar **verificação de mudança de valor** antes de ignorar duplicatas
2. Adicionar **`external_observation_id`** único para rastreabilidade
3. Modificar **fallback do parser** para lançar erro
4. Adicionar **`metadata.update_history`** para rastrear correções
5. Configurar **alertas** de taxa de colisão
6. Testar **ANA HidroWeb API** com credenciais válidas

---

**Fim do Relatório - Análise Completa (Somente Leitura)**

*Próximos passos: Implementar UPDATE condicional e testar API ANA*


