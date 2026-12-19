// ponytail: dev-only field tool, hidden from end users — access via ?page=gate-capture,
// and only rendered on staging (see isStagingHost gating in app.ts). No backend: captures
// autosave to localStorage as you walk a station, then "Descargar capturas.json" writes them
// out for ?admin's "Captura" selector to assign routes to later.
import { Component, ElementRef, effect, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { STATIONS } from '../data/routes';
import { GATES } from '../data/gates';
import { STATION_POINTS } from '../data/station-points';
import type { GateCapture } from '../data/gate-captures';

const STORAGE_KEY = 'metro_gate_captures';
const LIMA_CENTER: [number, number] = [-12.0464, -77.0428];

/** Midpoint of the station's known boreal/austral access points — a much closer starting
 * point than all of Lima while GPS hasn't resolved yet (or is denied/unavailable). */
function stationCenter(stationId: string): [number, number] | null {
  const points = STATION_POINTS[stationId];
  const pts = [points?.boreal, points?.austral].filter((p): p is { lat: number; lon: number } => !!p);
  if (!pts.length) return null;
  return [pts.reduce((s, p) => s + p.lat, 0) / pts.length, pts.reduce((s, p) => s + p.lon, 0) / pts.length];
}

function loadCaptures(): GateCapture[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

@Component({
  selector: 'app-gate-capture',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="capture">
      <header>
        <h1>Captura de puertas</h1>
        <span class="subtitle">Estaciones sin puertas confirmadas: {{ missingStations.length }}</span>
      </header>

      @if (!draft()) {
        <div class="panel">
          <label class="field">
            Estación
            <select [ngModel]="selectedStationId()" (ngModelChange)="selectedStationId.set($event)">
              <option value="">— selecciona —</option>
              @for (st of missingStations; track st.id) {
                <option [value]="st.id">{{ st.name }}</option>
              }
            </select>
          </label>

          @if (selectedStationId(); as stationId) {
            <div class="station-captures">
              <div class="direction-row">
                <button class="btn-add" (click)="startCapture('N')">+ Añadir Embarque Norte</button>
                <span class="count">{{ countFor(stationId, 'N') }} capturado(s)</span>
              </div>
              <div class="direction-row">
                <button class="btn-add" (click)="startCapture('S')">+ Añadir Embarque Sur</button>
                <span class="count">{{ countFor(stationId, 'S') }} capturado(s)</span>
              </div>

              @if (capturesFor(stationId).length) {
                <ul class="capture-list">
                  @for (c of capturesFor(stationId); track $index) {
                    <li>
                      <span>{{ c.label }}</span>
                      <code>{{ c.lat | number: '1.6-6' }}, {{ c.lon | number: '1.6-6' }}</code>
                      <button class="btn-icon danger" (click)="removeCapture(c)">x</button>
                    </li>
                  }
                </ul>
              }
            </div>
          }

          <div class="all-captures">
            <span class="subtitle">{{ captures().length }} captura(s) en total</span>
            <button class="btn-download" [disabled]="!captures().length" (click)="downloadCaptures()">
              Descargar capturas.json
            </button>
          </div>
        </div>
      } @else {
        <div class="panel">
          <div class="draft-head">
            <strong>{{ draft()!.label }}</strong>
            <span class="hint">{{ stationName(draft()!.stationId) }}</span>
          </div>

          <div #mapEl class="map"></div>

          <div class="map-actions">
            <button class="btn-add" (click)="locate()">📍 Usar mi ubicación</button>
            <button class="btn-add" (click)="locate()">🔄 Reintentar</button>
            @if (accuracy(); as acc) {
              <span class="hint">precisión: ±{{ acc | number: '1.0-0' }}m</span>
            }
          </div>
          <p class="hint">Arrastra el pin para ajustarlo si el GPS no quedó exacto.</p>

          <div class="map-actions">
            <button class="btn-download" [disabled]="!draft()!.lat || !draft()!.lon" (click)="saveCapture()">
              Guardar
            </button>
            <button class="btn-icon" (click)="cancelCapture()">Cancelar</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    * { box-sizing: border-box; }
    .capture { font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 1rem; color: #222; background: #fff; min-height: 100vh; }
    header { margin-bottom: 1rem; }
    h1 { margin: 0 0 .25rem; font-size: 1.3rem; }
    .subtitle { color: #666; font-size: .85rem; }
    .panel { border: 1px solid #ddd; border-radius: 8px; padding: 1rem; display: flex; flex-direction: column; gap: .75rem; }
    .field { display: flex; flex-direction: column; gap: .25rem; font-size: .85rem; font-weight: 600; color: #555; }
    .field select { font-size: 1rem; padding: .5rem; border: 1px solid #ddd; border-radius: 6px; }
    .station-captures { display: flex; flex-direction: column; gap: .5rem; border-top: 1px solid #eee; padding-top: .75rem; }
    .direction-row { display: flex; align-items: center; gap: .75rem; }
    .count { font-size: .8rem; color: #888; }
    .btn-add { background: none; border: 1px dashed #bbb; border-radius: 6px; color: #555; cursor: pointer; font-size: .85rem; padding: .5rem .9rem; }
    .btn-add:hover { background: #f5f5f5; }
    .capture-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .25rem; }
    .capture-list li { display: flex; align-items: center; gap: .5rem; font-size: .8rem; }
    .capture-list code { color: #888; flex: 1; }
    .btn-icon { background: #fff; border: 1px solid #ddd; border-radius: 4px; cursor: pointer; font-size: .75rem; padding: .25rem .6rem; color: #555; }
    .btn-icon.danger { color: #c0392b; border-color: #f5c6c6; }
    .all-captures { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid #eee; padding-top: .75rem; }
    .btn-download { background: #2c3e50; color: #fff; border: none; padding: .5rem 1rem; border-radius: 6px; cursor: pointer; font-size: .85rem; }
    .btn-download:disabled { opacity: .4; cursor: default; }
    .draft-head { display: flex; flex-direction: column; gap: .15rem; }
    .map { height: 60vh; min-height: 320px; border-radius: 8px; overflow: hidden; }
    .map-actions { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
    .hint { font-size: .8rem; color: #888; margin: 0; }
  `],
})
export class GateCaptureComponent {
  readonly missingStations = (() => {
    const stationsWithGates = new Set(Object.keys(GATES).map(k => k.split('|')[0]));
    return STATIONS.filter(s => !stationsWithGates.has(s.id));
  })();

  readonly selectedStationId = signal<string>('');
  readonly captures = signal<GateCapture[]>(loadCaptures());
  readonly draft = signal<GateCapture | null>(null);
  readonly accuracy = signal<number | null>(null);

  private readonly mapEl = viewChild<ElementRef<HTMLDivElement>>('mapEl');

  private leaflet: typeof import('leaflet') | null = null;
  private map: import('leaflet').Map | null = null;
  private marker: import('leaflet').Marker | null = null;
  private circle: import('leaflet').Circle | null = null;

  constructor() {
    effect(() => {
      const el = this.mapEl();
      const d = this.draft();
      if (el && d && !this.map) this.initMap(el.nativeElement);
    });
  }

  stationName(id: string): string {
    return STATIONS.find(s => s.id === id)?.name ?? id;
  }

  capturesFor(stationId: string): GateCapture[] {
    return this.captures().filter(c => c.stationId === stationId);
  }

  countFor(stationId: string, direction: 'N' | 'S'): number {
    return this.captures().filter(c => c.stationId === stationId && c.direction === direction).length;
  }

  startCapture(direction: 'N' | 'S') {
    const stationId = this.selectedStationId();
    if (!stationId) return;
    const n = this.countFor(stationId, direction) + 1;
    const label = direction === 'N' ? `Embarque Norte ${n}` : `Embarque Sur ${n}`;
    this.draft.set({ stationId, direction, label, lat: 0, lon: 0 });
    this.accuracy.set(null);
  }

  cancelCapture() {
    this.draft.set(null);
    this.accuracy.set(null);
    this.map?.remove();
    this.map = null;
    this.marker = null;
    this.circle = null;
  }

  saveCapture() {
    const d = this.draft();
    if (!d || !d.lat || !d.lon) return;
    const next = [...this.captures(), d];
    this.captures.set(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    this.cancelCapture();
  }

  removeCapture(target: GateCapture) {
    const next = this.captures().filter(c => c !== target);
    this.captures.set(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  downloadCaptures() {
    const blob = new Blob([JSON.stringify(this.captures(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'capturas.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /** Best effort, like the app's other geolocation flows — silently no-ops on error/missing permission. */
  locate() {
    if (!navigator.geolocation || !this.map || !this.marker || !this.leaflet) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        this.accuracy.set(accuracy);
        this.draft.update(d => (d ? { ...d, lat: latitude, lon: longitude } : d));
        const ll = this.leaflet!.latLng(latitude, longitude);
        this.marker!.setLatLng(ll);
        this.map!.setView(ll, 19);
        this.circle?.remove();
        this.circle = this.leaflet!.circle(ll, { radius: accuracy, color: '#3498db', fillOpacity: 0.15 }).addTo(this.map!);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  private async initMap(container: HTMLDivElement) {
    // leaflet ships as CommonJS — the production build's ESM interop wraps its exports under
    // `.default` instead of spreading them onto the module namespace (unlike the dev server).
    const mod: any = await import('leaflet');
    const L: typeof import('leaflet') = mod.default ?? mod;
    this.leaflet = L;

    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'leaflet/images/marker-icon-2x.png',
      iconUrl: 'leaflet/images/marker-icon.png',
      shadowUrl: 'leaflet/images/marker-shadow.png',
    });

    const d = this.draft();
    const fallback = (d && stationCenter(d.stationId)) ?? LIMA_CENTER;
    const start: [number, number] = d?.lat && d?.lon ? [d.lat, d.lon] : fallback;
    this.map = L.map(container).setView(start, d?.lat ? 19 : fallback === LIMA_CENTER ? 12 : 17);

    const normal = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors', maxZoom: 19,
    }).addTo(this.map);
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Tiles © Esri', maxZoom: 19 },
    );
    L.control.layers({ Normal: normal, Satélite: satellite }).addTo(this.map);

    this.marker = L.marker(start, { draggable: true }).addTo(this.map);
    this.marker.on('dragend', () => {
      const pos = this.marker!.getLatLng();
      this.draft.update(dd => (dd ? { ...dd, lat: pos.lat, lon: pos.lng } : dd));
    });

    this.locate();
  }
}
