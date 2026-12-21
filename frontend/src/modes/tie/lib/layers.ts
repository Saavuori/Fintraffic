import type { Theme } from './theme';

// Shared layer identity used by the map, its toggle checkboxes, and the legend
// so all three stay in sync from a single source. LAYER_IDS (the concrete
// MapLibre layer ids per key) stays in Map.tsx since only the map needs it.

export type LayerKey =
  | 'stations'
  | 'roadworks'
  | 'incidents'
  | 'speedlimits'
  | 'weather'
  | 'maintenance'
  | 'parking'
  | 'weathercams'
  | 'charging';

// Display order for both the layer-toggle panel and the legend.
export const LAYER_ORDER: LayerKey[] = [
  'stations',
  'roadworks',
  'incidents',
  'speedlimits',
  'weather',
  'maintenance',
  'parking',
  'weathercams',
  'charging',
];

export const LAYER_LABELS: Record<LayerKey, string> = {
  stations: 'Traffic flow',
  roadworks: 'Road works',
  incidents: 'Incidents',
  speedlimits: 'Variable speed limits',
  weather: 'Road weather',
  maintenance: 'Maintenance vehicles',
  parking: 'Parking',
  weathercams: 'Weather cameras',
  charging: 'EV charging',
};

// Road works / incidents have no per-feature levels, so their single color
// lives here next to the other shared layer meta rather than being repeated in
// the map paint, the legend swatch and the marker icon.
const POI_COLORS = {
  roadworks: '#f39c12',
  incidents: '#9b59b6',
} as const;

const POI_COLORS_LIGHT = {
  roadworks: '#c87f0a',
  incidents: '#7d4a9c',
} as const;

export function poiColors(theme: Theme): Record<'roadworks' | 'incidents', string> {
  return theme === 'light' ? POI_COLORS_LIGHT : POI_COLORS;
}

export type LayerVisibility = Record<LayerKey, boolean>;

/** What a visitor starts with: the traffic and what disturbs it. Everything at
 *  once buries the flow under a thousand unrelated markers. */
export const DEFAULT_LAYER_VISIBILITY: LayerVisibility = {
  stations: true,
  roadworks: true,
  incidents: true,
  speedlimits: false,
  weather: false,
  maintenance: false,
  parking: false,
  weathercams: false,
  charging: false,
};

export const ALL_LAYERS_VISIBLE: LayerVisibility = {
  stations: true,
  roadworks: true,
  incidents: true,
  speedlimits: true,
  weather: true,
  maintenance: true,
  parking: true,
  weathercams: true,
  charging: true,
};
