'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { PRELIMINARY_STATIONS, RIVERS } from '@/data/demo/stations';
import { ArrowRight, AlertCircle } from 'lucide-react';

export default function EstacoesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRiver, setSelectedRiver] = useState('all');

  const filteredStations = useMemo(() => {
    return PRELIMINARY_STATIONS.filter((s) => {
      const matchSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.code.includes(searchTerm);
      const matchRiver = selectedRiver === 'all' || s.river === selectedRiver;
      return matchSearch && matchRiver;
    });
  }, [searchTerm, selectedRiver]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <h1 className="text-3xl font-extrabold text-slate-900">Estações Preliminares</h1>
        <p className="text-slate-600 text-base">Rede de monitoramento da bacia do Rio Muriaé.</p>
      </div>
      <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl text-xs sm:text-sm text-amber-900 flex items-start space-x-3">
        <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p>Códigos preliminares. Integração em tempo real pendente para as próximas fases.</p>
      </div>
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row gap-4 justify-between">
        <input
          type="text"
          placeholder="Buscar estação..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full md:w-96 px-4 py-2 border rounded-lg text-sm"
        />
        <select
          value={selectedRiver}
          onChange={(e) => setSelectedRiver(e.target.value)}
          className="w-full md:w-auto px-4 py-2 border rounded-lg text-sm"
        >
          <option value="all">Todos os rios</option>
          {RIVERS.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredStations.map((station) => (
          <div key={station.id} className="bg-white rounded-xl p-6 border shadow-sm flex flex-col justify-between">
            <div className="space-y-3">
              <span className="text-xs font-bold text-teal-700">{station.river}</span>
              <h3 className="text-lg font-bold text-slate-900">{station.name}/{station.state}</h3>
              <p className="text-xs text-slate-500 font-mono">Código: {station.code}</p>
            </div>
            <div className="mt-6 pt-4 border-t flex justify-between items-center">
              <span className="text-xs text-amber-600">Sem dados atuais</span>
              <Link href={`/estacoes/${station.slug}`} className="text-xs font-bold text-teal-700 flex items-center space-x-1">
                <span>Detalhes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
