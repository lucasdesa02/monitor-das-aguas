'use client';

import React from 'react';
import { GeoJSON, Popup } from 'react-leaflet';
import type { FloodEventFeature } from '@/lib/services/floodEvents';

interface FloodEventPopupProps {
  feature: FloodEventFeature;
  onClose: () => void;
}

export function FloodEventPopup({ feature, onClose }: FloodEventPopupProps) {
  const props = feature.properties;
  const isObserved = props.event_type === 'observed';
  const style = isObserved
    ? { color: '#dc2626', weight: 2, fillColor: '#ef4444', fillOpacity: 0.35 }
    : { color: '#7c2d12', weight: 2, fillColor: '#f97316', fillOpacity: 0.25 };

  return (
    <GeoJSON
      data={feature}
      style={() => style}
    >
      <Popup 
        autoClose={false}
        closeButton={true}
        closeOnClick={false}
        className="custom-popup"
      >
        <div style={{ minWidth: '240px', padding: '8px' }}>
          <div style={{ 
            fontWeight: '600', 
            color: style.color, 
            marginBottom: '8px',
            fontSize: '16px'
          }}>
            {props.event_id}
          </div>
          <div style={{ fontSize: '13px', color: '#475569', lineHeight: '1.8' }}>
            <div>{isObserved ? `🌊 ${props.date?.split('-')[0] || 'Evento observado'}` : `📐 RP ${props.return_period} anos`}</div>
            <div><strong>Fonte:</strong> {props.source_study}</div>
            <div><strong>Metodologia:</strong> {props.methodology}</div>
            {props.peak_flow && <div><strong>Vazão de Pico:</strong> {props.peak_flow.toLocaleString()} m³/s</div>}
            {props.water_level_max && <div><strong>Nível Máx.:</strong> {props.water_level_max} m</div>}
            <div><strong>Verificado:</strong> {props.verified ? '✅ Sim' : '❌ Não'}</div>
            {props.notes && <div><strong>Obs.:</strong> {props.notes}</div>}
          </div>
        </div>
      </Popup>
    </GeoJSON>
  );
}