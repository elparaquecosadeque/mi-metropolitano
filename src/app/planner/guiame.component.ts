import { Component, OnDestroy, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { Route, RouteLeg, RouteOption } from '../models/route.model';
import { gateFor, legDirection } from '../data/gates';
import { stationPointFor } from '../data/station-points';
import { haversineMeters } from '../data/geo';
import { I18nService } from '../i18n/i18n.service';

const EXPLAINED_KEY = 'metro_guiame_explained';
const VOICE_KEY = 'metro_guiame_voice';
/** How close counts as "there" — same number for the pre-arrival and final checks, tune from real rides. */
const PROXIMITY_METERS = 100;
/** Consecutive matching GPS fixes required before trusting a trigger — one noisy fix shouldn't fire a notification. */
const DEBOUNCE_READINGS = 2;

type Phase = 'explainer' | 'checking' | 'riding' | 'finished';
type RideStatus = 'waiting' | 'gps-error' | 'one-away' | 'ok';
interface BoardingCheck {
  ok: boolean;
}

/**
 * Full-screen live trip companion: continuous geolocation for the whole itinerary (not the
 * one-shot check in gate-drawer.component.ts), warning before every alighting point including
 * transfers. Independent of GATE_LOCATION_ENABLED — see feature-flags.ts.
 *
 * Everything here stays on-device: no coordinate is ever sent to telemetry or any server.
 */
@Component({
  selector: 'app-guiame',
  standalone: true,
  template: `
    <div class="page">
      <div class="page-head">
        <button class="back-btn" (click)="stop()" [attr.aria-label]="i18n.t('gate.backAria')">{{ i18n.t('gate.back') }}</button>
        <span class="label">{{ i18n.t('guiame.headLabel') }}</span>
        <button
          class="voice-toggle"
          (click)="toggleVoice()"
          [attr.aria-pressed]="voiceEnabled()"
          [attr.aria-label]="voiceEnabled() ? i18n.t('guiame.voiceOnAria') : i18n.t('guiame.voiceOffAria')"
          [title]="voiceEnabled() ? i18n.t('guiame.voiceOnAria') : i18n.t('guiame.voiceOffAria')"
        >{{ voiceEnabled() ? '🔊' : '🔇' }}</button>
      </div>

      @if (phase() === 'explainer') {
        <div class="card explainer">
          <h2>{{ i18n.t('guiame.explainer.title') }}</h2>
          <p>{{ i18n.t('guiame.explainer.step1') }}</p>
          <p>{{ i18n.t('guiame.explainer.step2') }}</p>
          <p>{{ i18n.t('guiame.explainer.step3') }}</p>
          <p class="muted">{{ i18n.t('guiame.explainer.voiceHint') }}</p>
          <p class="muted">{{ i18n.t('guiame.explainer.privacy') }}</p>
          <div class="actions">
            <button class="primary" (click)="dismissExplainer()">{{ i18n.t('guiame.explainer.go') }}</button>
            <button class="secondary" (click)="stop()">{{ i18n.t('guiame.explainer.cancel') }}</button>
          </div>
        </div>
      }

      @if (phase() !== 'explainer') {
        @if (currentLeg(); as leg) {
          @if (totalLegs() > 1) {
            <div class="progress">{{ i18n.t('guiame.transferProgress', { n: legIndex() + 1, total: totalLegs() }) }}</div>
          }

          <div class="card">
            <div class="stations">
              <span class="boarding">📍 {{ leg.boardingStation.name }}</span>
              <span class="arrow">→</span>
              <span class="alighting">🏁 {{ leg.alightingStation.name }}</span>
            </div>
            <div class="route-badge" [style.background]="leg.route.color">{{ leg.route.name }}</div>

            @if (phase() === 'checking') {
              @if (boardingCheck(); as check) {
                @if (check.ok) {
                  <p class="status ok">{{ i18n.t('guiame.boardingCheck.ok') }}</p>
                } @else {
                  <p class="status warn">{{ i18n.t('guiame.boardingCheck.stationMismatch', { station: leg.boardingStation.name }) }}</p>
                }
                <button class="primary" (click)="continueFromCheck()">{{ i18n.t('guiame.boardingCheck.continueAnyway') }}</button>
              } @else {
                <p class="status">{{ i18n.t('guiame.boardingCheck.checking') }}</p>
              }
            }

            @if (phase() === 'riding') {
              @switch (rideStatus()) {
                @case ('waiting') { <p class="status">{{ i18n.t('guiame.waitingGps') }}</p> }
                @case ('gps-error') { <p class="status warn">{{ i18n.t('guiame.gpsRetry') }}</p> }
                @case ('one-away') { <p class="status warn">{{ i18n.t('guiame.oneStationAway', { station: leg.alightingStation.name }) }}</p> }
                @default { <p class="status ok">{{ i18n.t('guiame.toStation', { station: leg.alightingStation.name }) }}</p> }
              }
              @if (distanceMeters(); as d) {
                <p class="muted">{{ i18n.t('guiame.distanceHint', { n: d }) }}</p>
              }
              <button class="stop-btn" (click)="stop()">{{ i18n.t('guiame.stop') }}</button>
            }
          </div>
        }

        @if (phase() === 'finished') {
          <div class="card">
            <p class="status ok">{{ i18n.t('guiame.finishedTitle') }}</p>
            <button class="primary" (click)="stop()">{{ i18n.t('gate.back') }}</button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    :host { position: fixed; inset: 0; z-index: 900; }
    .page {
      position: absolute; inset: 0;
      background: var(--c-surface);
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
      padding: 0 0 1rem;
      animation: slide-in 0.3s cubic-bezier(.2,.8,.2,1);
    }
    @keyframes slide-in { from { transform: translateX(100%); } to { transform: translateX(0); } }
    @media (prefers-reduced-motion: reduce) { .page { animation: none; } }

    .page-head {
      display: flex; align-items: center; gap: 0.6rem;
      padding: 0.8rem 0.9rem 0.6rem;
      border-bottom: 1px solid var(--c-border);
    }
    .page-head .label { font-size: 0.78rem; font-weight: 700; color: var(--c-text-muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .back-btn {
      background: var(--c-surface-2); border: 1px solid var(--c-border); color: var(--c-text);
      font: inherit; font-weight: 600; font-size: 0.85rem;
      padding: 0.4rem 0.7rem; border-radius: 8px; line-height: 1;
    }
    .back-btn:hover { border-color: var(--c-primary); color: var(--c-primary); }
    .voice-toggle {
      margin-left: auto;
      background: var(--c-surface-2); border: 1px solid var(--c-border);
      font-size: 1rem; line-height: 1;
      padding: 0.4rem 0.55rem; border-radius: 8px; cursor: pointer;
    }
    .voice-toggle:hover { border-color: var(--c-primary); }

    .card {
      max-width: 480px; width: 100%;
      margin: 0 auto;
      padding: 0 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .card h2 { margin: 0; font-size: 1.15rem; line-height: 1.3; text-wrap: balance; }
    .card p { margin: 0; font-size: 0.9rem; line-height: 1.4; }
    .muted { color: var(--c-text-muted); font-size: 0.82rem; }

    .progress {
      max-width: 480px; width: 100%; margin: 0 auto; padding: 0 1rem;
      font-size: 0.78rem; font-weight: 700; color: var(--c-accent);
      text-transform: uppercase; letter-spacing: 0.04em;
    }

    .stations { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; font-size: 1rem; }
    .boarding  { color: var(--c-boarding); }
    .alighting { color: var(--c-alighting); }
    .arrow     { color: var(--c-text-muted); }

    .route-badge {
      display: inline-flex; align-items: center;
      padding: 0.25rem 0.75rem; border-radius: 20px;
      font-weight: bold; font-size: 0.9rem; width: fit-content; color: #fff;
    }

    .status { font-weight: 600; }
    .status.ok { color: var(--c-boarding); }
    .status.warn { color: var(--c-danger); }

    .actions { display: flex; gap: 0.5rem; }
    .primary, .secondary, .stop-btn {
      font: inherit; font-weight: 600; font-size: 0.88rem;
      padding: 0.6rem 0.8rem; border-radius: 10px; cursor: pointer;
    }
    .primary { flex: 1; background: var(--c-primary); color: #fff; border: none; }
    .secondary { flex: 1; background: transparent; color: var(--c-text-muted); border: 1px solid var(--c-border); }
    .stop-btn { align-self: flex-start; background: var(--c-surface-2); border: 1px solid var(--c-border); color: var(--c-danger); }
    .stop-btn:hover { border-color: var(--c-danger); }

    .explainer { gap: 0.8rem; padding-top: 1rem; }
  `],
})
export class GuiameComponent implements OnDestroy {
  readonly i18n = inject(I18nService);
  option = input.required<RouteOption>();
  closed = output<void>();

