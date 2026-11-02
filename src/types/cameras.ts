export type CameraAvailability = 'online' | 'external_link' | 'unavailable' | 'maintenance';

export interface CameraStation {
  id: string;
  slug: string;
  name: string;
  municipality: string;
  state: string;
  river?: string;
  officialUrl: string;
  embedUrl?: string;
  institution: string;
  verificationSource: string;
  verificationDate: string;
  status: CameraAvailability;
  observations: string;
}

export const CAMERAS_CATALOG: CameraStation[] = [
  {
    id: 'carangola-sebastiao-frossard',
    slug: 'carangola-sebastiao-frossard',
    name: 'Rua Sebastião Frossard',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    institution: 'Defesa Civil de Carangola',
    verificationSource: 'Portal Defesa Civil Carangola',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Ponto de monitoramento oficial referenciado no portal da Defesa Civil.',
  },
  {
    id: 'carangola-supermercado-marinho',
    slug: 'carangola-supermercado-marinho',
    name: 'Ponte Supermercado Marinho',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    institution: 'Defesa Civil de Carangola',
    verificationSource: 'Portal Defesa Civil Carangola',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Monitoramento visual urbano junto à ponte.',
  },
  {
    id: 'carangola-uemg',
    slug: 'carangola-uemg',
    name: 'UEMG Carangola',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    institution: 'Defesa Civil de Carangola',
    verificationSource: 'Portal Defesa Civil Carangola',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Ponto universitário de referência hydrometeorológica.',
  },
  {
    id: 'orizania-carangola',
    slug: 'orizania-carangola',
    name: 'Orizânia — Rio Carangola',
    municipality: 'Orizânia',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    institution: 'Defesa Civil / Município de Orizânia',
    verificationSource: 'Portal Defesa Civil Carangola',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Estação a montante na bacia do Rio Carangola.',
  },
  {
    id: 'divino-ponte-posto',
    slug: 'divino-ponte-posto',
    name: 'Divino — Ponte Posto',
    municipality: 'Divino',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://desacivil.uniprevdivino.mg.gov.br/site/',
    institution: 'Defesa Civil de Divino / Uniprev',
    verificationSource: 'Portal Defesa Civil Divino',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Ponto de observação na área urbana de Divino.',
  },
  {
    id: 'divino-ponte-centro',
    slug: 'divino-ponte-centro',
    name: 'Divino — Ponte Centro',
    municipality: 'Divino',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://desacivil.uniprevdivino.mg.gov.br/site/',
    institution: 'Defesa Civil de Divino / Uniprev',
    verificationSource: 'Portal Defesa Civil Divino',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Monitoramento central de travessia.',
  },
  {
    id: 'divino-ponte-gruta',
    slug: 'divino-ponte-gruta',
    name: 'Divino — Ponte Gruta',
    municipality: 'Divino',
    state: 'MG',
    river: 'Rio Carangola',
    officialUrl: 'https://desacivil.uniprevdivino.mg.gov.br/site/',
    institution: 'Defesa Civil de Divino / Uniprev',
    verificationSource: 'Portal Defesa Civil Divino',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Ponto estratégico de monitoramento em Divino.',
  },
  {
    id: 'porciuncula-beco-hospital',
    slug: 'porciuncula-beco-hospital',
    name: 'Porciúncula — Beco do Hospital',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    officialUrl: 'https://www.porciuncula.rj.gov.br/',
    institution: 'Prefeitura de Porciúncula',
    verificationSource: 'Notícias da Prefeitura Municipal',
    verificationDate: '2026-10-29',
    status: 'external_link',
    observations: 'Área prioritária de monitoramento de cheias em Porciúncula.',
  },
];
