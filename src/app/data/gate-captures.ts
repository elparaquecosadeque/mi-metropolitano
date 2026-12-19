/**
 * A field-captured candidate gate location, not yet assigned to any route — produced by the
 * staging-only ?page=gate-capture tool and consumed by ?admin's "Captura" column, which lets
 * one capture fill lat/lon for several route rows that share the same physical door.
 */
export interface GateCapture {
  stationId: string;
  direction: 'N' | 'S';
  label: string;
  lat: number;
  lon: number;
}