  phase = signal<Phase>('explainer');
  legIndex = signal(0);
  boardingCheck = signal<BoardingCheck | null>(null);
  rideStatus = signal<RideStatus>('waiting');
  distanceMeters = signal<number | null>(null);
  /** Opt-in, off by default — announcing stops aloud is only wanted by some riders. */
  voiceEnabled = signal<boolean>(typeof localStorage !== 'undefined' && localStorage.getItem(VOICE_KEY) === '1');

  readonly currentLeg = computed<RouteLeg | undefined>(() => this.option().legs[this.legIndex()]);
  readonly totalLegs = computed(() => this.option().legs.length);
  readonly isLastLeg = computed(() => this.legIndex() === this.totalLegs() - 1);

  private watchId: number | null = null;
  private wakeLock: { release(): Promise<void> } | null = null;
  private nearPrevCount = 0;
  private nearAlightCount = 0;
  private notifiedOneAway = false;
  private readonly onPopState = () => { this.cleanup(); this.closed.emit(); };

  constructor() {
    // No Router in this app, so a real page needs to push its own history entry to make the
    // device/browser back action close it instead of leaving the whole app (same as gate-drawer).
    history.pushState({ guiameView: true }, '');
    window.addEventListener('popstate', this.onPopState);

    afterNextRender(() => {
      if (localStorage.getItem(EXPLAINED_KEY)) this.beginTrip();
    });
  }

