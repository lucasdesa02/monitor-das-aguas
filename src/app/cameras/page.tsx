'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react'; // useState usado em CameraCard
import { ExternalLink, RefreshCw, WifiOff, Wifi, Video } from 'lucide-react';

// ---------------------------------------------------------------------------
// Dados das câmeras
// ---------------------------------------------------------------------------

type CameraStatus = 'unknown' | 'live' | 'offline' | 'checking';

interface Camera {
  id: string;
  name: string;
  municipality: string;
  state: string;
  river: string;
  institution: string;
  videoId: string;          // último ID conhecido
  sourceUrl: string;        // página com os iframes — usada para re-extrair
  officialUrl: string;
  embedIndex?: number;      // qual iframe usar (0 = primeiro) se houver vários na fonte
}

const CAMERAS: Camera[] = [
  // Porciúncula/RJ — Defesa Civil
  {
    id: 'porciuncula-beco-hospital',
    name: 'Réguas de Medição — Beco do Hospital',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    institution: 'Defesa Civil de Porciúncula/RJ',
    videoId: 'Vu0iRIhoqdo',
    sourceUrl: 'https://www.youtube.com/@DefesaCivilPorci%C3%BAnculaRJ',
    officialUrl: 'https://www.youtube.com/@DefesaCivilPorci%C3%BAnculaRJ',
    embedIndex: 0,
  },
  {
    id: 'porciuncula-ilha',
    name: 'Ilha',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    institution: 'Defesa Civil de Porciúncula/RJ',
    videoId: 'dmKnoh7eRPw',
    sourceUrl: 'https://www.youtube.com/@DefesaCivilPorci%C3%BAnculaRJ',
    officialUrl: 'https://www.youtube.com/@DefesaCivilPorci%C3%BAnculaRJ',
    embedIndex: 1,
  },
  {
    id: 'porciuncula-bairro-operario',
    name: 'Bairro Operário',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    institution: 'Defesa Civil de Porciúncula/RJ',
    videoId: 'K0snzNRE2uo',
    sourceUrl: 'https://www.youtube.com/@DefesaCivilPorci%C3%BAnculaRJ',
    officialUrl: 'https://www.youtube.com/@DefesaCivilPorci%C3%BAnculaRJ',
    embedIndex: 2,
  },
  // Carangola/MG — Defesa Civil
  {
    id: 'carangola-orizania',
    name: 'Orizânia — Rio Carangola',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    institution: 'Defesa Civil de Carangola/MG',
    videoId: '69yVnUoXeLE',
    sourceUrl: 'https://defesacivil.carangola.mg.gov.br/',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    embedIndex: 0,
  },
  {
    id: 'carangola-divino',
    name: 'Ponte Centro — Divino/MG',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    institution: 'Defesa Civil de Carangola/MG',
    videoId: 'kRNeZ-OYRVw',
    sourceUrl: 'https://defesacivil.carangola.mg.gov.br/',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    embedIndex: 1,
  },
  {
    id: 'carangola-uemg',
    name: 'UEMG Carangola',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    institution: 'Defesa Civil de Carangola/MG',
    videoId: 'hfWoq9BvSkQ',
    sourceUrl: 'https://defesacivil.carangola.mg.gov.br/',
    officialUrl: 'https://defesacivil.carangola.mg.gov.br/',
    embedIndex: 2,
  },
];

const SEM_CAMERAS = [
  { municipality: 'Natividade', state: 'RJ', river: 'Rio Carangola', note: 'TV Natividade possui câmeras mas transmissão intermitente — sem stream estável identificado' },
  { municipality: 'Itaperuna', state: 'RJ', river: 'Rio Muriaé', note: 'Sem transmissão pública identificada' },
  { municipality: 'Cardoso Moreira', state: 'RJ', river: 'Rio Muriaé', note: 'Sem transmissão pública identificada' },
  { municipality: 'Tombos', state: 'MG', river: 'Rio Carangola', note: 'Sem transmissão pública identificada' },
  { municipality: 'Patrocínio do Muriaé', state: 'MG', river: 'Rio Muriaé', note: 'Sem transmissão pública identificada' },
];

// ---------------------------------------------------------------------------
// Auto-refresh: busca IDs atuais na fonte e atualiza
// ---------------------------------------------------------------------------

const POLL_INTERVAL = 5 * 60 * 1000; // 5 min

