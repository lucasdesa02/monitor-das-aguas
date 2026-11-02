import { NextResponse } from 'next/server';
import type { CameraStation } from '@/types/cameraReading';

// Mock camera stations based on Porciúncula and other verified sources
const CAMERA_STATIONS: CameraStation[] = [
  {
    id: 'porciuncula-rj-leila-daniel',
    name: 'Rua Leila Daniel de Castro - Passarela da Ilha',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    latitude: -21.0293,
    longitude: -41.8267,
    officialUrl: 'https://www.porciuncula.rj.gov.br/',
    institution: 'Prefeitura Municipal de Porciúncula - Defesa Civil',
    verificationSource: 'https://www.porciuncula.rj.gov.br/noticias/monitoramento-do-rio-carangola-e-prioridade-na-atual-administracao',
    verificationDate: '2025-01-09',
    status: 'external_link',
    observations: 'Câmera monitorando régua na Rua Leila Daniel de Castro, próximo à passarela da ilha. Acesso via link oficial da prefeitura.',
    rulerReference: {
      id: 'ruler-porciuncula-leila',
      cameraId: 'porciuncula-rj-leila-daniel',
      calibrationPoints: [
        { x: 0.5, y: 0.2, label: '300cm', realValueCm: 300 },
        { x: 0.5, y: 0.5, label: '200cm', realValueCm: 200 },
        { x: 0.5, y: 0.8, label: '100cm', realValueCm: 100 },
      ],
      realWorldValues: [300, 200, 100],
      imageWidth: 1920,
      imageHeight: 1080,
      geometryVerified: false,
      verificationNotes: 'Calibração preliminar baseada em foto de referência. Necessita validação in loco.',
      createdAt: '2025-01-09T00:00:00Z',
      updatedAt: '2025-01-09T00:00:00Z',
    },
  },
  {
    id: 'porciuncula-rj-dona-maura',
    name: 'Rua Dona Maura Tannus - Esquina com Rua Felicíssimo de Carvalho',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    latitude: -21.0312,
    longitude: -41.8289,
    officialUrl: 'https://www.porciuncula.rj.gov.br/',
    institution: 'Prefeitura Municipal de Porciúncula - Defesa Civil',
    verificationSource: 'https://www.porciuncula.rj.gov.br/noticias/monitoramento-do-rio-carangola-e-prioridade-na-atual-administracao',
    verificationDate: '2025-01-09',
    status: 'external_link',
    observations: 'Câmera monitorando régua na Rua Dona Maura Tannus, esquina com a Rua Felicíssimo de Carvalho.',
    rulerReference: {
      id: 'ruler-porciuncula-maura',
      cameraId: 'porciuncula-rj-dona-maura',
      calibrationPoints: [
        { x: 0.5, y: 0.2, label: '300cm', realValueCm: 300 },
        { x: 0.5, y: 0.5, label: '200cm', realValueCm: 200 },
        { x: 0.5, y: 0.8, label: '100cm', realValueCm: 100 },
      ],
      realWorldValues: [300, 200, 100],
      imageWidth: 1920,
      imageHeight: 1080,
      geometryVerified: false,
      verificationNotes: 'Calibração preliminar baseada em foto de referência. Necessita validação in loco.',
      createdAt: '2025-01-09T00:00:00Z',
      updatedAt: '2025-01-09T00:00:00Z',
    },
  },
  {
    id: 'porciuncula-rj-sebastiao-rodrigues',
    name: 'Rua Sebastião Rodrigues França - Beco do Hospital',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    latitude: -21.0278,
    longitude: -41.8245,
    officialUrl: 'https://www.porciuncula.rj.gov.br/',
    institution: 'Prefeitura Municipal de Porciúncula - Defesa Civil',
    verificationSource: 'https://www.porciuncula.rj.gov.br/noticias/monitoramento-do-rio-carangola-e-prioridade-na-atual-administracao',
    verificationDate: '2025-01-09',
    status: 'external_link',
    observations: 'Câmera monitorando régua na Rua Sebastião Rodrigues França, no Beco do Hospital. Funcionamento em breve.',
    rulerReference: {
      id: 'ruler-porciuncula-sebastiao',
      cameraId: 'porciuncula-rj-sebastiao-rodrigues',
      calibrationPoints: [
        { x: 0.5, y: 0.2, label: '300cm', realValueCm: 300 },
        { x: 0.5, y: 0.5, label: '200cm', realValueCm: 200 },
        { x: 0.5, y: 0.8, label: '100cm', realValueCm: 100 },
      ],
      realWorldValues: [300, 200, 100],
      imageWidth: 1920,
      imageHeight: 1080,
      geometryVerified: false,
      verificationNotes: 'Calibração preliminar baseada em foto de referência. Necessita validação in loco.',
      createdAt: '2025-01-09T00:00:00Z',
      updatedAt: '2025-01-09T00:00:00Z',
    },
  },
  // YouTube camera candidates - require manual verification
  {
    id: 'porciuncula-rj-beco-hospital-yt',
    name: 'Porciúncula/RJ — Beco do Hospital (YouTube)',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    latitude: -21.0278,
    longitude: -41.8245,
    officialUrl: 'https://www.youtube.com/watch?v=rSTOrOgGD8k',
    institution: 'YouTube (transmissão de terceiros)',
    verificationSource: 'URL do YouTube fornecida pelo usuário',
    verificationDate: new Date().toISOString().split('T')[0],
    status: 'external_link',
    observations: 'CÂMERA CANDIDATA: Transmissão do YouTube "Porciúncula/RJ - Beco do Hospital". Título, canal, município, disponibilidade e visibilidade da régua NÃO FORAM VERIFICADOS. Necessita validação manual antes de uso. Não afirmar que está ao vivo sem confirmação. Prioridade de monitoramento de cheias.',
    youtubeVideoId: 'rSTOrOgGD8k',
  },
  {
    id: 'divino-mg-regua-ponte-yt',
    name: 'Divino/MG — Régua da ponte (YouTube)',
    municipality: 'Divino',
    state: 'MG',
    river: 'Rio Carangola',
    latitude: -20.3436,
    longitude: -42.1686,
    officialUrl: 'https://www.youtube.com/watch?v=ibx-7PWP7e0',
    institution: 'YouTube (transmissão de terceiros)',
    verificationSource: 'URL do YouTube fornecida pelo usuário',
    verificationDate: new Date().toISOString().split('T')[0],
    status: 'external_link',
    observations: 'CÂMERA CANDIDATA: Transmissão do YouTube "Divino/MG - Régua da ponte". Título, canal, município, disponibilidade e visibilidade da régua NÃO FORAM VERIFICADOS. Necessita validação manual antes de uso. Não afirmar que está ao vivo sem confirmação.',
    youtubeVideoId: 'ibx-7PWP7e0',
  },
  {
    id: 'orizania-mg-carangola-yt',
    name: 'Orizânia/MG — Rio Carangola (YouTube)',
    municipality: 'Orizânia',
    state: 'MG',
    river: 'Rio Carangola',
    latitude: -20.2611,
    longitude: -42.0433,
    officialUrl: 'https://www.youtube.com/watch?v=6h-4st5uyRg',
    institution: 'YouTube (transmissão de terceiros)',
    verificationSource: 'URL do YouTube fornecida pelo usuário',
    verificationDate: new Date().toISOString().split('T')[0],
    status: 'external_link',
    observations: 'CÂMERA CANDIDATA: Transmissão do YouTube "Orizânia/MG - Rio Carangola". Título, canal, município, disponibilidade e visibilidade da régua NÃO FORAM VERIFICADOS. Necessita validação manual antes de uso. Não afirmar que está ao vivo sem confirmação. Candidata inicial para detecção da linha d\'água.',
    youtubeVideoId: '6h-4st5uyRg',
  },
];

export async function GET() {
  return NextResponse.json({
    cameras: CAMERA_STATIONS,
    disclaimer: {
      title: 'Módulo Experimental de Monitoramento por Câmera',
      warnings: [
        'ESTE MÓDULO É EXPERIMENTAL E NÃO PRODUZ DADOS OFICIAIS.',
        'Câmeras listadas são links para fontes oficiais externas (prefeituras, defesas civis).',
        'Não há coleta automática de streams de vídeo ou imagens.',
        'Leituras de régua por imagem são experimentais e não substituem estações telemétricas.',
      ],
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action } = body;
    
    if (action === 'process_reading') {
      // This would be called from the client-side with file data
      // For now, return a placeholder response
      return NextResponse.json({
        success: false,
        error: 'Processamento de imagem deve ser feito no cliente (navegador) usando cameraReading.ts',
      }, { status: 400 });
    }
    
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}