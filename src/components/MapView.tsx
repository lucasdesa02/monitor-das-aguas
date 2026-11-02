import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  Popup,
  useMapEvents,
  LayersControl,
  CircleMarker,
  FeatureGroup,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';
import type { Station } from '@/lib/stations';
import { getSeverityColor, getSeverityLabel, type FloodSeverity } from '@/lib/floodSeverity';
import { fetchFloodEventsCarangola, type FloodEventFeature } from '@/lib/services/floodEvents';
import { fetchNatividadeFloodExtent, type NatividadeFloodFeature } from '@/lib/services/natividadeFlood';
import { debounce } from '@/lib/utils';
import { StationPopup } from './StationPopup';
import { FloodEventPopup } from './FloodEventPopup';
import { NatividadeFloodPopup } from './NatividadeFloodPopup';
import { MapLegend } from './MapLegend';