  ngOnDestroy() {
    window.removeEventListener('popstate', this.onPopState);
    this.cleanup();
  }

  private cleanup() {
    this.stopWatching();
    this.releaseWakeLock();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  toggleVoice() {
    const next = !this.voiceEnabled();
    this.voiceEnabled.set(next);
    localStorage.setItem(VOICE_KEY, next ? '1' : '0');
    if (!next && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  stop() {
    history.back();
  }

  dismissExplainer() {
    localStorage.setItem(EXPLAINED_KEY, '1');
    this.beginTrip();
  }

  private beginTrip() {
    this.requestNotificationPermission();
    this.acquireWakeLock();
    this.startLeg(0);
  }

  private startLeg(index: number) {
    this.legIndex.set(index);
    this.phase.set('checking');
    this.boardingCheck.set(null);
    this.rideStatus.set('waiting');
    this.distanceMeters.set(null);
    this.nearPrevCount = 0;
    this.nearAlightCount = 0;
    this.notifiedOneAway = false;
    this.runBoardingCheck();
  }

  /** Non-blocking: only informs, never prevents continuing — GPS is unreliable and gate data is sparse by design. */
  private runBoardingCheck() {
    const leg = this.currentLeg();
    if (!leg || !navigator.geolocation) {
      this.boardingCheck.set({ ok: true });
      return;
    }
    const direction = legDirection(leg.boardingStation.id, leg.alightingStation.id);
    const gate = gateFor(leg.boardingStation.id, leg.route.id, leg.alightingStation.id);
    const target = gate ?? stationPointFor(leg.boardingStation.id, direction, leg.route.id);
    if (!target) {
      this.boardingCheck.set({ ok: true });
      return;
    }
    const thresholdMeters = gate ? 60 : 250; // gate coords are hand-verified; the station point is a coarser fallback

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const meters = haversineMeters(pos.coords.latitude, pos.coords.longitude, target.lat, target.lon);
        this.boardingCheck.set({ ok: meters <= thresholdMeters });
      },
      () => this.boardingCheck.set({ ok: true }),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  continueFromCheck() {
    this.phase.set('riding');
    this.startWatching();
  }

  private startWatching() {
    this.stopWatching();
    if (!navigator.geolocation) {
      this.rideStatus.set('gps-error');
      return;
    }
    this.watchId = navigator.geolocation.watchPosition(
      (pos) => this.handlePosition(pos),
      () => this.rideStatus.set('gps-error'),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
  }

  private stopWatching() {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  }

  private handlePosition(pos: GeolocationPosition) {
    const leg = this.currentLeg();
    if (!leg) return;
    const direction = legDirection(leg.boardingStation.id, leg.alightingStation.id);
    const alight = stationPointFor(leg.alightingStation.id, direction, leg.route.id);
    if (!alight) return;

    const toAlight = haversineMeters(pos.coords.latitude, pos.coords.longitude, alight.lat, alight.lon);
    this.distanceMeters.set(Math.round(toAlight));

    if (toAlight <= PROXIMITY_METERS) {
      this.nearAlightCount++;
      this.rideStatus.set('one-away');
      if (this.nearAlightCount >= DEBOUNCE_READINGS) this.arriveAtLeg();
      return;
    }
    this.nearAlightCount = 0;

    const prevId = previousStopId(leg.route, leg.boardingStation.id, leg.alightingStation.id);
    const prevPoint = prevId ? stationPointFor(prevId, direction) : undefined;
    const nearPrev = prevPoint
      ? haversineMeters(pos.coords.latitude, pos.coords.longitude, prevPoint.lat, prevPoint.lon) <= PROXIMITY_METERS
      : false;

    if (nearPrev) {
      this.nearPrevCount++;
      this.rideStatus.set('one-away');
      if (this.nearPrevCount >= DEBOUNCE_READINGS && !this.notifiedOneAway) {
        this.notifiedOneAway = true;
        this.notify(this.i18n.t('guiame.oneStationAway', { station: leg.alightingStation.name }));
      }
    } else {
      this.nearPrevCount = 0;
      this.rideStatus.set('ok');
    }
  }

  private arriveAtLeg() {
    this.stopWatching();
    const leg = this.currentLeg();
    if (leg) this.notify(this.i18n.t('guiame.arrive', { station: leg.alightingStation.name }));
    if (this.isLastLeg()) {
      this.phase.set('finished');
      this.releaseWakeLock();
    } else {
      this.startLeg(this.legIndex() + 1);
    }
  }

  private async requestNotificationPermission() {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    try { await Notification.requestPermission(); } catch { /* best effort */ }
  }

  private notify(body: string) {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification(this.i18n.t('guiame.headLabel'), { body }); } catch { /* best effort */ }
    }
    navigator.vibrate?.([200, 100, 200]);
    this.speak(body);
  }

  /** Opt-in voice announcement for the same events as notify()'s other channels. Cancels
   *  anything still being read so a late "una estación de distancia" doesn't talk over,
   *  or get talked over by, the more urgent "bájate aquí". */
  private speak(text: string) {
    if (!this.voiceEnabled() || typeof speechSynthesis === 'undefined') return;
    try {
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = this.i18n.locale;
      speechSynthesis.speak(utterance);
    } catch { /* best effort, same philosophy as the other notify() channels */ }
  }

  private async acquireWakeLock() {
    try {
      this.wakeLock = (await (navigator as unknown as { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null; // unsupported or refused — best effort, tracking still works
    }
  }

  private releaseWakeLock() {
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }
}

/** Mirrors routing.service.ts's own variant/direction resolution just enough to find a leg's actual stop list. */
export function resolveStationsArray(route: Route, boardingId: string, alightingId: string): string[] {
  if (route.variants?.length) {
    for (const variant of route.variants) {
      const oi = variant.stations.indexOf(boardingId);
      const di = variant.stations.indexOf(alightingId);
      if (oi !== -1 && di !== -1 && oi < di) return variant.stations;
    }
  }
  if (route.bidirectional && route.stationsNorthbound) {
    const nb = route.stationsNorthbound;
    if (nb.indexOf(boardingId) !== -1 && nb.indexOf(alightingId) !== -1 && nb.indexOf(boardingId) < nb.indexOf(alightingId)) {
      return nb;
    }
  }
  return route.stations;
}

/** The stop immediately before the alighting station on this leg's actual path, or undefined for a 1-stop leg. */
export function previousStopId(route: Route, boardingId: string, alightingId: string): string | undefined {
  const stations = resolveStationsArray(route, boardingId, alightingId);
  const oi = stations.indexOf(boardingId);
  const di = stations.indexOf(alightingId);
  if (oi === -1 || di === -1 || oi === di) return undefined;
  const prevIndex = di + (di > oi ? -1 : 1);
  return prevIndex === oi ? undefined : stations[prevIndex];
}
