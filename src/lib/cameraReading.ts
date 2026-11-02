/**
 * Módulo Experimental de Leitura de Régua por Imagem
 * 
 * IMPORTANTE: Este módulo é EXPERIMENTAL e NÃO produz dados oficiais.
 * Não use para decisões operacionais, alertas ou evacuações.
 * Dados oficiais vêm exclusivamente de estações telemétricas validadas (ANA, SGB, INEA).
 */

import type {
  CameraStation,
  RulerReference,
  CalibrationPoint,
  CameraImageUpload,
  RoiSelection,
  WaterLevelReading,
  CameraReadingStatus,
  WaterLineDetectionMethod,
  CameraReadingSession,
} from '@/types/cameraReading';

export interface ImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
  colorSpace: PredefinedColorSpace;
}

export async function fileToImageData(file: File): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, img.width, img.height);
      resolve({
        width: img.width,
        height: img.height,
        data: imageData.data,
        colorSpace: imageData.colorSpace,
      });
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
}

/**
 * Converte coordenadas da imagem original para coordenadas do ROI
 */
export function imageToRoiCoords(
  imageX: number,
  imageY: number,
  roi: RoiSelection,
  imageWidth: number,
  imageHeight: number
): { x: number; y: number } {
  const roiX = Math.round(roi.x * imageWidth);
  const roiY = Math.round(roi.y * imageHeight);
  return {
    x: imageX - roiX,
    y: imageY - roiY,
  };
}

/**
 * Converte coordenadas do ROI para coordenadas da imagem original
 */
export function roiToImageCoords(
  roiX: number,
  roiY: number,
  roi: RoiSelection,
  imageWidth: number,
  imageHeight: number
): { x: number; y: number } {
  const roiXOffset = Math.round(roi.x * imageWidth);
  const roiYOffset = Math.round(roi.y * imageHeight);
  return {
    x: roiX + roiXOffset,
    y: roiY + roiYOffset,
  };
}

/**
 * Converte coordenadas do canvas de visualização (com escala) para coordenadas da imagem original
 */
export function viewportToImageCoords(
  viewportX: number,
  viewportY: number,
  roi: RoiSelection,
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  const roiWidth = roi.width * imageWidth;
  const roiHeight = roi.height * imageHeight;
  
  const scaleX = roiWidth / viewportWidth;
  const scaleY = roiHeight / viewportHeight;
  
  const roiXOffset = Math.round(roi.x * imageWidth);
  const roiYOffset = Math.round(roi.y * imageHeight);
  
  return {
    x: roiXOffset + viewportX * scaleX,
    y: roiYOffset + viewportY * scaleY,
  };
}

/**
 * Converte coordenadas da imagem original para coordenadas do canvas de visualização
 */
export function imageToViewportCoords(
  imageX: number,
  imageY: number,
  roi: RoiSelection,
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  const roiWidth = roi.width * imageWidth;
  const roiHeight = roi.height * imageHeight;
  
  const scaleX = viewportWidth / roiWidth;
  const scaleY = viewportHeight / roiHeight;
  
  const roiXOffset = Math.round(roi.x * imageWidth);
  const roiYOffset = Math.round(roi.y * imageHeight);
  
  return {
    x: (imageX - roiXOffset) * scaleX,
    y: (imageY - roiYOffset) * scaleY,
  };
}

export function extractRoi(imageData: ImageData, roi: RoiSelection): ImageData {
  const x = Math.round(roi.x * imageData.width);
  const y = Math.round(roi.y * imageData.height);
  const width = Math.round(roi.width * imageData.width);
  const height = Math.round(roi.height * imageData.height);
  
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get canvas context');
  
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = imageData.width;
  tempCanvas.height = imageData.height;
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('Could not get temp canvas context');
  
  tempCtx.putImageData(imageData as unknown as ImageData, 0, 0);
  ctx.drawImage(tempCanvas, x, y, width, height, 0, 0, width, height);
  
  return ctx.getImageData(0, 0, width, height);
}
export function toGrayscale(imageData: ImageData): Float32Array {
  const { width, height, data } = imageData;
  const gray = new Float32Array(width * height);
  
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  
  return gray;
}

