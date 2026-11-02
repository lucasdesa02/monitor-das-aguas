'use client';

import React from 'react';
import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { getSeverityColor } from '@/lib/floodSeverity';

interface StationPopupProps {
  position: [number, number];
  name: string;
  river: string;
  municipality: string;
  state: string;
  severity: 'Alta' | 'Média' | 'Baixa';
  level?: number;
  unit?: string;
  lastUpdate?: string;
  onClose: () => void;
}

export function StationPopup({
  position,
  name,
  river,
  municipality,
  state,
  severity,
  level,
  unit = 'cm',
  lastUpdate,
  onClose,
}: StationPopupProps) {
  const color = getSeverityColor(severity);

  return (
    <Marker position={position}>
      <Popup 
        autoClose={false}
        closeButton={true}
        closeOnClick={false}
        className="custom-popup"
      >
        <div style={{ minWidth: 220, padding: '8px' }}>
          <h4 style={{ 
            margin: '0 0 8px', 
            color: color, 
            fontSize: '16px',
            fontWeight: 600 
          }}>
            {name}
          </h4>
          <div style={{ fontSize: '13px', color: '#475569', lineHeight: '1.8' }}>
            <div><strong>Rio:</strong> {river}</div>
            <div><strong>Município:</strong> {municipality}/{state}</div>
            <div><strong>Severidade:</strong> <span style={{ color }}>{severity}</span></div>
            {level !== undefined && (
              <div><strong>Nível:</strong> {level} {unit}</div>
            )}
            {lastUpdate && (
              <div><strong>Atualização:</strong> {lastUpdate}</div>
            )}
          </div>
        </div>
      </Popup>
    </Marker>
  );
}