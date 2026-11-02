# RELATÓRIO DE PRONTIDÃO E RECONCILIAÇÃO FINAL — FASE 3C / PROMPT 10
## Monitor das Águas — Estação Natividade/RJ (INEA)

**Data de Emissão:** 29 de Outubro de 2026  
**Status de Execução:** Dry-Run Concluído | **Nenhuma gravação remota realizada no Supabase.**  
**Estação:** Natividade (`natividade-rj`)  
**Código Oficial (External Code):** `58934500`  
**Provedor:** INEA (`data_providers.id`)  

---

## 1. Hashes SHA-256 dos Arquivos Originais
- **`Natividade.xlsx`**: `57a7a508c8e7ea456c9613b8f35d94c58f2ee17967c0475ed0ae15e9a5bfa9ed`
- **`InventarioINEA2026.xlsx`**: `11fd513ad4d477380f87047a0f895ba3f1621ad9b9568232e82d47f0ed9df3e8`

---

## 2. Contagens Definitivas (Ano 2020)
Processamento integral da série telemétrica de 2020 (35.136 intervalos de 15 minutos):
- **`good`**: 32.846
- **`suspect`**: 832 (spikes, quedas espúrias como -0.48m e picos altimétricos como 25.87m / 23.26m)
- **`missing`**: 1.458 (lacunas e transmissões ausentes, armazenadas estritamente como `NULL`)
- **`invalid`**: 0
- **`duplicate`**: 0
- **`rejected`**: 0
- **Soma Exata (Categorias Mutuamente Exclusivas):** $32.846 + 832 + 1.458 + 0 = \mathbf{35.136}$.

---

## 3. Reconciliação da Série de 2013
- **Total de linhas no Excel**: 35.036
- **Timestamps distintos na coluna `Data e Hora`**: 365 (uma linha de data por dia, com 96 repetições diárias correspondentes aos blocos de 15 minutos).
- **Conclusão**: A série de 2013 requer desagregação horária/minutual explícita antes de inserção telemétrica, sendo mantida para auditoria histórica.

---

## 4. Classificação dos 192 Horários da Amostra (48h: 2020-01-01T00:00:00Z a 2020-01-03T00:00:00Z)
- **Total de registros**: 192
- **`good`**: 171
- **`suspect`**: 13 (incluindo o valor `23.26 m` em `2020-01-02T22:45:00Z`, classificado prudentemente como `suspect` até validação institucional).
- **`missing`**: 8 (armazenados como `NULL`).
- **Arquivo CSV de Auditoria Gerado**: `data/processed/audit_48h_2020.csv`.

---

## 5. Referencial Hidrométrico
- **Status do Datum Vertical**: **Não Confirmado (`reference_datum = NULL`)**.
- *Justificativa*: As designações genéricas foram eliminadas. Os valores absolutos elevados (ex: 25.87m) indicam possível cota altimétrica absoluta (m.n.m.) do sensor, não compartilhando o mesmo zero hidrométrico da régua municipal (5.03m de transbordo).

---

## 6. Preview do Lote Auditável (Primeiras Observações)
```json
[
  {
    "station_id": "<uuid-natividade>",
    "provider_id": "<uuid-inea>",
    "observed_at": "2020-01-01T00:00:00.000Z",
    "raw_value": 3.78,
    "raw_unit": "m",
    "standardized_value": 378,
    "reference_datum": null,
    "provenance": "official",
    "quality": "good",
    "validation_state": "pending",
    "is_published": false
  }
]
```

---

## 7. Procedimento Seguro para Futura Persistência Privada
1. Execução de transação idempotente via função administrativa.
2. Inserção em lotes (ex: 500 registros por transação).
3. Garantia estrita de `is_published = FALSE`.
4. Nenhuma chave administrativa exposta no frontend.
