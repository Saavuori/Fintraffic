import type { Theme } from './theme';
import {
  type CongestionLevel,
  type DirectionalStatus,
  type Station,
  congestionColors,
  directionFlows,
  stationTitle,
} from './traffic';

// What the map draws for road traffic: a ribbon along the road and an arrow plus
// label per direction. The backend supplies the static stretches (flow.go); the
// live readings are joined to them here, so the two only meet in one place.

export type FlowMetric = 'speed' | 'volume' | 'load';

export interface LegendEntry {
  label: string;
  color: string;
}

export const FLOW_METRICS: { id: FlowMetric; label: string; hint: string }[] = [
  { id: 'speed', label: 'Speed', hint: 'Speed compared with free-flowing traffic' },
  { id: 'volume', label: 'Volume', hint: 'Vehicles per hour, each direction' },
  { id: 'load', label: 'Load', hint: 'Share of the road’s capacity in use' },
];

// Volume is an amount, not a verdict, so it gets one hue getting stronger
// instead of the green-to-red of speed and load.
const VOLUME_STEPS = [
  { from: 0, label: 'Under 100/h' },
  { from: 100, label: '100–400/h' },
  { from: 400, label: '400–1000/h' },
  { from: 1000, label: 'Over 1000/h' },
];
const VOLUME_COLORS: Record<Theme, string[]> = {
  dark: ['#4b86ad', '#4fa8dc', '#8fd0f2', '#dcf3ff'],
  light: ['#5b93ba', '#2f7ab0', '#1a5687', '#0b3357'],
};

const LOAD_STEPS: { from: number; level: CongestionLevel; label: string }[] = [
  { from: 0, level: 'free', label: 'Under 40 %' },
  { from: 40, level: 'moderate', label: '40–70 %' },
  { from: 70, level: 'heavy', label: 'Over 70 %' },
];

function stepIndex(steps: { from: number }[], value: number): number {
  let index = 0;
  steps.forEach((step, i) => {
    if (value >= step.from) index = i;
  });
  return index;
}

export function flowLegend(metric: FlowMetric, theme: Theme): LegendEntry[] {
  const colors = congestionColors(theme);
  const noData = { label: 'No vehicles or no data', color: colors.unknown };
  switch (metric) {
    case 'speed':
      return [
        { label: 'Flowing (85 % or more)', color: colors.free },
        { label: 'Slow (60–85 %)', color: colors.moderate },
        { label: 'Congested (under 60 %)', color: colors.heavy },
        noData,
      ];
    case 'volume':
      return [
        ...VOLUME_STEPS.map((step, i) => ({ label: step.label, color: VOLUME_COLORS[theme][i] })),
        noData,
      ];
    case 'load':
      return [...LOAD_STEPS.map(step => ({ label: step.label, color: colors[step.level] })), noData];
  }
}

export function flowColor(flow: DirectionalStatus, metric: FlowMetric, theme: Theme): string {
  const colors = congestionColors(theme);
  switch (metric) {
    case 'speed':
      return colors[flow.level];
    case 'volume':
      return flow.volume === null
        ? colors.unknown
        : VOLUME_COLORS[theme][stepIndex(VOLUME_STEPS, flow.volume)];
    case 'load':
      return flow.load === null ? colors.unknown : colors[LOAD_STEPS[stepIndex(LOAD_STEPS, flow.load)].level];
  }
}

/** Every colour an arrow can take, so the map can register its images up front. */
export function flowPalette(theme: Theme): string[] {
  return [...new Set(FLOW_METRICS.flatMap(m => flowLegend(m.id, theme).map(entry => entry.color)))];
}

/** Readings older than this no longer describe the road. */
export const STALE_MINUTES = 30;

export function readingAgeMinutes(station: Station, now: number): number | null {
  if (!station.measuredTime) return null;
  const age = (now - Date.parse(station.measuredTime)) / 60000;
  return Number.isNaN(age) ? null : Math.max(0, age);
}

export function isStale(station: Station, now: number): boolean {
  const age = readingAgeMinutes(station, now);
  return age !== null && age > STALE_MINUTES;
}

export function formatAge(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min ago`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} days ago`;
}

/** Relative ribbon width, 1–4. Square root, so quiet roads stay tellable apart. */
export function ribbonWeight(volume: number | null): number {
  return 1 + 3 * Math.sqrt(Math.min(volume ?? 0, 2000) / 2000);
}

export interface FlowStretches {
  type: 'FeatureCollection';
  complete: boolean;
  features: {
    type: 'Feature';
    geometry: GeoJSON.MultiLineString;
    properties: { stationId: number; direction: 1 | 2; band: number };
  }[];
}

