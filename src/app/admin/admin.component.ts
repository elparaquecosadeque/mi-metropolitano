// ponytail: dev-only page, hidden from end users — access via ?admin in URL.
// No backend: edits live in memory; use the download button to write back to routes.json.
import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { STATIONS, ROUTES } from '../data/routes';
import { GATES, legDirection, type Gate } from '../data/gates';
import type { GateCapture } from '../data/gate-captures';
import type { Station, DayGroup } from '../models/route.model';

type EditableGate = Gate & { stationId: string; routeId: string; direction: 'N' | 'S' };

function rowsFromGatesRecord(record: Record<string, Gate>): EditableGate[] {
  return Object.entries(record).map(([key, g]) => {
    const [stationId, routeId, direction] = key.split('|');
    return { ...g, stationId, routeId, direction: direction as 'N' | 'S' };
  });
}

function gatesToRows(): EditableGate[] {
  return rowsFromGatesRecord(GATES);
}

type EditableSchedule = { days: DayGroup[]; start: string; end: string };
type EditableVariant  = { stations: string[]; schedules: EditableSchedule[] };
type EditableRoute = {
  id: string; name: string; type: string; color: string;
  bidirectional: boolean;
  stations: string[];
  stationsNorthbound?: string[];
  schedules: EditableSchedule[];
  variants?: EditableVariant[];
};

const ALL_DAYS: DayGroup[] = ['lv', 'sabado', 'domingo', 'viernesSabado', 'lunes-sabado'];
const DAY_LABELS: Record<DayGroup, string> = {
  'lv': 'L-V', 'sabado': 'Sab', 'domingo': 'Dom', 'viernesSabado': 'V-S', 'lunes-sabado': 'L-S',
};

