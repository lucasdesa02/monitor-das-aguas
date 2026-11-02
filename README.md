# Monitor das Águas — Bacia do Rio Muriaé

Plataforma pública, gratuita e independente de visualização de dados hidrometeorológicos, com foco inicial em Natividade/RJ e na bacia do Rio Muriaé.

## Tecnologias Utilizadas
- Next.js 16 (App Router)
- React 19
- TypeScript (Strict Mode)
- Tailwind CSS
- Recharts
- Lucide React
- Vitest (Testes Unitários)
- Supabase PostgreSQL
- Open-Meteo API (Integração Meteorológica Real)

## Requisitos
- Node.js v18+ / v20+ / v24+
- npm

## Instalação e Execução Local

1. Instalar dependências:
```bash
npm install
```

2. Executar em modo de desenvolvimento (local):
```bash
npm run dev
```

3. **Configuração do Supabase & Segurança (Prompt 04 / 04.1)**:
   - Crie um projeto em [Supabase](https://supabase.com).
   - No painel do Supabase, vá em **SQL Editor** e execute os arquivos de migração: `001_initial_schema.sql`, `002_seed_initial_data.sql`, e `003_publication_security.sql`.
   - Copie a **URL do Projeto** e a **Chave Publicável (`anon` / `publishable`)**.
   - Crie um arquivo `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL="sua-url-do-supabase"
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sua-chave-publicavel"
   ```

4. **Integração Meteorológica Real (Open-Meteo — Prompt 05 / Fase 3A)**:
   - A plataforma consome dados meteorológicos em tempo real da **Open-Meteo Forecast API** (`https://api.open-meteo.com/v1/forecast`).
   - Foco nos municípios prioritários: Natividade/RJ, Porciúncula/RJ e Carangola/MG.
   - **Frequência de Atualização:** Sob demanda (ao carregar as páginas), com cache em memória de 30 minutos.
   - **Licenciamento:** Creative Commons Attribution 4.0 (CC BY 4.0).
   - **Diferença Crucial:** Previsões meteorológicas são estimativas numéricas atmosféricas e **não** substituem medições de pluviômetros físicos em solo (chuva observada).

5. **Executar Testes Unitários**:
   ```bash
   npm run test
   ```

6. **Verificação de Tipos e Build**:
   ```bash
   npx tsc --noEmit
   npm run build
   ```

## Limitações Atuais & Segurança
- Dados de nível dos rios em tempo real aguardam conexão com fontes hidrológicas oficiais (SGB/SACE, ANA, INEA).
- A plataforma **não** emite alertas automáticos de inundação baseados em previsões meteorológicas e **não** substitui a Defesa Civil.