/**
 * The ribbons: a stretch is drawn only while its station has a current reading
 * for that direction. No ribbon is honest; an hours-old one is not.
 */
export function toRibbonGeoJSON(
  stretches: FlowStretches,
  stations: ReadonlyMap<number, Station>,
  metric: FlowMetric,
  theme: Theme,
  now: number
): GeoJSON.FeatureCollection<GeoJSON.MultiLineString> {
  const features: GeoJSON.Feature<GeoJSON.MultiLineString>[] = [];
  for (const stretch of stretches.features) {
    const { stationId, direction, band } = stretch.properties;
    const station = stations.get(stationId);
    if (!station || isStale(station, now)) continue;
    const flow = directionFlows(station)[direction - 1];
    if (flow.speed === null && flow.volume === null) continue;
    features.push({
      type: 'Feature',
      geometry: stretch.geometry,
      properties: {
        id: stationId,
        band,
        color: flowColor(flow, metric, theme),
        weight: ribbonWeight(flow.volume),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Which side of its arrow a label goes: outwards, on the driver's right, so the
 * two directions' labels never land on each other or on the road. `heading` is
 * the direction of travel as seen on screen. Offsets are in ems.
 */
export function labelPlacement(heading: number): { anchor: string; offset: [number, number] } {
  const right = ((heading + 90) * Math.PI) / 180;
  const x = Math.sin(right);
  const y = -Math.cos(right);
  if (Math.abs(x) >= 0.38) {
    return { anchor: x > 0 ? 'left' : 'right', offset: [Math.sign(x) * 1.9, y * 1.5] };
  }
  return { anchor: y > 0 ? 'top' : 'bottom', offset: [0, Math.sign(y) * 1.7] };
}

const TREND_LABELS = { faster: 'speeding up', slower: 'slowing down', steady: '' } as const;

/** One arrow per direction, carrying its label at three levels of detail. */
export function toArrowGeoJSON(
  stations: Iterable<Station>,
  metric: FlowMetric,
  theme: Theme,
  now: number,
  mapBearing: number
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  for (const station of stations) {
    const stale = isStale(station, now);
    const age = readingAgeMinutes(station, now);
    for (const flow of directionFlows(station)) {
      const heading = ((station.bearing ?? 0) + (flow.direction === 2 ? 180 : 0)) % 360;
      const { anchor, offset } = labelPlacement(heading - mapBearing);
      const color = stale ? congestionColors(theme).unknown : flowColor(flow, metric, theme);

      const speed = flow.speed === null ? '' : `${Math.round(flow.speed)}`;
      const volume = flow.volume === null ? '' : `${Math.round(flow.volume)}/h`;
      const load = flow.load === null ? '' : `${Math.round(flow.load)} % load`;
      const lead = { speed: speed && `${speed} km/h`, volume, load }[metric];
      const reading = [speed && `${speed} km/h`, volume].filter(Boolean).join(' · ');
      const extra = [load, TREND_LABELS[flow.trend]].filter(Boolean).join(' · ');
      const old = stale && age !== null ? formatAge(age) : '';

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [station.longitude, station.latitude] },
        properties: {
          id: station.id,
          heading,
          color,
          stale,
          anchor,
          offset,
          // Trouble first when labels compete for room, then the busier road.
          priority:
            { heavy: 0, moderate: 1, free: 2, unknown: 3 }[stale ? 'unknown' : flow.level] * 10000 -
            Math.min(flow.volume ?? 0, 9999),
          short: old || lead || volume,
          medium: old || reading,
          full: [flow.towards && `to ${flow.towards}`, reading, old || extra].filter(Boolean).join('\n'),
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

const escapeHTML = (text: string) =>
  text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function stationHoverHTML(station: Station, now: number): string {
  const lines = directionFlows(station).map(flow => {
    const name = escapeHTML(flow.towards ? `To ${flow.towards}` : `Direction ${flow.direction}`);
    if (flow.volume === 0) return `${name}: no vehicles in the last 5 minutes`;
    if (flow.speed === null) return `${name}: no data`;
    const free = flow.freeFlow === null ? '' : ` of ${Math.round(flow.freeFlow)}`;
    const volume = flow.volume === null ? '' : ` · ${Math.round(flow.volume)} vehicles/h`;
    return `${name}: ${Math.round(flow.speed)}${free} km/h${volume}`;
  });
  const age = readingAgeMinutes(station, now);
  const measured = age === null ? '' : `<br/><span class="popup-desc">Measured ${formatAge(age)}</span>`;
  return `<strong>${escapeHTML(stationTitle(station))}</strong><br/>${lines.join('<br/>')}${measured}`;
}
