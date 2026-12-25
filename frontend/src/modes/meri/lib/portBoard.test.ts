import { describe, expect, it } from 'vitest';
import { toRows } from './portBoard';

const NOW = Date.parse('2026-12-01T12:00:00Z');

describe('toRows', () => {
  it('splits a visit into an arrival and a departure, preferring actual times', () => {
    const rows = toRows(
      [
        {
          id: 'v1',
          vesselName: 'FINNECO II',
          mmsi: 230697000,
          berth: 'LS4',
          eta: '2026-12-01T10:00:00Z',
          ata: '2026-12-01T10:20:00Z',
          etd: '2026-12-01T18:00:00Z',
        },
      ],
      NOW,
    );
    expect(rows.map((r) => [r.kind, r.time.toISOString(), r.actual, r.berth])).toEqual([
      ['arrival', '2026-12-01T10:20:00.000Z', true, 'LS4'],
      ['departure', '2026-12-01T18:00:00.000Z', false, 'LS4'],
    ]);
  });

  it('keeps only the -6 h … +36 h window, in time order', () => {
    const rows = toRows(
      [
        { id: 'late', vesselName: 'B', eta: '2026-12-02T08:00:00Z' },
        { id: 'old', vesselName: 'Gone', ata: '2026-11-30T08:00:00Z', atd: '2026-12-01T05:00:00Z' },
        { id: 'far', vesselName: 'Later', eta: '2026-12-04T08:00:00Z' },
        { id: 'soon', vesselName: 'A', eta: '2026-12-01T13:00:00Z' },
      ],
      NOW,
    );
    expect(rows.map((r) => r.key)).toEqual(['soon-a', 'late-a']);
  });
});
