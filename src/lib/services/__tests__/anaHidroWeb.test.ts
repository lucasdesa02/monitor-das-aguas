/** Testes para o conector ANA HidroWebService.
 * Usam exemplos documentados no Manual Oficial ANA (20/02/2026).
 * NÃO fazem chamadas reais à API — apenas validam parsing/transformação.
 */

import { describe, it, expect } from 'vitest';
import { 
  normalizeWaterLevelData, 
  getAnaStationCode, 
  getValidStationSlugs,
  getRangeInterval
} from '../anaHidroWeb';

// Exemplo de resposta RAW documentada no Manual ANA
const MANUAL_EXAMPLE_RAW = [
  {
    "Chuva_Adotada": "0.00",
    "Chuva_Adotada_Status": "0",
    "Cota_Adotada": "781.00",
    "Cota_Adotada_Status": "0",
    "Data_Atualizacao": "2024-01-02 00:28:03.307",
    "Data_Hora_Medicao": "2024-01-01 23:00:00.0",
    "Vazao_Adotada": "13225.42",
    "Vazao_Adotada_Status": "0",
    "codigoestacao": "15400000"
  },
  {
    "Chuva_Adotada": "0.00",
    "Chuva_Adotada_Status": "0",
    "Cota_Adotada": "781.00",
    "Cota_Adotada_Status": "0",
    "Data_Atualizacao": "2024-01-02 00:28:03.317",
    "Data_Hora_Medicao": "2024-01-01 23:15:00.0",
    "Vazao_Adotada": "13225.42",
    "Vazao_Adotada_Status": "0",
    "codigoestacao": "15400000"
  },
  {
    "Chuva_Adotada": "5.20",
    "Chuva_Adotada_Status": "1",
    "Cota_Adotada": "782.50",
    "Cota_Adotada_Status": "1",
    "Data_Atualizacao": "2024-01-02 00:30:00.000",
    "Data_Hora_Medicao": "2024-01-01 23:30:00.0",
    "Vazao_Adotada": "13500.00",
    "Vazao_Adotada_Status": "1",
    "codigoestacao": "15400000"
  },
  {
    "Chuva_Adotada": "10.00",
    "Chuva_Adotada_Status": "2",
    "Cota_Adotada": "785.00",
    "Cota_Adotada_Status": "2",
    "Data_Atualizacao": "2024-01-02 00:35:00.000",
    "Data_Hora_Medicao": "2024-01-01 23:45:00.0",
    "Vazao_Adotada": "14000.00",
    "Vazao_Adotada_Status": "2",
    "codigoestacao": "15400000"
  },
];

describe('ANA HidroWebService Connector', () => {
  describe('normalizeWaterLevelData', () => {
    it('deve converter Cota_Adotada (cm) preservando valor original', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      expect(result[0].valueCm).toBe(781.00);
      expect(result[1].valueCm).toBe(781.00);
      expect(result[2].valueCm).toBe(782.50);
      expect(result[3].valueCm).toBe(785.00);
    });

    it('não deve multiplicar Cota_Adotada por 100 (já vem em cm)', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      expect(result[0].valueCm).toBeLessThan(10000);
      expect(result[0].valueCm).toBeGreaterThan(100);
    });

    it('deve mapear Cota_Adotada_Status: 0=good, 1=suspect, 2=bad', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      expect(result[0].quality).toBe('good');
      expect(result[1].quality).toBe('good');
      expect(result[2].quality).toBe('suspect');
      expect(result[3].quality).toBe('bad');
    });

    it('deve preservar Data_Hora_Medicao como observedAt (BRT → UTC)', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      // 2024-01-01 23:00:00 BRT = 2024-01-02 02:00:00 UTC
      expect(result[0].observedAt).toBe('2024-01-02T02:00:00.000Z');
      // 2024-01-01 23:15:00 BRT = 2024-01-02 02:15:00 UTC
      expect(result[1].observedAt).toBe('2024-01-02T02:15:00.000Z');
    });

    it('deve preservar Data_Atualizacao como updatedAt (BRT → UTC)', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      // 2024-01-02 00:28:03.307 BRT = 2024-01-02 03:28:03.307 UTC
      expect(result[0].updatedAt).toBe('2024-01-02T03:28:03.307Z');
      // 2024-01-02 00:28:03.317 BRT = 2024-01-02 03:28:03.317 UTC
      expect(result[1].updatedAt).toBe('2024-01-02T03:28:03.317Z');
    });

    it('deve diferenciar observedAt de updatedAt', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      expect(result[0].observedAt).not.toBe(result[0].updatedAt);
      expect(new Date(result[0].observedAt).getTime()).toBeLessThan(new Date(result[0].updatedAt).getTime());
    });

    it('deve filtrar itens sem Cota_Adotada', () => {
      const withMissing = [
        ...MANUAL_EXAMPLE_RAW,
        { ...MANUAL_EXAMPLE_RAW[0], Cota_Adotada: null },
        { ...MANUAL_EXAMPLE_RAW[0], Cota_Adotada: '' },
        { ...MANUAL_EXAMPLE_RAW[0], Cota_Adotada: undefined },
      ];
      const result = normalizeWaterLevelData(withMissing as typeof MANUAL_EXAMPLE_RAW);
      expect(result.length).toBe(4);
    });

    it('deve incluir codigoestacao como stationCode string', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      expect(result[0].stationCode).toBe('15400000');
      expect(typeof result[0].stationCode).toBe('string');
    });

    it('deve definir provenance como official', () => {
      const result = normalizeWaterLevelData(MANUAL_EXAMPLE_RAW);
      expect(result[0].provenance).toBe('official');
    });
  });

  describe('getAnaStationCode', () => {
    it('deve retornar código ANA para slugs válidos', () => {
      expect(getAnaStationCode('natividade-rj')).toBe(58934500);
      expect(getAnaStationCode('porciuncula-rj')).toBe(58934000);
      expect(getAnaStationCode('carangola-mg')).toBe(58930000);
      expect(getAnaStationCode('itaperuna-rj')).toBe(58940000);
      expect(getAnaStationCode('patrocinio-do-muriae-mg')).toBe(58920000);
      expect(getAnaStationCode('cardoso-moreira-rj')).toBe(58960000);
    });

    it('deve retornar null para slug inválido', () => {
      expect(getAnaStationCode('invalido')).toBeNull();
    });
  });

  describe('getValidStationSlugs', () => {
    it('deve retornar os 6 slugs prioritários', () => {
      const slugs = getValidStationSlugs();
      expect(slugs).toHaveLength(6);
      expect(slugs).toContain('natividade-rj');
      expect(slugs).toContain('porciuncula-rj');
      expect(slugs).toContain('carangola-mg');
    });
  });

  describe('getRangeInterval', () => {
    it('deve mapear dias para enum correto', () => {
      expect(getRangeInterval(1)).toBe('HORA_24');
      expect(getRangeInterval(2)).toBe('DIAS_2');
      expect(getRangeInterval(7)).toBe('DIAS_7');
      expect(getRangeInterval(14)).toBe('DIAS_14');
      expect(getRangeInterval(21)).toBe('DIAS_21');
      expect(getRangeInterval(30)).toBe('DIAS_30');
    });
  });
});