async function fetchLiveIds(sourceUrl: string): Promise<string[]> {
  const res = await fetch(`/api/cameras/live-ids?source=${encodeURIComponent(sourceUrl)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.videoIds ?? [];
}

// ---------------------------------------------------------------------------
// Componente CameraCard
// ---------------------------------------------------------------------------

function StatusBadge({ status }: { status: CameraStatus }) {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
        Ao Vivo
      </span>
    );
  }
  if (status === 'checking') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-semibold">
        <RefreshCw className="w-3 h-3 animate-spin" />
        Verificando…
      </span>
    );
  }
  if (status === 'offline') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-semibold">
        <WifiOff className="w-3 h-3" />
        Offline
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold">
      <Wifi className="w-3 h-3" />
      —
    </span>
  );
}

function CameraCard({ camera }: { camera: Camera }) {
  const [videoId, setVideoId] = useState(camera.videoId);
  const [status, setStatus] = useState<CameraStatus>('unknown');
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshId = useCallback(async () => {
    setStatus('checking');
    try {
      const ids = await fetchLiveIds(camera.sourceUrl);
      const idx = camera.embedIndex ?? 0;
      const freshId = ids[idx] ?? ids[0];
      if (freshId) {
        setVideoId(freshId);
        setStatus('live');
      } else {
        setStatus('offline');
      }
    } catch {
      setStatus('offline');
    }
    setLastChecked(new Date());
  }, [camera.sourceUrl, camera.embedIndex]);

  // YouTube postMessage — detecta quando stream encerra
  useEffect(() => {
    function handleMessage(e: MessageEvent) {
      if (e.origin !== 'https://www.youtube.com') return;
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        // State 0 = ended, error events
        const isEnded = data?.info === 0 || data?.event === 'onError';
        const isPlaying = data?.info === 1;
        if (isEnded) {
          setStatus('offline');
          void refreshId();
        } else if (isPlaying) {
          setStatus('live');
        }
      } catch { /* ignora mensagens não-JSON */ }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [refreshId]);

  // Polling periódico
  useEffect(() => {
    pollRef.current = setInterval(() => { void refreshId(); }, POLL_INTERVAL);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [refreshId]);

  // Marca como "ao vivo" quando iframe carrega sem erro
  const handleLoad = useCallback(() => {
    setStatus(prev => prev === 'unknown' ? 'live' : prev);
    setLastChecked(new Date());
  }, []);

  const handleError = useCallback(() => {
    setStatus('offline');
    void refreshId();
  }, [refreshId]);

  const embedSrc = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&enablejsapi=1&playsinline=1&iv_load_policy=3`;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      {/* Vídeo */}
      <div className="relative aspect-video bg-slate-900">
        <iframe
          ref={iframeRef}
          key={videoId}
          src={embedSrc}
          title={camera.name}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="absolute inset-0 w-full h-full"
          onLoad={handleLoad}
          onError={handleError}
        />
      </div>

      {/* Info */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-teal-700 uppercase tracking-wide">
              {camera.municipality}/{camera.state} · {camera.river}
            </span>
            <h3 className="text-sm font-bold text-slate-900 mt-0.5">{camera.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{camera.institution}</p>
          </div>
          <StatusBadge status={status} />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          {lastChecked && (
            <span className="text-xs text-slate-400">
              Verificado {lastChecked.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <div className="flex gap-2 ml-auto">
            <button
              onClick={() => void refreshId()}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-teal-700 transition-colors"
              title="Atualizar stream"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </button>
            <a
              href={camera.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Fonte oficial
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card para municípios sem câmera
// ---------------------------------------------------------------------------

function NoCameraCard({ municipality, state, river, note }: { municipality: string; state: string; river: string; note: string }) {
  return (
    <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden flex flex-col opacity-70">
      <div className="relative aspect-video bg-slate-200 flex flex-col items-center justify-center gap-2">
        <WifiOff className="w-8 h-8 text-slate-400" />
        <span className="text-xs text-slate-500 font-medium">Sem câmera disponível</span>
      </div>
      <div className="p-4 flex flex-col gap-1 flex-1">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
          {municipality}/{state} · {river}
        </span>
        <p className="text-xs text-slate-400 mt-1">{note}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

export default function CamerasPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Cabeçalho */}
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Video className="w-4 h-4" />
          <span>Monitoramento Visual</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          Câmeras de Monitoramento
        </h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Transmissões ao vivo disponibilizadas pelas Defesas Civis e veículos locais da bacia.
          Streams atualizados automaticamente quando o link muda.
        </p>
      </div>

      {/* Grid unificado: câmeras + municípios sem câmera */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {CAMERAS.map(cam => (
          <CameraCard key={cam.id} camera={cam} />
        ))}
        {SEM_CAMERAS.map(s => (
          <NoCameraCard key={s.municipality} {...s} />
        ))}
      </div>
    </div>
  );
}