export function detectEdges(gray: Float32Array, width: number, height: number): Float32Array {
  const edges = new Float32Array(width * height);
  
  const Gx = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const Gy = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let sumX = 0;
      let sumY = 0;
      
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const idx = (y + ky) * width + (x + kx);
          const kernelIdx = (ky + 1) * 3 + (kx + 1);
          sumX += gray[idx] * Gx[kernelIdx];
          sumY += gray[idx] * Gy[kernelIdx];
        }
      }
      
      edges[y * width + x] = Math.sqrt(sumX * sumX + sumY * sumY);
    }
  }
  
  return edges;
}

export function detectHorizontalLines(
  edges: Float32Array,
  width: number,
  height: number,
  threshold: number = 0.3
): number[] {
  const accumulator = new Float32Array(height);
  
  const maxEdge = Math.max(...edges);
  const normThreshold = threshold * maxEdge;
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (edges[y * width + x] > normThreshold) {
        accumulator[y]++;
      }
    }
  }
  
  const lines: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    if (accumulator[y] > accumulator[y - 1] && accumulator[y] > accumulator[y + 1]) {
      if (accumulator[y] > width * 0.1) {
        lines.push(y);
      }
    }
  }
  
  return lines.sort((a, b) => accumulator[b] - accumulator[a]);
}

export function detectWaterByColor(imageData: ImageData): Float32Array {
  const { width, height, data } = imageData;
  const waterMask = new Float32Array(width * height);
  
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    
    const brightness = (r + g + b) / 3;
    const blueness = b / Math.max(1, (r + g + b) / 3);
    
    if (brightness < 120 && blueness > 1.1) {
      waterMask[i] = 1;
    } else if (brightness < 80) {
      waterMask[i] = 0.5;
    }
  }
  
  return waterMask;
}

export function findWaterLineFromMask(
  waterMask: Float32Array,
  width: number,
  height: number
): { yPositions: number[]; confidence: number } {
  const yPositions: number[] = [];
  let validColumns = 0;
  
  for (let x = 0; x < width; x++) {
    let waterY = -1;
    for (let y = height - 1; y >= 0; y--) {
      if (waterMask[y * width + x] > 0.5) {
        waterY = y;
        break;
      }
    }
    if (waterY >= 0) {
      yPositions.push(waterY);
      validColumns++;
    }
  }
  
  if (validColumns < width * 0.3) {
    return { yPositions: [], confidence: 0 };
  }
  
  const sorted = [...yPositions].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  
  const deviations = yPositions.map(y => Math.abs(y - median));
  const avgDeviation = deviations.reduce((a, b) => a + b, 0) / deviations.length;
  const confidence = Math.max(0, 1 - avgDeviation / (height * 0.1));
  
  return { yPositions, confidence };
}
export function calibrateRuler(
  calibrationPoints: CalibrationPoint[]
): { slope: number; intercept: number; rSquared: number; geometryOk: boolean } | null {
  if (calibrationPoints.length < 2) return null;
  
  const n = calibrationPoints.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0, sumYY = 0;
  
  for (const pt of calibrationPoints) {
    sumX += pt.y;
    sumY += pt.realValueCm;
    sumXY += pt.y * pt.realValueCm;
    sumXX += pt.y * pt.y;
    sumYY += pt.realValueCm * pt.realValueCm;
  }
  
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  
  let ssRes = 0, ssTot = 0;
  const meanY = sumY / n;
  for (const pt of calibrationPoints) {
    const predicted = slope * pt.y + intercept;
    ssRes += (pt.realValueCm - predicted) ** 2;
    ssTot += (pt.realValueCm - meanY) ** 2;
  }
  const rSquared = ssTot > 0 ? 1 - ssRes / ssTot : 0;
  
  const sortedByY = [...calibrationPoints].sort((a, b) => a.y - b.y);
  let monotonic = true;
  for (let i = 1; i < sortedByY.length; i++) {
    if ((sortedByY[i].realValueCm - sortedByY[i-1].realValueCm) * (sortedByY[i].y - sortedByY[i-1].y) > 0) {
      monotonic = false;
      break;
    }
  }
  
  return {
    slope,
    intercept,
    rSquared,
    geometryOk: rSquared > 0.95 && monotonic,
  };
}

export function estimateWaterLevel(
  waterLineY: number,
  calibration: { slope: number; intercept: number }
): number {
  return calibration.slope * waterLineY + calibration.intercept;
}

