## Atualização — Prompt 13

O relatório existente foi aprimorado, sem alterar o gerador de consultas ou registros remotos. Regenerar pelo mesmo comando abaixo; HTMLs anteriores são snapshots e não se atualizam automaticamente.

- Modo padrão A: escala apenas good, margem 8% da amplitude (mínimo 1 cm). Suspeitos fora da escala são contados e aparecem como triângulos nos limites; toque/foco mostra valor original. Sem good no intervalo, escala numérica fica indisponível e recomenda-se auditoria.
- Modo B: amplitude completa, incluindo suspeitos. Mínimos/máximos e contagens por classificação são exibidos em ambos os modos.
- Fuso selecionável Brasília (padrão, America/Sao_Paulo) ou UTC por Intl.DateTimeFormat, inclusive regras históricas. Valores UTC não mudam. O início da série aparece como 31/12/2019 21:00 em Brasília, embora a janela original seja janeiro/2020 UTC.
- Janelas 1h/6h/24h/48h, controles de intervalo personalizados e restauração. Tabela vinculada inclui delta somente entre good consecutivos.
- Taxas em cm/h calculadas de pares good separados por exatamente 15 minutos, nunca atravessando suspect/missing/saltos. Maior descida tem sinal negativo. Ausência de pares é indicada, não tratada como estabilidade.
- Cobertura com medição = (good + suspect)/intervalos esperados; cobertura good é mostrada separadamente. A duração inclui o último intervalo de 15 minutos, com fim exclusivo. Lacunas contabilizam observações missing, não episódios agregados.
- Legenda permaneceu explícita, sem ocultação por qualidade, para evitar mascarar problemas de auditoria. Tooltip responde a toque, mouse e foco; tabela oferece alternativa para pontos muito próximos.

Novos arquivos de lógica pura e testes: report-math.mjs e report-math.test.mjs na pasta administrativa. Nenhuma biblioteca adicional. 43 testes aprovados; lint, TypeScript e build aprovados. Testes incluem execução do JavaScript do relatório em DOM mínimo para troca de modo, fuso, janela e restauração, além de escala, extremos, taxas e integridade.

Limitações: nenhuma captura/inspeção visual em navegador real nesta execução. Não foram realizadas consultas remotas nem regeneração do HTML real nesta etapa; a credencial administrativa não estava no ambiente do processo. O arquivo já gerado pelo usuário permanece intacto. Valores good isolados elevados ainda participam da escala A: não são reclassificados ou excluídos para melhorar aparência.

---


# Visualização administrativa local — Prompt 12

## Estado da entrega

Gerador implementado e testes aprovados. A execução real foi tentada, mas bloqueada porque este processo não possui SUPABASE_SECRET_KEY nem INEA_ADMIN_LOCAL. Apenas variáveis públicas estão disponíveis no arquivo .env.local. Nenhuma consulta anônima foi usada como alternativa; nenhum relatório real foi gerado e nenhuma medição foi alterada. A confirmação da importação foi fornecida pelo usuário, não reconfirmada administrativamente nesta execução.

## Gerar e abrir

Requer Node 24 e dependências já instaladas. Disponibilizar SUPABASE_SECRET_KEY (sb_secret_) em ambiente protegido do terminal, sem registrar o valor em comando, histórico, Git ou NEXT_PUBLIC. Configurar INEA_ADMIN_LOCAL=true. A URL deve ser https://vebfqmsfojidfkmikjyl.supabase.co (SUPABASE_URL ou variável pública existente).

```powershell
$env:INEA_ADMIN_LOCAL = 'true'
node --env-file='C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\.env.local' 'C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\scripts\inea\generate-report.mjs'
```

O programa imprime o caminho completo somente após consulta e validação dos 192 registros. Destino fixo fora do workspace:

C:\Users\lukin\MonitorDasAguas-Privado\natividade-2020-<timestamp>.private.html

Abrir o arquivo impresso com duplo clique no Explorador de Arquivos, ou abrir o arquivo local pelo navegador. Não é necessário iniciar o Next.js nem servidor HTTP. O arquivo contém CSS, SVG, JavaScript e dados permitidos; não carrega CDN, fonte externa ou endpoint.

## Visualização implementada

Cabeçalho administrativo, estação Natividade/RJ / Rio Carangola / código 58934500 / INEA, cartões 192/171/13/8, aviso de série histórica, datum não confirmado e validação pendente. Gráfico em centímetros com tempo UTC, escala vertical ajustada ao intervalo, controles de início/fim e restauração de 48h. Linha verde-azulada apenas entre good consecutivos; suspect em losangos âmbar isolados; missing como faixas cinza sem valor. Foco, toque ou mouse exibem detalhes. Tabela acessível com valores e classificação. Faixa inferior mostra distribuição das 192 classificações. Contagens de pares em subida/descida/estáveis e maior delta absoluto somente entre good consecutivos de 15 minutos; sem extrapolação.

SVG nativo foi escolhido para o documento independente, evitando bundle React/Recharts e dependências externas. Os gráficos Recharts existentes do site permanecem intocados. O JavaScript é local e não possui chamadas de rede. Não houve inspeção visual em navegador real nesta sessão; o HTML real depende da credencial administrativa ausente.

## Segurança

Consulta explícita somente de colunas hidrológicas necessárias, sem metadata ou equipamentos. Cliente administrativo não persiste sessão e transporte recusa métodos diferentes de GET/HEAD. A consulta não utiliza chave publicável. Não há INSERT, UPDATE, alteração RLS ou publicação neste fluxo. Módulos não executam consultas ao serem importados.

O gerador rejeita divergências de quantidade, grade temporal, qualidade, unidade, conversão, datum, origem, validação e publicação. Não usa CSV como substituto para o banco. A serialização contém apenas time/value/quality; nenhum UUID ou segredo. CSP bloqueia conexões de rede. Saída fixa no diretório pessoal, com checagem de caminho real fora do workspace e criação exclusiva de arquivo. *.private.html está ignorado pelo Git como defesa para cópias acidentais.

No Windows, mode 0600/0700 não substitui ACL: restringir a pasta ao usuário administrativo e evitar pastas sincronizadas, compartilhamento e cópias públicas. O HTML não é criptografado; quem acessar o arquivo poderá ler as medições. Não movê-lo para public/, hospedagem ou anexos não autorizados.

## Validação executada

- npm run test: 39 testes em 9 arquivos aprovados.
- npm run lint: aprovado.
- npx tsc --noEmit: aprovado.
- npm run build: aprovado; mesmas rotas públicas anteriores.
- node --check: três módulos novos verificados.
- Testes do relatório usam fixtures sintéticas em memória; sem gravação HTML ou consultas remotas durante testes/build.
- Geração real: bloqueada por ausência de credencial administrativa; nenhuma captura de gráfico real disponível.

## Limitações e futuro público

Apenas 48h de 2020, não situação atual. O rótulo good não equivale a validação institucional. Treze leituras suspeitas e oito lacunas, sem interpolação ou correção artificial. Datum desconhecido impede comparação responsável com cotas de transbordo. Não há previsão de inundação.

Para versão pública futura: validação institucional, confirmação do referencial, política de publicação explícita por observação, consulta pública sob RLS apenas de dados aprovados/publicados, distinção visual entre série histórica e monitoramento atual, testes anônimos de não exposição e manutenção das lacunas e classificações. Não reutilizar o HTML privado como artefato público.
