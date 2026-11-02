export type CameraReadingStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'invalid_image' | 'uncertain';

export type WaterLineDetectionMethod = 'edge_detection' | 'color_threshold' | 'template_matching' | 'manual';

export interface CameraStation {
  id: string;
  name: string;
  municipality: string;
  state: string;
  river: string;
  latitude: number;
  longitude: number;
  officialUrl: string;
  institution: string;
  verificationSource: string;
  verificationDate: string;
  status: 'online' | 'external_link' | 'unavailable' | 'maintenance';
  observations: string;
  rulerReference?: RulerReference;
  youtubeVideoId?: string;
}

export interface RulerReference {
  id: string;
  cameraId: string;
  calibrationPoints: CalibrationPoint[];
  realWorldValues: number[];
  imageWidth: number;
  imageHeight: number;
  geometryVerified: boolean;
  verificationNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalibrationPoint {
  x: number;
  y: number;
  label: string;
  realValueCm: number;
  viewportX?: number;
  viewportY?: number;
  createdAt?: string;
}

export interface CameraImageUpload {
  id: string;
  cameraId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  uploadedBy: string;
  imageWidth: number;
  imageHeight: number;
  exifData?: {
    dateTimeOriginal?: string;
    make?: string;
    model?: string;
  };
}

export interface RoiSelection {
  id: string;
  imageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  polygon?: { x: number; y: number }[];
  createdAt: string;
}

export interface WaterLevelReading {
  id: string;
  cameraId: string;
  imageId: string;
  roiId: string;
  rulerReferenceId: string;
  waterLineY: number | null;
  waterLineConfidence: number;
  detectionMethod: WaterLineDetectionMethod;
  detectionNotes: string;
  estimatedLevelCm: number | null;
  uncertaintyCm: number | null;
  referenceLevelCm?: number | null;
  referenceSource?: string;
  differenceFromReferenceCm?: number | null;
  status: CameraReadingStatus;
  qualityFlags: string[];
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  manualOverrideCm?: number | null;
  imageDateTime?: string;
  processedAt: string;
  createdAt: string;
}

export interface CameraReadingSession {
  id: string;
  cameraId: string;
  imageId: string;
  roiId?: string;
  rulerReferenceId?: string;
  currentStep: 'upload' | 'roi' | 'calibration' | 'detection' | 'review';
  stepsCompleted: string[];
  reading?: WaterLevelReading;
  createdAt: string;
  updatedAt: string;
}

export const CAMERA_READING_DISCLAIMER = {
  title: 'Módulo Experimental de Leitura de Régua por Imagem',
  warnings: [
    'ESTE MÓDULO É EXPERIMENTAL E NÃO PRODUZ DADOS OFICIAIS.',
    'Leituras automáticas dependem de qualidade da imagem, perspectiva, iluminação e calibração.',
    'Resultados podem conter erros significativos. Sempre validar manualmente.',
    'Não use para decisões operacionais, alertas ou evacuações.',
    'Dados oficiais de nível vêm exclusivamente de estações telemétricas validadas (ANA, SGB, INEA).',
  ],
  limitations: [
    'Perspectiva oblíqua distorce medições lineares.',
    'Reflexos, espuma, vegetação e sombras interferem na detecção da linha d\'água.',
    'Régua deve estar visível, legível e perpendicular ao eixo óptico idealmente.',
    'Calibração manual com ≥2 pontos conhecidos é obrigatória.',
    'Geometria da câmera (distância, ângulo, altura) afeta precisão.',
    'Imagens antigas, noturnas, turvas ou com régua obstruída são rejeitadas automaticamente.',
  ],
  usagePolicy: [
    'Apenas upload administrativo de imagens para teste.',
    'Nenhuma coleta automática de transmissões ao vivo.',
    'Não armazenamento contínuo de frames de vídeo.',
    'Processamento restrito à área da régua (ROI).',
    'Dados pessoais incidentais nas imagens não são processados.',
  ],
};