export function calculateUncertainty(
  detectionConfidence: number,
  calibrationRSquared: number,
  roiHeight: number,
  imageHeight: number
): number {
  const pixelUncertainty = roiHeight * (1 - detectionConfidence) * 0.5;
  const calibrationUncertainty = (1 - calibrationRSquared) * 50;
  const cmPerPixel = roiHeight / imageHeight * 100;
  
  return Math.sqrt(
    (pixelUncertainty * cmPerPixel) ** 2 +
    calibrationUncertainty ** 2
  );
}

export function validateImageForReading(imageData: ImageData): {
  valid: boolean;
  issues: string[];
  qualityScore: number;
} {
  const issues: string[] = [];
  let score = 1.0;
  
  const { width, height, data } = imageData;
  
  if (width < 640 || height < 480) {
    issues.push('Resolução muito baixa (mínimo 640x480)');
    score *= 0.5;
  }
  
  let sum = 0, sumSq = 0;
  for (let i = 0; i < width * height; i++) {
    const gray = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    sum += gray;
    sumSq += gray * gray;
  }
  const mean = sum / (width * height);
  const std = Math.sqrt(sumSq / (width * height) - mean * mean);
  
  if (mean < 30) {
    issues.push('Imagem muito escura');
    score *= 0.3;
  } else if (mean > 220) {
    issues.push('Imagem muito clara/sobre-exposta');
    score *= 0.4;
  }
  
  if (std < 20) {
    issues.push('Baixo contraste');
    score *= 0.5;
  }
  
  const gray = toGrayscale(imageData);
  let laplacianSum = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const lap = 
        -gray[idx] * 4 +
        gray[(y-1) * width + x] +
        gray[(y+1) * width + x] +
        gray[y * width + x - 1] +
        gray[y * width + x + 1];
      laplacianSum += lap * lap;
    }
  }
  const laplacianVar = laplacianSum / ((width - 2) * (height - 2));
  
  if (laplacianVar < 100) {
    issues.push('Imagem possivelmente desfocada');
    score *= 0.6;
  }
  
  return {
    valid: score > 0.3 && issues.length === 0,
    issues,
    qualityScore: score,
  };
}
export async function processCameraImage(
  file: File,
  roi: RoiSelection,
  rulerReference: RulerReference,
  imageDateTime?: string,
  options?: {
    /** Linha d'água manual em coordenadas do viewport (canvas de visualização) */
    manualWaterLineViewportY?: number;
    /** Pontos de calibração manuais em coordenadas do viewport */
    manualCalibrationPoints?: Array<{ viewportX: number; viewportY: number; realValueCm: number; label: string }>;
    /** Nível de referência manual em cm para comparação */
    referenceLevelCm?: number;
    /** Viewport dimensions para conversão de coordenadas */
    viewportWidth?: number;
    viewportHeight?: number;
  }
): Promise<WaterLevelReading> {
  const imageData = await fileToImageData(file);
  const validation = validateImageForReading(imageData);

  if (!validation.valid) {
    return {
      id: crypto.randomUUID(),
      cameraId: rulerReference.cameraId,
      imageId: '',
      roiId: roi.id,
      rulerReferenceId: rulerReference.id,
      waterLineY: null,
      waterLineConfidence: 0,
      detectionMethod: 'edge_detection',
      detectionNotes: `Imagem inválida: ${validation.issues.join(', ')}`,
      estimatedLevelCm: null,
      uncertaintyCm: null,
      status: 'invalid_image',
      qualityFlags: validation.issues,
      processedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
  }

  const roiData = extractRoi(imageData, roi);

  const gray = toGrayscale(roiData);
  const edges = detectEdges(gray, roiData.width, roiData.height);
  const hLines = detectHorizontalLines(edges, roiData.width, roiData.height);
  const waterMask = detectWaterByColor(roiData);
  const { yPositions, confidence: colorConfidence } = findWaterLineFromMask(waterMask, roiData.width, roiData.height);

  let waterLineY: number | null = null;
  let detectionMethod: WaterLineDetectionMethod = 'edge_detection';
  let detectionConfidence = 0;
  let detectionNotes = '';
  
  // Se houver linha d'água manual, use-a (convertida de viewport para coordenadas da imagem)
  if (options?.manualWaterLineViewportY !== undefined && options.viewportWidth && options.viewportHeight) {
    const { y: imageY } = viewportToImageCoords(
      0,
      options.manualWaterLineViewportY,
      roi,
      imageData.width,
      imageData.height,
      options.viewportWidth,
      options.viewportHeight
    );
    waterLineY = imageY - Math.round(roi.y * imageData.height); // Converter para coordenadas do ROI
    detectionMethod = 'manual';
    detectionConfidence = 1.0;
    detectionNotes = 'Linha d\'água marcada manualmente';
  } else if (colorConfidence > 0.5 && yPositions.length > 0) {
    waterLineY = yPositions.reduce((a, b) => a + b, 0) / yPositions.length;
    detectionMethod = 'color_threshold';
    detectionConfidence = colorConfidence;
    detectionNotes = `Detecção por cor (azul/escuro), confiança ${(colorConfidence * 100).toFixed(0)}%`;
  } else if (hLines.length > 0) {
    waterLineY = hLines[0];
    detectionMethod = 'edge_detection';
    detectionConfidence = Math.min(0.7, hLines.length / 10);
    detectionNotes = `Detecção por bordas (${hLines.length} linhas horizontais encontradas)`;
  } else {
    detectionNotes = 'Nenhuma linha d\'água detectada automaticamente';
  }

  // Preparar pontos de calibração: usar manuais se fornecidos, senão os da rulerReference
  let calibrationPoints = rulerReference.calibrationPoints;
  if (options?.manualCalibrationPoints && options.manualCalibrationPoints.length >= 2 && options.viewportWidth && options.viewportHeight) {
    calibrationPoints = options.manualCalibrationPoints.map(pt => {
      const { x: imageX, y: imageY } = viewportToImageCoords(
        pt.viewportX,
        pt.viewportY,
        roi,
        imageData.width,
        imageData.height,
        options.viewportWidth!,
        options.viewportHeight!
      );
      return {
        x: imageX,
        y: imageY - Math.round(roi.y * imageData.height), // Converter para coordenadas do ROI
        label: pt.label,
        realValueCm: pt.realValueCm,
      };
    });
  }

  const calibration = calibrateRuler(calibrationPoints);
  let estimatedLevelCm: number | null = null;
  let uncertaintyCm: number | null = null;
  let status: CameraReadingStatus = 'failed';
  const qualityFlags = [...validation.issues];
  
  if (calibration && calibration.geometryOk && waterLineY !== null) {
    estimatedLevelCm = estimateWaterLevel(waterLineY, calibration);
    uncertaintyCm = calculateUncertainty(
      detectionConfidence,
      calibration.rSquared,
      roiData.height,
      imageData.height
    );
    status = detectionConfidence > 0.6 && calibration.rSquared > 0.95 ? 'completed' : 'uncertain';
    
    if (status === 'uncertain') {
      qualityFlags.push('Leitura incerta: baixa confiança ou calibração imperfeita');
    }
  } else if (waterLineY !== null) {
    qualityFlags.push('Calibração geometricamente inconsistente ou insuficiente');
    status = 'uncertain';
  } else {
    qualityFlags.push('Linha d\'água não detectada');
    status = 'failed';
  }
  
  // Calcular diferença em relação à leitura de referência manual
  let differenceFromReferenceCm: number | null = null;
  if (options?.referenceLevelCm !== undefined && estimatedLevelCm !== null) {
    differenceFromReferenceCm = estimatedLevelCm - options.referenceLevelCm;
  }

  return {
    id: crypto.randomUUID(),
    cameraId: rulerReference.cameraId,
    imageId: '',
    roiId: roi.id,
    rulerReferenceId: rulerReference.id,
    waterLineY,
    waterLineConfidence: detectionConfidence,
    detectionMethod,
    detectionNotes,
    estimatedLevelCm,
    uncertaintyCm,
    referenceLevelCm: options?.referenceLevelCm ?? null,
    referenceSource: options?.referenceLevelCm !== undefined ? 'manual' : undefined,
    differenceFromReferenceCm,
    status,
    qualityFlags,
    imageDateTime,
    processedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
}

export { CAMERA_READING_DISCLAIMER } from '@/types/cameraReading';