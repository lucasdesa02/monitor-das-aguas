import React from 'react';
import Link from 'next/link';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';
import { MapPin, ArrowRight, AlertCircle } from 'lucide-react';

export function StationsSummary() {
  const carangolaStations = PRELIMINARY_STATIONS.filter((s) => s.river === 'Rio Carangola');
  const muriaeStations = PRELIMINARY_STATIONS.filter((s) => s.river === 'Rio Muriaé');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-xl font-bold text-slate-900">Resumo das Estações Preliminares</h3>
          <p className="text-xs text-slate-500">Referências de monitoramento na bacia hidrográfica do Rio Muriaé</p>
        </div>
        <div className="inline-flex items-center space-x-1.5 px-3 py-1 bg-amber-100 border border-amber-300 rounded-md text-amber-900 text-xs font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          <span>Códigos preliminares — Validação oficial pendente</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rio Carangola */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-800 text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-sm">Rio Carangola</span>
            <span className="text-xs bg-teal-600 px-2 py-0.5 rounded-full font-medium">4 estações</span>
          </div>
          <div className="divide-y divide-slate-100">
            {carangolaStations.map((station) => (
              <div key={station.id} className="p-4 hover:bg-slate-50/80 transition-colors flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-2">
                    <MapPin className="w-4 h-4 text-teal-600" />
                    <h4 className="font-semibold text-slate-900 text-sm">{station.name}/{station.state}</h4>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center space-x-3">
                    <span>Código: <strong className="text-slate-700">{station.code}</strong></span>
                    <span>•</span>
                    <span className="text-amber-600 font-medium">Sem dados atuais</span>
                  </div>
                </div>
                <Link
                  href={`/estacoes/${station.slug}`}
                  className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-teal-700 hover:text-white text-slate-700 rounded-md text-xs font-medium transition-colors"
                >
                  <span>Detalhes</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* Rio Muriaé */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-800 text-white px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-sm">Rio Muriaé</span>
            <span className="text-xs bg-teal-600 px-2 py-0.5 rounded-full font-medium">3 estações</span>
          </div>
          <div className="divide-y divide-slate-100">
            {muriaeStations.map((station) => (
              <div key={station.id} className="p-4 hover:bg-slate-50/80 transition-colors flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-2">
                    <MapPin className="w-4 h-4 text-teal-600" />
                    <h4 className="font-semibold text-slate-900 text-sm">{station.name}/{station.state}</h4>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center space-x-3">
                    <span>Código: <strong className="text-slate-700">{station.code}</strong></span>
                    <span>•</span>
                    <span className="text-amber-600 font-medium">Sem dados atuais</span>
                  </div>
                </div>
                <Link
                  href={`/estacoes/${station.slug}`}
                  className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-teal-700 hover:text-white text-slate-700 rounded-md text-xs font-medium transition-colors"
                >
                  <span>Detalhes</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
