# Relatório de Descoberta de Fontes de Dados Hidrológicos (Fase 3B)
**Projeto:** Monitor das Águas — Bacia do Rio Muriaé  
**Data da Verificação:** 29/10/2026  
**Responsável:** Engenharia de Dados Hidrológicos & Arquitetura de Sistemas  

---

## Sumário Executivo
Este documento apresenta a investigação técnica, jurídica e operativa das três principais fontes oficiais de monitoramento hidrometeorológico da bacia do Rio Muriaé: **SGB/SACE**, **ANA (Hidroweb)** e **INEA (RJ)**. O objetivo é estabelecer protocolos seguros e legítimos para a futura ingestão de dados reais, respeitando os termos de uso, restrições de autenticação e padrões de segurança do Supabase.

---

## 1. SGB / SACE (Serviço Geológico do Brasil)
- **Nome:** Sistema de Alerta de Eventos Críticos (SACE) — Bacia do Rio Muriaé.
- **Endereço Oficial:** [https://sace.sgb.gov.br/muriae/](https://sace.sgb.gov.br/muriae/)
- **Tipo de Informação:** Cotas de nível de rios, alertas de inundação e boletins de monitoramento.
- **Estações Disponíveis:** Carangola/MG (`58930000`), Patrocínio do Muriaé/MG (`58920000`).
- **Método de Acesso:** Portal web interativo. Sem API pública REST documentada aberta sem autenticação interna.
- **Autenticação:** Acesso público via portal web; endpoints restritos.
- **Frequência:** Horária em eventos críticos; diária em normalidade.
- **Licença e Atribuição:** SGB / Governo Federal (Atribuição obrigatória).
- **Situação da Integração:** **Disponível para importação manual / consulta referencial**.

---

## 2. ANA (Agência Nacional de Águas e Saneamento Básico)
- **Nome:** Hidroweb / Portal de Hidrologia da ANA.
- **Endereço Oficial:** [https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html](https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html)
- **Tipo de Informação:** Inventário de estações, séries temporais de cotas, vazões e precipitações.
- **Estações Disponíveis:** Carangola, Patrocínio do Muriaé e demais estações da bacia.
- **Método de Acesso:** API REST oficial baseada em Swagger (HidroWeb Service).
- **Autenticação:** Exige cadastro de desenvolvedor e token de acesso (Bearer Token).
- **Licença e Atribuição:** ANA / Governo Federal (CC BY 4.0).
- **Situação da Integração:** **Dependente de credenciais** (Conector preparado para receber token seguro via ambiente, com simulação/dry-run).

---

## 3. INEA (Instituto Estadual do Ambiente — RJ)
- **Nome:** Sistema de Alerta de Cheias do Estado do Rio de Janeiro.
- **Endereço Oficial:** [https://www.inea.rj.gov.br](https://www.inea.rj.gov.br)
- **Tipo de Informação:** Dados hidrometeorológicos do trecho fluminense (Porciúncula, Natividade, Itaperuna, Cardoso Moreira).
- **Método de Acesso:** Relatórios públicos, boletins em PDF e planilhas históricas exportadas.
- **Licença e Atribuição:** INEA / Governo do Estado do Rio de Janeiro.
- **Situação da Integração:** **Disponível para importação manual de arquivos estruturados (CSV/XLSX)** com tratamento de fuso horário.

---

## 4. Conclusão e Diretriz Arquitetural (Fase 3B)
1. **Conector Hidrológico Padronizado:** Implementado em `src/lib/services/hydrologySourcesService.ts` com suporte a modo simulação (*dry-run*), validação de timestamps UTC, conversão para `America/Sao_Paulo` e detecção de duplicatas.
2. **Segurança e Publicação:** Nenhum dado real é publicado automaticamente (`is_published = FALSE`). Leituras anônimas permanecem bloqueadas por RLS.