function cloneSchedules(ss: any[]): EditableSchedule[] {
  return ss.map(s => ({ ...s, days: [...s.days] }));
}
function cloneRoutes(): EditableRoute[] {
  return ROUTES.map(r => ({
    ...r,
    stations: [...r.stations],
    stationsNorthbound: r.stationsNorthbound ? [...r.stationsNorthbound] : undefined,
    schedules: cloneSchedules(r.schedules),
    variants: r.variants
      ? r.variants.map(v => ({ stations: [...v.stations], schedules: cloneSchedules(v.schedules) }))
      : undefined,
  }));
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [FormsModule, CommonModule],
  template: `
    <div class="admin">
      <header>
        <h1>Editor de Rutas</h1>
        <span class="subtitle">{{ routes().length }} rutas · {{ editableStations().length }} estaciones</span>
        <div class="header-actions">
          <button class="btn-download" (click)="download()">Descargar routes.json</button>
          <a class="btn-back" href="/">Volver al app</a>
        </div>
      </header>

      <!-- Global stations panel -->
      <div class="panel">
        <div class="panel-header" (click)="showStations.set(!showStations())">
          <span>Estaciones del sistema ({{ editableStations().length }})</span>
          <span>{{ showStations() ? 'v' : '>' }}</span>
        </div>
        @if (showStations()) {
          <div class="panel-body stations-grid">
            @for (st of editableStations(); track st.id; let si = $index) {
              <div class="station-row">
                <code class="st-id">{{ st.id }}</code>
                <input class="st-name-input" type="text" [ngModel]="st.name"
                  (ngModelChange)="setStationName(si, $event)" />
              </div>
            }
          </div>
        }
      </div>

      <!-- Gates panel -->
      <div class="panel">
        <div class="panel-header" (click)="showGates.set(!showGates())">
          <span>Puertas de embarque ({{ gates().length }})</span>
          <span>{{ showGates() ? 'v' : '>' }}</span>
        </div>
        @if (showGates()) {
          <div class="panel-body">
            <table class="gates-table">
              <thead><tr>
                <th>Estación</th><th>Ruta</th><th>Sentido</th><th>Etiqueta</th>
                <th>Pegar "lat, lon"</th><th>Captura</th><th>Lat (Y)</th><th>Lon (X)</th><th>Foto</th><th></th>
              </tr></thead>
              <tbody>
                @for (g of gates(); track $index; let gi = $index) {
                  <tr>
                    <td>
                      <select [ngModel]="g.stationId" (ngModelChange)="setGateField(gi, 'stationId', $event)">
                        @for (st of editableStations(); track st.id) { <option [value]="st.id">{{ st.name }}</option> }
                      </select>
                    </td>
                    <td>
                      <select [ngModel]="g.routeId" (ngModelChange)="setGateField(gi, 'routeId', $event)">
                        @for (r of routesAt(g.stationId); track r.id) { <option [value]="r.id">{{ r.name }}</option> }
                      </select>
                    </td>
                    <td>
                      <select [ngModel]="g.direction" (ngModelChange)="setGateField(gi, 'direction', $event)">
                        <option value="N">Norte</option>
                        <option value="S">Sur</option>
                      </select>
                    </td>
                    <td><input type="text" class="gate-label" [ngModel]="g.label"
                      (ngModelChange)="setGateField(gi, 'label', $event)" /></td>
                    <td><input type="text" class="gate-paste" placeholder="-12.15, -77.01"
                      (change)="pasteLatLon(gi, $any($event.target).value); $any($event.target).value = ''" /></td>
                    <td>
                      <select (change)="applyCapture(gi, $any($event.target).value); $any($event.target).value = ''">
                        <option value="">— ninguna —</option>
                        @for (c of capturesFor(g.stationId, g.direction); track $index) {
                          <option [value]="c.lat + ',' + c.lon">{{ c.label }}</option>
                        }
                      </select>
                    </td>
                    <td><input type="number" step="0.0000001" class="gate-num" [ngModel]="g.lat"
                      (ngModelChange)="setGateNumber(gi, 'lat', $event)" /></td>
                    <td><input type="number" step="0.0000001" class="gate-num" [ngModel]="g.lon"
                      (ngModelChange)="setGateNumber(gi, 'lon', $event)" /></td>
                    <td><input type="text" class="gate-photo" placeholder="gate-photos/xxx.jpg" [ngModel]="g.photo ?? ''"
                      (ngModelChange)="setGateField(gi, 'photo', $event)" /></td>
                    <td><button class="btn-icon danger" (click)="removeGate(gi)">x</button></td>
                  </tr>
                }
              </tbody>
            </table>
            <div class="gates-actions">
              <button class="btn-add" (click)="addGate()">+ Agregar puerta</button>
              <button class="btn-add" (click)="generateTemplate()">Generar plantilla (todas las estaciones)</button>
              <button class="btn-download" (click)="downloadGates()">Descargar gates.json</button>
              <label class="btn-upload">
                Cargar gates.json
                <input type="file" accept=".json,application/json" (change)="loadGatesFile($event)" hidden />
              </label>
              <label class="btn-upload">
                Cargar capturas
                <input type="file" accept=".json,application/json" (change)="loadCapturesFile($event)" hidden />
              </label>
            </div>
            @if (importError()) {
              <p class="hint error">{{ importError() }}</p>
            }
            @if (captureError()) {
              <p class="hint error">{{ captureError() }}</p>
            }
            @if (captures().length) {
              <p class="hint">{{ captures().length }} captura(s) cargada(s) — disponibles en la columna "Captura" de cada fila.</p>
            }
            <p class="hint">
              "Cargar capturas" carga un <code>capturas.json</code> descargado desde la herramienta
              de campo (<code>?page=gate-capture</code> en stage) — una sola puerta caminada puede
              asignarse a varias rutas que la comparten, eligiéndola en la columna "Captura" de cada fila.
            </p>
            <p class="hint">
              "Cargar gates.json" reemplaza esta tabla con el contenido de un archivo descargado antes —
              para seguir llenando puertas otro día sin perder lo ya hecho.
            </p>
            <p class="hint">
              "Generar plantilla" agrega una fila sin coordenadas por cada ruta que para en cada estación
              (ida y vuelta = 2 puertas, norte y sur; rutas de un solo sentido = 1) — para que solo falte
              rellenar lat/lon al caminar cada estación. Una fila sin coordenadas (0, 0) no se descarga:
              nunca se exporta una puerta inventada.
            </p>
            <p class="hint">
              El mapa de cada estación (la imagen, no esta tabla) se genera aparte con
              <code>npm run gen:gate-maps</code> — agrega la puerta aquí primero, descarga, y avisa para regenerar el mapa.
            </p>
            <p class="hint">
              "Foto" casi nunca hace falta llenarla: toda puerta con etiqueta "Embarque Norte 1/2/3" o
              "Embarque Sur 1/2/3" ya muestra automáticamente la foto de esa señalización (son iguales
              en toda la red — ver <code>genericPhotoFor</code> en <code>gates.ts</code>). Usa este campo
              solo para una puerta que necesite una foto distinta a la estándar.
            </p>
          </div>
        }
      </div>

      <!-- Route cards -->
      <div class="route-list">
        @for (route of routes(); track route.id; let ri = $index) {
          <div class="route-card">
            <div class="route-header" (click)="toggleExpanded(route.id)">
              <span class="route-badge" [style.background]="route.color">{{ route.name }}</span>
              <span class="route-type">{{ route.type }}</span>
              <span class="route-meta">
                @if (route.variants?.length) {
                  {{ route.variants!.length }} variantes
                } @else {
                  {{ route.stations.length }} paradas
                  @if (route.stationsNorthbound) { | {{ route.stationsNorthbound.length }} S-N }
                }
              </span>
              <span>{{ expanded().has(route.id) ? 'v' : '>' }}</span>
            </div>

            @if (expanded().has(route.id)) {
              <div class="route-body">

                <!-- Color + bidirectional -->
                <div class="prop-row">
                  <label>Color</label>
                  <input type="color" [ngModel]="route.color" (ngModelChange)="setColor(ri, $event)" />
                  <code>{{ route.color }}</code>
                </div>
                <div class="prop-row">
                  <label>Bidireccional</label>
                  <input type="checkbox" [ngModel]="route.bidirectional"
                    (ngModelChange)="setBidirectional(ri, $event)" />
                  <span class="hint">{{ route.bidirectional ? 'Si' : 'No' }}</span>
                </div>

                <!-- Variants toggle -->
                <div class="prop-row">
                  <label>Variantes</label>
                  <input type="checkbox" [ngModel]="!!route.variants"
                    (ngModelChange)="toggleVariants(ri, $event)" />
                  <span class="hint">Horarios con paradas distintas por franja horaria</span>
                </div>

                <!-- VARIANT MODE -->
                @if (route.variants) {
                  @for (variant of route.variants; track $index; let vi = $index) {
                    <div class="variant-card">
                      <div class="variant-header">
                        <span class="section-label">Variante {{ vi + 1 }}</span>
                        <button class="btn-icon danger" (click)="removeVariant(ri, vi)">Eliminar variante</button>
                      </div>

                      <div class="section-label small">Paradas ({{ variant.stations.length }})</div>
                      <div class="editable-stations">
                        @for (stId of variant.stations; track $index; let si = $index) {
                          <div class="station-chip">
                            <span class="chip-num">{{ si + 1 }}</span>
                            <span class="chip-name">{{ stationName(stId) }}</span>
                            <div class="chip-actions">
                              <button class="btn-icon" [disabled]="si === 0"
                                (click)="moveVariantStation(ri, vi, si, -1)">up</button>
                              <button class="btn-icon" [disabled]="si === variant.stations.length - 1"
                                (click)="moveVariantStation(ri, vi, si, 1)">dn</button>
                              <button class="btn-icon danger"
                                (click)="removeVariantStation(ri, vi, si)">x</button>
                            </div>
                          </div>
                        }
                        <div class="add-station-row">
                          <select (change)="addVariantStation(ri, vi, $event)">
                            <option value="">+ Agregar parada</option>
                            @for (st of stationsNotIn(variant.stations); track st.id) {
                              <option [value]="st.id">{{ st.name }}</option>
                            }
                          </select>
                        </div>
                      </div>

                      <div class="section-label small">Horarios</div>
                      <table class="schedule-table">
                        <thead><tr>
                          @for (d of allDays; track d) { <th>{{ dayLabels[d] }}</th> }
                          <th>Desde</th><th>Hasta</th><th></th>
                        </tr></thead>
                        <tbody>
                          @for (sched of variant.schedules; track $index; let si = $index) {
                            <tr>
                              @for (d of allDays; track d) {
                                <td><input type="checkbox" [ngModel]="sched.days.includes(d)"
                                  (ngModelChange)="toggleVariantDay(ri, vi, si, d, $event)" /></td>
                              }
                              <td><input type="time" [ngModel]="sched.start"
                                (ngModelChange)="setVariantSchedField(ri, vi, si, 'start', $event)" /></td>
                              <td><input type="time" [ngModel]="sched.end"
                                (ngModelChange)="setVariantSchedField(ri, vi, si, 'end', $event)" /></td>
                              <td><button class="btn-icon danger" (click)="removeVariantSched(ri, vi, si)">x</button></td>
                            </tr>
                          }
                        </tbody>
                      </table>
                      <button class="btn-add" (click)="addVariantSched(ri, vi)">+ Agregar horario</button>
                    </div>
                  }
                  <button class="btn-add-variant" (click)="addVariant(ri)">+ Agregar variante</button>

                } @else {
                  <!-- STANDARD MODE: stations + optional asymmetric + schedules -->

                  <div class="section-header">
                    <span class="section-label">
                      @if (route.stationsNorthbound) { Norte a Sur } @else { Paradas }
                      ({{ route.stations.length }})
                    </span>
                    @if (route.bidirectional) {
                      <label class="asymmetric-toggle">
                        <input type="checkbox" [ngModel]="!!route.stationsNorthbound"
                          (ngModelChange)="toggleAsymmetric(ri, $event)" />
                        Paradas distintas por sentido
                      </label>
                    }
                  </div>
                  <div class="editable-stations">
                    @for (stId of route.stations; track $index; let si = $index) {
                      <div class="station-chip">
                        <span class="chip-num">{{ si + 1 }}</span>
                        <span class="chip-name">{{ stationName(stId) }}</span>
                        <div class="chip-actions">
                          <button class="btn-icon" [disabled]="si === 0"
                            (click)="moveStation(ri, 'stations', si, -1)">up</button>
                          <button class="btn-icon" [disabled]="si === route.stations.length - 1"
                            (click)="moveStation(ri, 'stations', si, 1)">dn</button>
                          <button class="btn-icon danger"
                            (click)="removeStation(ri, 'stations', si)">x</button>
                        </div>
                      </div>
                    }
                    <div class="add-station-row">
                      <select (change)="addStation(ri, 'stations', $event)">
                        <option value="">+ Agregar parada</option>
                        @for (st of stationsNotIn(route.stations); track st.id) {
                          <option [value]="st.id">{{ st.name }}</option>
                        }
                      </select>
                    </div>
                  </div>

                  @if (route.stationsNorthbound) {
                    <div class="section-label">Sur a Norte ({{ route.stationsNorthbound.length }})</div>
                    <div class="editable-stations">
                      @for (stId of route.stationsNorthbound; track $index; let si = $index) {
                        <div class="station-chip">
                          <span class="chip-num">{{ si + 1 }}</span>
                          <span class="chip-name">{{ stationName(stId) }}</span>
                          <div class="chip-actions">
                            <button class="btn-icon" [disabled]="si === 0"
                              (click)="moveStation(ri, 'stationsNorthbound', si, -1)">up</button>
                            <button class="btn-icon" [disabled]="si === route.stationsNorthbound!.length - 1"
                              (click)="moveStation(ri, 'stationsNorthbound', si, 1)">dn</button>
                            <button class="btn-icon danger"
                              (click)="removeStation(ri, 'stationsNorthbound', si)">x</button>
                          </div>
                        </div>
                      }
                      <div class="add-station-row">
                        <select (change)="addStation(ri, 'stationsNorthbound', $event)">
                          <option value="">+ Agregar parada</option>
                          @for (st of stationsNotIn(route.stationsNorthbound); track st.id) {
                            <option [value]="st.id">{{ st.name }}</option>
                          }
                        </select>
                      </div>
                    </div>
                  }

                  <div class="section-label">Horarios</div>
                  <table class="schedule-table">
                    <thead><tr>
                      @for (d of allDays; track d) { <th>{{ dayLabels[d] }}</th> }
                      <th>Desde</th><th>Hasta</th><th></th>
                    </tr></thead>
                    <tbody>
                      @for (sched of route.schedules; track $index; let si = $index) {
                        <tr>
                          @for (d of allDays; track d) {
                            <td><input type="checkbox" [ngModel]="sched.days.includes(d)"
                              (ngModelChange)="toggleDay(ri, si, d, $event)" /></td>
                          }
                          <td><input type="time" [ngModel]="sched.start"
                            (ngModelChange)="setSchedField(ri, si, 'start', $event)" /></td>
                          <td><input type="time" [ngModel]="sched.end"
                            (ngModelChange)="setSchedField(ri, si, 'end', $event)" /></td>
                          <td><button class="btn-icon danger" (click)="removeSched(ri, si)">x</button></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                  <button class="btn-add" (click)="addSched(ri)">+ Agregar horario</button>
                }

              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    * { box-sizing: border-box; }
    .admin { font-family: system-ui, sans-serif; max-width: 1100px; margin: 0 auto; padding: 1rem; color: #222; background: #fff; min-height: 100vh; }
    header { display: flex; align-items: baseline; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; border-bottom: 2px solid #ddd; padding-bottom: .75rem; }
    h1 { margin: 0; font-size: 1.4rem; }
    .subtitle { color: #666; font-size: .85rem; flex: 1; }
    .header-actions { display: flex; gap: .5rem; align-items: center; }
    .btn-download { background: #2c3e50; color: #fff; border: none; padding: .4rem .9rem; border-radius: 6px; cursor: pointer; font-size: .85rem; }
    .btn-download:hover { background: #1a252f; }
    .btn-back { color: #555; font-size: .85rem; text-decoration: none; }
    .panel { border: 1px solid #ddd; border-radius: 8px; margin-bottom: 1rem; overflow: hidden; }
    .panel-header { display: flex; justify-content: space-between; padding: .6rem 1rem; background: #f4f4f4; cursor: pointer; font-size: .88rem; font-weight: 600; }
    .panel-header:hover { background: #ececec; }
    .panel-body { padding: .75rem 1rem; }
    .stations-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: .3rem; }
    .station-row { display: flex; align-items: center; gap: .5rem; }
    .st-id { font-size: .72rem; color: #888; background: #f0f0f0; border-radius: 3px; padding: .1rem .3rem; min-width: 140px; }
    .st-name-input { border: 1px solid #ddd; border-radius: 4px; padding: .2rem .4rem; font-size: .82rem; flex: 1; }
    .route-list { display: flex; flex-direction: column; gap: .5rem; }
    .route-card { border: 1px solid #ddd; border-radius: 8px; overflow: hidden; }
    .route-header { display: flex; align-items: center; gap: .75rem; padding: .6rem 1rem; cursor: pointer; background: #f8f8f8; user-select: none; }
    .route-header:hover { background: #f0f0f0; }
    .route-badge { color: #fff; padding: .15rem .5rem; border-radius: 4px; font-size: .8rem; font-weight: 600; }
    .route-type { color: #888; font-size: .8rem; text-transform: uppercase; }
    .route-meta { color: #aaa; font-size: .75rem; flex: 1; }
    .route-body { padding: 1rem; display: flex; flex-direction: column; gap: .75rem; }
    .prop-row { display: flex; align-items: center; gap: .75rem; }
    .prop-row label { min-width: 110px; font-size: .85rem; font-weight: 500; color: #555; }
    .hint { font-size: .8rem; color: #888; }
    .section-header { display: flex; align-items: center; gap: 1rem; }
    .section-label { font-size: .8rem; font-weight: 600; color: #555; text-transform: uppercase; letter-spacing: .04em; }
    .section-label.small { font-size: .75rem; }
    .asymmetric-toggle { display: flex; align-items: center; gap: .35rem; font-size: .8rem; color: #3498db; cursor: pointer; }
    .variant-card { border: 1px solid #c8d8f0; border-radius: 6px; padding: .75rem; background: #f5f9ff; display: flex; flex-direction: column; gap: .5rem; }
    .variant-header { display: flex; align-items: center; justify-content: space-between; }
    .btn-add-variant { background: #3498db; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: .82rem; padding: .35rem .8rem; align-self: flex-start; }
    .btn-add-variant:hover { background: #2980b9; }
    .editable-stations { border: 1px solid #e8e8e8; border-radius: 6px; padding: .4rem; background: #fafafa; display: flex; flex-direction: column; gap: .15rem; }
    .station-chip { display: flex; align-items: center; gap: .4rem; padding: .15rem .3rem; border-radius: 4px; }
    .station-chip:hover { background: #eef0ff; }
    .chip-num { font-size: .7rem; color: #aaa; min-width: 1.6rem; text-align: right; }
    .chip-name { font-size: .8rem; color: #333; flex: 1; }
    .chip-actions { display: flex; gap: .2rem; }
    .btn-icon { background: #fff; border: 1px solid #ddd; border-radius: 4px; cursor: pointer; font-size: .7rem; padding: .1rem .4rem; color: #555; }
    .btn-icon:hover:not([disabled]) { background: #eee; }
    .btn-icon[disabled] { opacity: .3; cursor: default; }
    .btn-icon.danger { color: #c0392b; border-color: #f5c6c6; }
    .btn-icon.danger:hover:not([disabled]) { background: #fdecea; }
    .add-station-row { margin-top: .25rem; }
    .add-station-row select { font-size: .8rem; border: 1px dashed #bbb; border-radius: 4px; padding: .2rem .4rem; color: #555; background: #fff; width: 100%; }
    .schedule-table { width: 100%; border-collapse: collapse; font-size: .82rem; }
    .schedule-table th { background: #f0f0f0; padding: .3rem .4rem; text-align: center; font-size: .75rem; color: #555; font-weight: 600; }
    .schedule-table td { padding: .25rem .3rem; text-align: center; border-bottom: 1px solid #f0f0f0; }
    .schedule-table input[type=time] { border: 1px solid #ddd; border-radius: 4px; padding: .2rem .3rem; font-size: .8rem; width: 90px; }
    .btn-add { background: none; border: 1px dashed #bbb; border-radius: 6px; color: #555; cursor: pointer; font-size: .8rem; padding: .3rem .7rem; }
    .btn-add:hover { background: #f5f5f5; }
    .gates-table { width: 100%; border-collapse: collapse; font-size: .82rem; margin-bottom: .6rem; }
    .gates-table th { background: #f0f0f0; padding: .3rem .4rem; text-align: left; font-size: .72rem; color: #555; font-weight: 600; }
    .gates-table td { padding: .25rem .3rem; border-bottom: 1px solid #f0f0f0; }
    .gates-table select { font-size: .8rem; border: 1px solid #ddd; border-radius: 4px; padding: .2rem; max-width: 150px; }
    .gate-label { width: 190px; }
    .gate-paste { width: 130px; color: #888; }
    .gate-num { width: 100px; }
    .gate-label, .gate-paste, .gate-num, .gate-photo { border: 1px solid #ddd; border-radius: 4px; padding: .2rem .35rem; font-size: .8rem; }
    .gate-photo { width: 140px; }
    .gates-actions { display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
    .btn-upload { background: #fff; color: #2c3e50; border: 1px solid #2c3e50; padding: .4rem .9rem; border-radius: 6px; cursor: pointer; font-size: .85rem; }
    .btn-upload:hover { background: #f4f4f4; }
    .hint.error { color: #c0392b; }
  `],
})
export class AdminComponent {
  readonly allDays = ALL_DAYS;
  readonly dayLabels = DAY_LABELS;
  readonly showStations = signal(false);
  readonly showGates = signal(false);
  private _gates = signal<EditableGate[]>(gatesToRows());
  readonly gates = this._gates.asReadonly();
  readonly importError = signal('');

