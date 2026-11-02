# Importação privada INEA — Prompt 11

Nenhuma escrita remota executada. Nenhuma migração ou política alterada.

## Auditoria

192 registros: 171 good, 13 suspect, 8 missing; 8 valores nulos; zero duplicações.
Grade UTC completa de 15 minutos: 2020-01-01T00:00:00Z até 2020-01-02T23:45:00Z (fim exclusivo 2020-01-03).
SHA-256 preservado: `99610f271e6058bc1e9606e04c3bbd3f03cce6e41709822c4a0b74f80f2fb5e1`.
O relatório anterior não informa hash esperado do CSV. Este é o hash calculado nesta etapa, fixado no código; sua aprovação independente é pendente, não uma verificação histórica comprovada.

Cadastro consultado remotamente, somente SELECT:
- Projeto: vebfqmsfojidfkmikjyl
- Estação natividade-rj: a9664126-ce47-42a7-a200-a256e9ab5f65
- INEA: de28da38-e442-40fb-b6aa-11127518dc28
- Vínculo: f7af6b48-0406-4955-b8f1-d64c726ab9c0, código 58934500, primário.

## Inconsistências corrigidas

Python e importador legado mantinham metros em standardized_value. Agora 3.78 m -> 378 cm, sem alterar raw_value. Python também afirmava datum oficial: corrigido para None. O importador legado recalculava suspeição e ignorava silenciosamente linhas de sete colunas; agora preserva classificação numérica auditada e rejeita explicitamente o formato incompatível. O novo importador dedicado lê o CSV auditado completo.
Não existe dbMapping.ts no workspace; existe dbMapping.test.ts, e o mapeamento de estação em hydrologyService.ts já usa cm. Nenhum ajuste no dashboard foi necessário.

## Execução local

Requer Node 24 (ambiente validado). O importador não é rota, não é importado pela aplicação e não participa dos scripts npm. Importar seus módulos não executa rede ou escrita.

Dry-run público, sem segredo:

```powershell
node --env-file='C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\.env.local' 'C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\scripts\inea\import-audit.mjs'
```

Resultado obtido: conteúdo, hash e cadastro conferidos; zero observações anônimas. **INCOMPLETO** para conflitos privados, pois SUPABASE_SECRET_KEY não está configurada. Zero antes de inserir não comprova isolamento de registros inexistentes.

Para leitura administrativa, configure SUPABASE_SECRET_KEY (sb_secret_) e INEA_ADMIN_LOCAL=true no ambiente protegido do terminal. Não usar NEXT_PUBLIC para segredos; não colocar segredo no comando ou em arquivos versionados. Preferir ambiente do terminal a .env.local usado pelo site. O script aceita SUPABASE_URL ou a URL pública já configurada, e exige projeto exato.

Execute novamente o dry-run com essas variáveis. Analise conflitos e as consultas de catálogo em validate.sql antes de autorizar escrita. Não alterar RLS para viabilizar importação.

## Comando real — NÃO executado; somente após autorização expressa

```powershell
node --env-file='C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\.env.local' 'C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\scripts\inea\import-audit.mjs' --write --confirm-project=vebfqmsfojidfkmikjyl --confirm-environment=remote-private '--confirm-file=C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\data\processed\audit_48h_2020.csv' --confirm-count=192 --confirm-sha256=99610f271e6058bc1e9606e04c3bbd3f03cce6e41709822c4a0b74f80f2fb5e1
```

Só registros inexistentes são candidatos. A chamada Supabase upsert usa ignoreDuplicates=true: ON CONFLICT DO NOTHING, nunca atualização. Restrição: station_id,observed_at,provider_id. Conflitos preexistentes são relatados e preservados, inclusive revisados/publicados. Corridas concorrentes são ignoradas pela restrição e contadas. Falha de rede exige nova leitura antes de repetir; pós-verificação não desfaz inserções já confirmadas pelo banco.

Todos os registros novos: official, pending, is_published=false, reference_datum=null. Good não significa validação institucional. A validação posterior compara cada timestamp, valor, unidade, qualidade e estados com o CSV; divergências geram falha sem atualização.

## Validação somente leitura

SQL completo: C:\Users\lukin\Desktop\PLATAFORMA DE MONITORAMENTO HIDROLÓGICO\scripts\inea\validate.sql.
Inclui totais, qualidades, datas, unidades, normalização, cadastro, duplicações, restrições e políticas reais.
Para comparar conteúdo e testar anon sem escrita, usar o comando dry-run acima acrescido de --verify (exige segredo administrativo). O teste faz SELECT administrativo dos 192 registros e SELECT separado com chave publicável, sem sessão; exige zero visíveis ao visitante.

## Testes e pendências

npm run test: 35 testes passaram em 8 arquivos; npm run lint, npx tsc --noEmit e npm run build passaram. Aviso preexistente do Vite sobre futura configuração ESM, não impeditivo.
Testes específicos: metros/cm/nulos, integridade do CSV, preservação de qualidade, idempotência, DO NOTHING, rejeição de publicação/validação e escrita sem confirmação.

Pendências antes da escrita: chave secret protegida; dry-run administrativo; inspeção remota da restrição/RLS; aprovação independente do hash e autorização expressa. O catálogo remoto não foi consultado via SQL nesta etapa. Teste anônimo conclusivo dos 192 registros só é possível após sua existência privada, por --verify. Não processado 2013 nem importado o ano inteiro de 2020.
