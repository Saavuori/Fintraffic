import type { PortVisit } from '../types';

export interface CallRow {
  key: string;
  vesselName: string;
  mmsi?: number;
  kind: 'arrival' | 'departure';
  time: Date;
  actual: boolean;
  berth?: string;
}

/** Splits port visits into a chronological arrivals/departures board. */
export function toRows(visits: PortVisit[], now = Date.now()): CallRow[] {
  const rows: CallRow[] = [];
  for (const visit of visits) {
    const arrival = visit.ata || visit.eta;
    const departure = visit.atd || visit.etd;
    if (arrival) {
      rows.push({
        key: `${visit.id}-a`,
        vesselName: visit.vesselName,
        mmsi: visit.mmsi,
        kind: 'arrival',
        time: new Date(arrival),
        actual: !!visit.ata,
        berth: visit.berth,
      });
    }
    if (departure) {
      rows.push({
        key: `${visit.id}-d`,
        vesselName: visit.vesselName,
        mmsi: visit.mmsi,
        kind: 'departure',
        time: new Date(departure),
        actual: !!visit.atd,
        berth: visit.berth,
      });
    }
  }

  const windowStart = now - 6 * 3600_000;
  const windowEnd = now + 36 * 3600_000;
  return rows
    .filter((r) => r.time.getTime() >= windowStart && r.time.getTime() <= windowEnd)
    .sort((a, b) => a.time.getTime() - b.time.getTime());
}