  private _captures = signal<GateCapture[]>([]);
  readonly captures = this._captures.asReadonly();
  readonly captureError = signal('');

  private _routes = signal<EditableRoute[]>(cloneRoutes());
  readonly routes = this._routes.asReadonly();
  readonly expanded = signal<Set<string>>(new Set());

  private _stations = signal<Station[]>(STATIONS.map(s => ({ ...s })));
  readonly editableStations = this._stations.asReadonly();

  stationName(id: string): string {
    return this._stations().find(s => s.id === id)?.name ?? id;
  }

  stationsNotIn(arr: string[]): Station[] {
    const set = new Set(arr);
    return this._stations().filter(s => !set.has(s.id));
  }

  toggleExpanded(id: string) {
    const s = new Set(this.expanded());
    s.has(id) ? s.delete(id) : s.add(id);
    this.expanded.set(s);
  }

  setStationName(si: number, name: string) {
    this._stations.update(ss => ss.map((s, i) => i === si ? { ...s, name } : s));
  }

  private update(fn: (rs: EditableRoute[]) => EditableRoute[]) {
    this._routes.update(fn);
  }

  // ── Route basic props ──
  setColor(ri: number, color: string) {
    this.update(rs => rs.map((r, i) => i === ri ? { ...r, color } : r));
  }

