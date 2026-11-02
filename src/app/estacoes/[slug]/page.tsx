import React, { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getStationBySlug } from '@/lib/services/hydrologyService';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';
import Link from 'next/link';
import { MapPin, Waves, ArrowLeft, AlertCircle, ShieldAlert } from 'lucide-react';

export async function generateStaticParams() {
  return PRELIMINARY_STATIONS.map((s) => ({ slug: s.slug }));
}

interface Props {
  params: Promise<{ slug: string }>;
}

export default function StationDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="max-w-5xl mx-auto px-4 py-16 text-center text-slate-500">Carregando...</div>}>
      <StationDetailContent params={params} />
    </Suspense>
  );
}

async function StationDetailContent({ params }: Props) {
  const resolved = await params;
  const station = await getStationBySlug(resolved.slug);
  if (!station) notFound();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <Link href="/estacoes" className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para lista</span>
        </Link>
      </div>
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-teal-600 rounded-lg text-white"><Waves className="w-6 h-6" /></div>
            <div>
              <span className="text-xs text-teal-300 font-medium uppercase">{station.river}</span>
              <h1 className="text-2xl font-bold">{station.name} / {station.state}</h1>
            </div>
          </div>
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 bg-amber-500/25 border border-amber-500/40 rounded-full text-amber-300 text-xs font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Sem dados atuais</span>
          </div>
        </div>
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 bg-slate-50/50">
          <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-1">
            <span className="text-xs font-medium text-slate-500">Município / UF</span>
            <div className="text-base font-bold text-slate-900 flex items-center space-x-1.5">
              <MapPin className="w-4 h-4 text-teal-600" />
              <span>{station.municipality} — {station.state}</span>
            </div>
          </div>
          <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-1">
            <span className="text-xs font-medium text-slate-500">Código Preliminar</span>
            <div className="text-base font-bold font-mono text-slate-900">{station.code}</div>
            <span className="text-xs text-amber-600">Pendente de verificação</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-1">
            <span className="text-xs font-medium text-slate-500">Instituição</span>
            <div className="text-sm font-semibold text-slate-800">{station.institution}</div>
            <span className="text-xs text-slate-400">Conector em preparação</span>
          </div>
        </div>
        <div className="p-6 border-t border-slate-200 space-y-6">
          <h2 className="text-lg font-bold text-slate-900">Medições e Cotas Oficiais (Reservado)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-50 p-4 rounded-lg border"><span className="text-xs text-slate-500 block mb-1">Nível</span><div className="text-2xl font-extrabold text-slate-400">—</div></div>
            <div className="bg-slate-50 p-4 rounded-lg border"><span className="text-xs text-slate-500 block mb-1">Vazão</span><div className="text-2xl font-extrabold text-slate-400">—</div></div>
            <div className="bg-slate-50 p-4 rounded-lg border"><span className="text-xs text-slate-500 block mb-1">Alerta</span><div className="text-2xl font-extrabold text-slate-400">—</div></div>
            <div className="bg-slate-50 p-4 rounded-lg border"><span className="text-xs text-slate-500 block mb-1">Inundação</span><div className="text-2xl font-extrabold text-slate-400">—</div></div>
          </div>
        </div>
        <div className="px-6 py-4 bg-amber-50 border-t border-amber-200 flex items-start space-x-2 text-xs text-amber-900">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <p><strong>Aviso:</strong> Integrações em desenvolvimento. Esta plataforma não substitui a Defesa Civil.</p>
        </div>
      </div>
    </div>
  );
}
