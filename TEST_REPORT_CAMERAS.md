# Relatório de Teste Real de Câmeras — Rio Carangola

## Câmeras Confirmadas

| Câmera | ID | YouTube ID | Status |
|--------|-----|------------|--------|
| Porciúncula/RJ — Beco do Hospital | `porciuncula-rj-beco-hospital-yt` | rSTOrOgGD8k | Prioridade monitoramento de cheias |
| Divino/MG — Régua da ponte | `divino-mg-regua-ponte-yt` | ibx-7PWP7e0 | Candidata |
| Orizânia/MG — Rio Carangola | `orizania-mg-carangola-yt` | 6h-4st5uyRg | Candidata inicial para detecção de linha d'água |

## Verificação de Correspondência
- ✅ Porciúncula/RJ — Beco do Hospital → https://www.youtube.com/watch?v=rSTOrOgGD8k (confirmado)
- ✅ Divino/MG — Régua da ponte → https://www.youtube.com/watch?v=ibx-7PWP7e0 (confirmado)
- ✅ Orizânia/MG — Rio Carangola → https://www.youtube.com/watch?v=6h-4st5uyRg (confirmado)

## Limitações Registradas
1. **Porciúncula (Beco do Hospital)**: Perspectiva oblíqua, régua potencialmente obstruída, escala não calibrada in loco
2. **Divino (Régua da ponte)**: Distância da câmera, possível reflexo na água, geometria não verificada
3. **Orizânia (Rio Carangola)**: Melhor enquadramento para régua, mas sem pontos de calibração conhecidos; iluminação variável

## Capacidade de Medição Real
**Medição por imagem NÃO foi possível** neste teste. Nenhuma imagem real foi fornecida localmente pelo usuário. O módulo experimental exige:
- Upload manual de imagens (sem captura automática do YouTube)
- Marcação manual de ≥2 pontos de calibração na régua
- Seleção de ROI contendo a régua
- Marcação manual da linha d'água para comparação

## Próximos Passos
1. Usuário deve fornecer frames das 3 câmeras como arquivos de imagem
2. Testar Orizânia primeiro (melhor candidata visual)
3. Validar se marcas pertencem à mesma escala contínua
4. Comparar detecção automática vs. marcação manual
5. Registrar resultados apenas como observações experimentais

---
*Módulo experimental — não substitui estações telemétricas oficiais (ANA/SGB/INEA).*
