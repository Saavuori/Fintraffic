import { describe, expect, it } from 'vitest';
import {
  type FlowStretches,
  flowColor,
  flowPalette,
  labelPlacement,
  readingAgeMinutes,
  toArrowGeoJSON,
  toRibbonGeoJSON,
} from './flow';
import { type Station, congestionColors, directionFlows, laneReadings } from './traffic';

const NOW = Date.parse('2026-12-21T22:00:00Z');

function station(readings: Record<number, number>, over: Partial<Station> = {}): Station {
  return {
    id: 23102,
    name: 'kt51_Soukka',
    longitude: 24.64,
    latitude: 60.16,
    bearing: 292,
    freeFlow1: 88,
    freeFlow2: 88,
    direction1: 'Kirkkonummi',
    direction2: 'Helsinki',
    measuredTime: '2026-12-21T21:55:00Z',
    data: Object.entries(readings).map(([id, value]) => ({ id: Number(id), value, shortName: '' })),
    ...over,
  };
}

const LIVE = { 5116: 132, 5119: 96, 5122: 89, 5125: 44, 5164: 4, 5168: 75, 5056: 88, 5057: 85 };

const stretches: FlowStretches = {
  type: 'FeatureCollection',
  complete: true,
  features: ([1, 2] as const).map(direction => ({
    type: 'Feature',
    geometry: { type: 'MultiLineString', coordinates: [[[24.6, 60.1], [24.7, 60.2]]] },
    properties: { stationId: 23102, direction, band: 0 },
  })),
};

describe('directionFlows', () => {
  it('reads each direction on its own', () => {
    const [one, two] = directionFlows(station(LIVE));
    expect(one).toMatchObject({ towards: 'Kirkkonummi', speed: 89, volume: 132, load: 4, level: 'free', trend: 'steady' });
    expect(two).toMatchObject({ towards: 'Helsinki', speed: 44, volume: 96, load: 75, level: 'heavy', trend: 'slower' });
  });
});

describe('an empty road', () => {
  it('is not congested by the last speed the station remembers', () => {
    const [one] = directionFlows(station({ ...LIVE, 5116: 0, 5122: 12 }));
    expect(one).toMatchObject({ speed: null, volume: 0, level: 'unknown' });
  });
});

describe('laneReadings', () => {
  it('prefers the rolling count and leaves out lanes that report nothing', () => {
    expect(laneReadings(station({ 5178: 0, 5078: 48, 5079: 24, 5073: 101 }))).toEqual([
      { lane: 1, speed: null, volume: 0 },
      { lane: 2, speed: 101, volume: 24 },
    ]);
  });
});

describe('flowColor', () => {
  it('follows the chosen metric', () => {
    const [, two] = directionFlows(station({ ...LIVE, 5125: 88 }));
    const colors = congestionColors('dark');
    expect(flowColor(two, 'speed', 'dark')).toBe(colors.free);
    expect(flowColor(two, 'load', 'dark')).toBe(colors.heavy);
    for (const metric of ['speed', 'volume', 'load'] as const) {
      expect(flowPalette('dark')).toContain(flowColor(two, metric, 'dark'));
    }
  });
});

describe('toRibbonGeoJSON', () => {
  const ribbons = (s: Station) =>
    toRibbonGeoJSON(stretches, new Map([[s.id, s]]), 'speed', 'dark', NOW).features;

  it('draws a ribbon per measured direction', () => {
    expect(ribbons(station(LIVE))).toHaveLength(2);
    expect(ribbons(station({ 5122: 89, 5116: 132 }))).toHaveLength(1);
  });

  it('draws nothing from readings that are hours old', () => {
    expect(ribbons(station(LIVE, { measuredTime: '2026-12-21T19:00:00Z' }))).toHaveLength(0);
  });
});

describe('toArrowGeoJSON', () => {
  it('points the directions opposite ways and labels them', () => {
    const [one, two] = toArrowGeoJSON([station(LIVE)], 'speed', 'dark', NOW, 0).features;
    expect(one.properties).toMatchObject({ heading: 292, short: '89 km/h', medium: '89 km/h · 132/h' });
    expect(two.properties).toMatchObject({
      heading: 112,
      full: 'to Helsinki\n44 km/h · 96/h\n75 % load · slowing down',
    });
    expect(two.properties!.priority).toBeLessThan(one.properties!.priority);
  });

  it('says how old a stale reading is instead of quoting it', () => {
    const old = station(LIVE, { measuredTime: '2026-12-21T19:00:00Z' });
    const [one] = toArrowGeoJSON([old], 'speed', 'dark', NOW, 0).features;
    expect(one.properties).toMatchObject({ stale: true, short: '3 h ago', color: congestionColors('dark').unknown });
  });
});

describe('labelPlacement', () => {
  it("puts a label on the driver's right", () => {
    expect(labelPlacement(0).anchor).toBe('left'); // northbound: label to the east
    expect(labelPlacement(180).anchor).toBe('right');
    expect(labelPlacement(90)).toEqual({ anchor: 'top', offset: [0, 1.7] }); // eastbound: below
    expect(labelPlacement(270).anchor).toBe('bottom');
  });
});

describe('readingAgeMinutes', () => {
  it('does not invent an age', () => {
    expect(readingAgeMinutes(station({}, { measuredTime: undefined }), NOW)).toBeNull();
    expect(readingAgeMinutes(station({}, { measuredTime: 'nonsense' }), NOW)).toBeNull();
  });
});