  setBidirectional(ri: number, val: boolean) {
    this.update(rs => rs.map((r, i) => i === ri ? { ...r, bidirectional: val } : r));
  }

  toggleAsymmetric(ri: number, checked: boolean) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      if (checked) return { ...r, stationsNorthbound: [...r.stations].reverse() };
      const { stationsNorthbound, ...rest } = r;
      return rest as EditableRoute;
    }));
  }

  // ── Variants ──
  toggleVariants(ri: number, checked: boolean) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      if (checked) return { ...r, variants: [{ stations: [], schedules: [{ days: ['lv' as DayGroup], start: '05:00', end: '09:00' }] }] };
      const { variants, ...rest } = r;
      return rest as EditableRoute;
    }));
  }

  addVariant(ri: number) {
    this.update(rs => rs.map((r, i) => i !== ri ? r : {
      ...r, variants: [...(r.variants ?? []), { stations: [], schedules: [{ days: ['lv' as DayGroup], start: '05:00', end: '09:00' }] }]
    }));
  }

  removeVariant(ri: number, vi: number) {
    this.update(rs => rs.map((r, i) => i !== ri ? r : {
      ...r, variants: (r.variants ?? []).filter((_, j) => j !== vi)
    }));
  }

  removeVariantStation(ri: number, vi: number, si: number) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => j !== vi ? v : {
        ...v, stations: v.stations.filter((_, k) => k !== si)
      });
      return { ...r, variants };
    }));
  }

  moveVariantStation(ri: number, vi: number, si: number, dir: -1 | 1) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => {
        if (j !== vi) return v;
        const arr = [...v.stations];
        const ti = si + dir;
        if (ti < 0 || ti >= arr.length) return v;
        [arr[si], arr[ti]] = [arr[ti], arr[si]];
        return { ...v, stations: arr };
      });
      return { ...r, variants };
    }));
  }

  addVariantStation(ri: number, vi: number, event: Event) {
    const sel = event.target as HTMLSelectElement;
    const id = sel.value;
    if (!id) return;
    sel.value = '';
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => j !== vi ? v : {
        ...v, stations: [...v.stations, id]
      });
      return { ...r, variants };
    }));
  }

  toggleVariantDay(ri: number, vi: number, si: number, day: DayGroup, checked: boolean) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => {
        if (j !== vi) return v;
        const schedules = v.schedules.map((s, k) => {
          if (k !== si) return s;
          const days = checked ? [...s.days, day] : s.days.filter(d => d !== day);
          return { ...s, days } as EditableSchedule;
        });
        return { ...v, schedules };
      });
      return { ...r, variants };
    }));
  }

  setVariantSchedField(ri: number, vi: number, si: number, field: 'start' | 'end', val: string) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => j !== vi ? v : {
        ...v, schedules: v.schedules.map((s, k) => k !== si ? s : { ...s, [field]: val })
      });
      return { ...r, variants };
    }));
  }

  addVariantSched(ri: number, vi: number) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => j !== vi ? v : {
        ...v, schedules: [...v.schedules, { days: ['lv' as DayGroup], start: '05:00', end: '09:00' }]
      });
      return { ...r, variants };
    }));
  }

  removeVariantSched(ri: number, vi: number, si: number) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const variants = (r.variants ?? []).map((v, j) => j !== vi ? v : {
        ...v, schedules: v.schedules.filter((_, k) => k !== si)
      });
      return { ...r, variants };
    }));
  }

  // ── Standard stations ──
  removeStation(ri: number, field: 'stations' | 'stationsNorthbound', si: number) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      return { ...r, [field]: (r[field] ?? []).filter((_, j) => j !== si) };
    }));
  }

  moveStation(ri: number, field: 'stations' | 'stationsNorthbound', si: number, dir: -1 | 1) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const arr = [...(r[field] ?? [])];
      const ti = si + dir;
      if (ti < 0 || ti >= arr.length) return r;
      [arr[si], arr[ti]] = [arr[ti], arr[si]];
      return { ...r, [field]: arr };
    }));
  }

  addStation(ri: number, field: 'stations' | 'stationsNorthbound', event: Event) {
    const sel = event.target as HTMLSelectElement;
    const id = sel.value;
    if (!id) return;
    sel.value = '';
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      return { ...r, [field]: [...(r[field] ?? []), id] };
    }));
  }

  // ── Standard schedules ──
  toggleDay(ri: number, si: number, day: DayGroup, checked: boolean) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      const schedules = r.schedules.map((s, j) => {
        if (j !== si) return s;
        const days = checked ? [...s.days, day] : s.days.filter(d => d !== day);
        return { ...s, days } as EditableSchedule;
      });
      return { ...r, schedules };
    }));
  }

  setSchedField(ri: number, si: number, field: 'start' | 'end', val: string) {
    this.update(rs => rs.map((r, i) => {
      if (i !== ri) return r;
      return { ...r, schedules: r.schedules.map((s, j) => j !== si ? s : { ...s, [field]: val }) };
    }));
  }

  addSched(ri: number) {
    this.update(rs => rs.map((r, i) => i !== ri ? r : {
      ...r, schedules: [...r.schedules, { days: ['lv' as DayGroup], start: '05:00', end: '23:00' }]
    }));
  }

  removeSched(ri: number, si: number) {
    this.update(rs => rs.map((r, i) => i !== ri ? r : {
      ...r, schedules: r.schedules.filter((_, j) => j !== si)
    }));
  }

  // ── Gates ──
  /** Routes that actually stop at this station — not every route serves every station. */
  routesAt(stationId: string): EditableRoute[] {
    return this._routes().filter(r =>
      r.stations.includes(stationId) ||
      r.stationsNorthbound?.includes(stationId) ||
      r.variants?.some(v => v.stations.includes(stationId))
    );
  }

  setGateField<K extends keyof EditableGate>(gi: number, field: K, value: EditableGate[K]) {
    this._gates.update(gs => gs.map((g, i) => {
      if (i !== gi) return g;
      const next = { ...g, [field]: value };
      if (field === 'stationId' && !this.routesAt(next.stationId).some(r => r.id === next.routeId)) {
        next.routeId = this.routesAt(next.stationId)[0]?.id ?? '';
      }
      return next;
    }));
  }

  setGateNumber(gi: number, field: 'lat' | 'lon', value: string) {
    this.setGateField(gi, field, Number(value));
  }

  /**
   * Parses either the Google Maps app format ("-12.1128450, -77.0260031") or the
   * Google Maps web share format (12°09'10.0"S 77°01'11.3"W).
   */
  private parseLatLon(value: string): { lat: number; lon: number } | null {
    const dms = [...value.matchAll(/(\d{1,3})°\s*(\d{1,2})'\s*(\d{1,2}(?:\.\d+)?)"?\s*([NSEW])/g)];
    if (dms.length === 2) {
      const toDecimal = ([, deg, min, sec, hemi]: RegExpMatchArray) => {
        const decimal = Number(deg) + Number(min) / 60 + Number(sec) / 3600;
        return hemi === 'S' || hemi === 'W' ? -decimal : decimal;
      };
      return { lat: toDecimal(dms[0]), lon: toDecimal(dms[1]) };
    }
    const parts = value.split(',').map(s => Number(s.trim()));
    if (parts.length === 2 && parts.every(n => !Number.isNaN(n))) return { lat: parts[0], lon: parts[1] };
    return null;
  }

  /** Splits a pasted coordinate (Google Maps app or web format) into the two number fields. */
  pasteLatLon(gi: number, value: string) {
    const parsed = this.parseLatLon(value);
    if (!parsed) return;
    this._gates.update(gs => gs.map((g, i) => i !== gi ? g : { ...g, lat: parsed.lat, lon: parsed.lon }));
  }

  addGate() {
    const stationId = this._stations()[0]?.id ?? '';
    this._gates.update(gs => [
      ...gs,
      { stationId, routeId: this.routesAt(stationId)[0]?.id ?? '', direction: 'N', label: '', lat: 0, lon: 0 },
    ]);
  }

  /** The one direction a non-bidirectional route runs, guessed from its first/last stop. */
  private routeDirection(r: EditableRoute): 'N' | 'S' {
    const stops = r.stations.length ? r.stations : (r.variants?.[0]?.stations ?? []);
    return stops.length < 2 ? 'N' : legDirection(stops[0], stops[stops.length - 1]);
  }

  private readonly ROUTE_TYPE_RANK: Record<string, number> = { troncal: 0, expreso: 1, lechucero: 2 };

  /** North-to-south by station, N before S, troncales before expresos before lechucero. */
  private sortGates(gates: EditableGate[]): EditableGate[] {
    const stationRank = new Map(this._stations().map((s, i) => [s.id, i]));
    const routeById = new Map(this._routes().map(r => [r.id, r]));
    return [...gates].sort((a, b) => {
      const sa = stationRank.get(a.stationId) ?? 0;
      const sb = stationRank.get(b.stationId) ?? 0;
      if (sa !== sb) return sa - sb;
      if (a.direction !== b.direction) return a.direction === 'N' ? -1 : 1;
      const ra = routeById.get(a.routeId);
      const rb = routeById.get(b.routeId);
      const ta = this.ROUTE_TYPE_RANK[ra?.type ?? ''] ?? 3;
      const tb = this.ROUTE_TYPE_RANK[rb?.type ?? ''] ?? 3;
      if (ta !== tb) return ta - tb;
      return (ra?.name ?? a.routeId).localeCompare(rb?.name ?? b.routeId);
    });
  }

  /**
   * Adds a blank (no coordinates) row for every station+route+direction not already covered —
   * round-trip routes get a N and a S gate, one-way routes get just the direction they run —
   * and sorts the whole table north-to-south, Norte before Sur, troncal before expreso before
   * lechucero. Existing rows (real or already-placeholder) are left untouched.
   */
  generateTemplate() {
    const existing = new Set(this._gates().map(g => `${g.stationId}|${g.routeId}|${g.direction}`));
    const placeholders: EditableGate[] = [];
    for (const st of this._stations()) {
      for (const r of this.routesAt(st.id)) {
        const directions: Array<'N' | 'S'> = r.bidirectional ? ['N', 'S'] : [this.routeDirection(r)];
        for (const direction of directions) {
          const key = `${st.id}|${r.id}|${direction}`;
          if (existing.has(key)) continue;
          existing.add(key);
          const label = direction === 'N' ? 'Embarque Norte ' : 'Embarque Sur ';
          placeholders.push({ stationId: st.id, routeId: r.id, direction, label, lat: 0, lon: 0 });
        }
      }
    }
    this._gates.update(gs => this.sortGates([...gs, ...placeholders]));
  }

  removeGate(gi: number) {
    this._gates.update(gs => gs.filter((_, i) => i !== gi));
  }

  /** Replaces the working table with a gates.json downloaded earlier — resuming across days. */
  loadGatesFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        this._gates.set(this.sortGates(rowsFromGatesRecord(parsed)));
        this.importError.set('');
      } catch {
        this.importError.set('No se pudo leer ese archivo como gates.json.');
      }
    };
    reader.readAsText(file);
  }

  /** Captures matching a row's station+direction, for the "Captura" selector. */
  capturesFor(stationId: string, direction: 'N' | 'S'): GateCapture[] {
    return this._captures().filter(c => c.stationId === stationId && c.direction === direction);
  }

  /** Fills a row's lat/lon from a "estación,lon" option picked in the "Captura" selector. */
  applyCapture(gi: number, value: string) {
    if (!value) return;
    const [lat, lon] = value.split(',').map(Number);
    this._gates.update(gs => gs.map((g, i) => (i !== gi ? g : { ...g, lat, lon })));
  }

  /** Loads a capturas.json downloaded from the ?page=gate-capture field tool. */
  loadCapturesFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        this._captures.set(Array.isArray(parsed) ? parsed : []);
        this.captureError.set('');
      } catch {
        this.captureError.set('No se pudo leer ese archivo como capturas.json.');
      }
    };
    reader.readAsText(file);
  }

  downloadGates() {
    const payload: Record<string, Gate> = {};
    for (const { stationId, routeId, direction, label, lat, lon, photo } of this._gates()) {
      if (lat === 0 && lon === 0) continue; // unfilled placeholder — never ship a made-up coordinate
      payload[`${stationId}|${routeId}|${direction}`] = photo ? { label, lat, lon, photo } : { label, lat, lon };
    }
    this.downloadJson(payload, 'gates.json');
  }

  // ── Export ──
  download() {
    this.downloadJson({ stations: this._stations(), routes: this._routes() }, 'routes.json');
  }

  private downloadJson(payload: unknown, filename: string) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
