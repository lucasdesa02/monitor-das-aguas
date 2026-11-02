'use client';

import React from 'react';
import { GeoJSON, Popup } from 'react-leaflet';
import type { NatividadeFloodFeature } from '@/lib/services/natividadeFlood';

interface NatividadeFloodPopupProps {
  feature: NatividadeFloodFeature;
  onClose: () => void;
}

export function NatividadeFloodPopup({ feature, onClose }: NatividadeFloodPopupProps) {
  const props = feature.properties;

  return (
    <GeoJSON
      data={feature}
      style={() => ({ 
        color: '#ef4444', 
        weight: 2, 
        fillColor: '#ef4444', 
        fillOpacity: 0.25,
        dashArray: '5, 5'
      })}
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
            color: '#ef4444', 
            marginBottom: '8px',
            fontSize: '16px'
          }}>
            🌊 {props.name}
          </div>
          <div style={{ fontSize: '13px', color: '#475569', lineHeight: '1.8' }}>
            <div><strong>Ano:</strong> {props.year}</div>
            <div><strong>Fonte:</strong> {props.source}</div>
            <div><strong>Metodologia:</strong> {props.methodology}</div>
            <div><strong>Verificado:</strong> {props.verified ? '✅ Sim' : '❌ Não'}</div>
          </div>
        </div>
      </Popup>
    </GeoJSON>
  );
}