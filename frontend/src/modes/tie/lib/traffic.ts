import type { Theme } from './theme';

export interface SensorValue {
  id: number;
  value: number;
  shortName: string;
  sensorValueDescriptionFI?: string;
  unit?: string;
}

export interface Station {
  id: number;
  name: string;
  longitude: number;
  latitude: number;
  data: SensorValue[];
  // Road bearing in degrees and seasonal free-flow ("speed limit baseline")
  // speed per direction, from the station's sensor-constants (see backend).
  bearing?: number | null;
  freeFlow1?: number | null;
  freeFlow2?: number | null;
  // Readable name and the town each direction leads to; absent until the
  // backend has fetched them.
  displayName?: string;
  direction1?: string;
  direction2?: string;
  // When the live readings were taken (ISO 8601).
  measuredTime?: string;
}

// Digitraffic reuses shortNames (e.g. "km/h1") across many sensor variants
// (5min/60min, fixed/rolling window), so sensors must be matched by their
// stable numeric id, not shortName. These are the rolling 5-minute average
// speed and vehicle count sensors, per direction (see /api/tms/v1/sensors).
const SPEED_SENSOR_ID_DIR1 = 5122; // KESKINOPEUS_5MIN_LIUKUVA_SUUNTA1
const SPEED_SENSOR_ID_DIR2 = 5125; // KESKINOPEUS_5MIN_LIUKUVA_SUUNTA2
// OHITUKSET_5MIN_LIUKUVA_SUUNTA1/2: counted over 5 minutes, but reported scaled
// up to vehicles per HOUR (unit "kpl/h").
const VOLUME_SENSOR_IDS = [5116, 5119] as const;
// OHITUKSET_5MIN_LIUKUVA_SUUNTA1_MS1 / _SUUNTA2_MS2: that volume as a percentage
// of the station's own capacity constant.
const LOAD_SENSOR_IDS = [5164, 5168] as const;
// The last full hour, for telling whether things are getting better or worse.
const HOUR_SPEED_SENSOR_IDS = [5056, 5057] as const;
const HOUR_VOLUME_SENSOR_IDS = [5054, 5055] as const;

export type CongestionLevel = 'free' | 'moderate' | 'heavy' | 'unknown';

export function sensorValue(data: SensorValue[], id: number): number | null {
  const s = data.find(d => d.id === id);
  return s ? s.value : null;
}

function congestionLevel(relativeSpeed: number | null, absoluteSpeed: number | null): CongestionLevel {
  if (relativeSpeed !== null) {
    return relativeSpeed >= 0.85 ? 'free' : relativeSpeed >= 0.6 ? 'moderate' : 'heavy';
  }
  if (absoluteSpeed === null) return 'unknown';
  // Fallback for the few stations with no free-flow baseline: absolute speed bands.
  return absoluteSpeed >= 80 ? 'free' : absoluteSpeed >= 50 ? 'moderate' : 'heavy';
}

export type Trend = 'faster' | 'slower' | 'steady';

export interface DirectionalStatus {
  /** 1 runs with the station's bearing (increasing road address), 2 against it. */
  direction: 1 | 2;
  /** The town this direction leads to, once known. */
  towards: string | null;
  speed: number | null;
  freeFlow: number | null;
  relativeSpeed: number | null;
  level: CongestionLevel;
  /** Vehicles per hour. */
  volume: number | null;
  /** Percentage of the road's capacity in use. */
  load: number | null;
  /** Average speed and volume over the last full hour. */
  hourSpeed: number | null;
  hourVolume: number | null;
  /** The current speed against that hour's. */
  trend: Trend;
}

// Below this change against the hour's average, a difference is just noise.
const TREND_THRESHOLD = 0.08;

// Each direction's own readings, independent of the other — so the map can show
// a road that's fine one way and congested the other instead of collapsing both
// into a single worst-case reading.
export function directionFlows(station: Station): [DirectionalStatus, DirectionalStatus] {
  const read = (id: number) => {
    const value = sensorValue(station.data, id);
    return value !== null && value >= 0 ? value : null;
  };
  const flow = (i: 0 | 1): DirectionalStatus => {
    const volume = read(VOLUME_SENSOR_IDS[i]);
    // With nobody passing, the station repeats the last vehicle's speed: one
    // slow tractor would paint an empty road as jammed.
    const speed = volume === 0 ? null : read([SPEED_SENSOR_ID_DIR1, SPEED_SENSOR_ID_DIR2][i]);
    const freeFlow = [station.freeFlow1, station.freeFlow2][i] ?? null;
    const relativeSpeed = speed !== null && freeFlow ? speed / freeFlow : null;
    const hourSpeed = read(HOUR_SPEED_SENSOR_IDS[i]);
    const change = speed !== null && hourSpeed ? speed / hourSpeed - 1 : 0;
    return {
      direction: i === 0 ? 1 : 2,
      towards: [station.direction1, station.direction2][i] || null,
      speed,
      freeFlow,
      relativeSpeed,
      level: congestionLevel(relativeSpeed, speed),
      volume,
      load: read(LOAD_SENSOR_IDS[i]),
      hourSpeed,
      hourVolume: read(HOUR_VOLUME_SENSOR_IDS[i]),
      trend: change >= TREND_THRESHOLD ? 'faster' : change <= -TREND_THRESHOLD ? 'slower' : 'steady',
    };
  };
  return [flow(0), flow(1)];
}

/** "Road 51 Espoo Soukka", or the raw "kt51_Soukka" until that is known. */
export function stationTitle(station: Station): string {
  return station.displayName || station.name;
}

// Per-lane sensors, lane 1 first. Volume comes from a rolling or a fixed
// 5-minute window depending on the station; both are in vehicles per hour.
const LANE_SPEED_IDS = [5072, 5073, 5074, 5075, 5076, 5077, 5090, 5091, 5092];
const LANE_VOLUME_IDS = [
  [5178, 5078], [5179, 5079], [5180, 5080], [5181, 5081], [5182, 5082], [5183, 5083],
  [5106, 5098], [5107, 5099], [5108, 5100],
];

export interface LaneReading {
  lane: number;
  speed: number | null;
  volume: number | null;
}

/** Lanes with a reading, numbered as the station numbers them. */
export function laneReadings(station: Station): LaneReading[] {
  return LANE_VOLUME_IDS.map(([rolling, fixed], i) => ({
    lane: i + 1,
    speed: sensorValue(station.data, LANE_SPEED_IDS[i]),
    volume: sensorValue(station.data, rolling) ?? sensorValue(station.data, fixed),
  })).filter(lane => lane.speed !== null || lane.volume !== null);
}

// Vehicles per hour across both directions, from the rolling 5-minute sensors.
export function stationVolume(station: Station): number {
  return VOLUME_SENSOR_IDS
    .map(id => sensorValue(station.data, id))
    .filter((v): v is number => v !== null && v >= 0)
    .reduce((sum, v) => sum + v, 0);
}

export const CONGESTION_COLORS: Record<CongestionLevel, string> = {
  free: '#2ecc71',
  moderate: '#f1c40f',
  heavy: '#e74c3c',
  unknown: '#7f8c8d',
};

// Only the colors that wash out on the light basemap are overridden — mid
// yellow and mid grey are near-invisible on near-white. Everything the map
// paints and the legend labels goes through congestionColors() so the two can
// never drift apart.
const CONGESTION_COLORS_LIGHT: Record<CongestionLevel, string> = {
  ...CONGESTION_COLORS,
  moderate: '#b7860b',
  unknown: '#5b6b7a',
};

export function congestionColors(theme: Theme): Record<CongestionLevel, string> {
  return theme === 'light' ? CONGESTION_COLORS_LIGHT : CONGESTION_COLORS;
}

