import {
  Component, input, output, signal, computed, effect, viewChild, ElementRef, inject,
} from '@angular/core';
import { Station } from '../models/route.model';
import { I18nService } from '../i18n/i18n.service';

// Accent-insensitive compare: "estadio unio" should still match "Estadio Unión".
const DIACRITICS = /[\u0300-\u036f]/g;
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(DIACRITICS, '');

let nextPickerId = 0;

@Component({
  selector: 'app-station-picker',
  standalone: true,
  template: `
    <div class="picker" (focusout)="onFocusOut($event)">
      <label [for]="inputId">{{ label() }}</label>
      <div class="picker-wrap">
        <input
          #inputRef
          [id]="inputId"
          type="text"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          role="combobox"
          aria-autocomplete="list"
          [attr.aria-expanded]="showList()"
          [attr.aria-controls]="listboxId"
          [placeholder]="i18n.t('station.placeholder')"
          [value]="inputValue()"
          (focus)="onFocus()"
          (input)="onInput($any($event.target).value)"
          (keydown.escape)="onEscape()"
        />
        @if (selectedId()) {
          <button class="picker-clear" (mousedown)="$event.preventDefault(); clear()" [title]="i18n.t('station.clearTitle')" [attr.aria-label]="i18n.t('station.clearTitle')">✕</button>
        }
      </div>
      @if (showList()) {
        <ul class="suggestions" [id]="listboxId" role="listbox">
          @for (s of filtered(); track s.id) {
            <li
              role="option"
              tabindex="0"
              [attr.aria-selected]="s.id === selectedId()"
              [class.active]="s.id === selectedId()"
              (mousedown)="$event.preventDefault(); select(s)"
              (keydown.enter)="select(s)"
              (keydown.space)="$event.preventDefault(); select(s)"
              (keydown.escape)="onEscape()"
            >{{ s.name }}</li>
          }
        </ul>
      }
    </div>
  `,
  styles: [`
    .picker { position: relative; margin-bottom: 0.75rem; }
    label {
      display: block;
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--c-text-muted);
      margin-bottom: 0.3rem;
    }
    .picker-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    input {
      width: 100%;
      background: var(--c-surface-2);
      color: var(--c-text);
      border: 1px solid var(--c-primary);
      border-radius: 8px;
      padding: 0.6rem 2.2rem 0.6rem 0.8rem;
      font-size: 1rem;
      box-sizing: border-box;
      &:focus { outline: 2px solid var(--c-primary); }
      &::placeholder { color: var(--c-text-muted); }
    }
    .picker-clear {
      position: absolute;
      right: 0.5rem;
      background: transparent;
      border: none;
      color: var(--c-text-muted);
      font-size: 0.85rem;
      cursor: pointer;
      line-height: 1;
      padding: 0.25rem;
      &:hover { color: var(--c-text); }
    }
    .suggestions {
      position: absolute;
      z-index: 100;
      top: calc(100% + 2px);
      left: 0; right: 0;
      background: var(--c-surface);
      border: 1px solid var(--c-primary);
      border-radius: 8px;
      margin: 0;
      padding: 0.25rem 0;
      list-style: none;
      max-height: 220px;
      overflow-y: auto;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      li {
        padding: 0.55rem 0.9rem;
        cursor: pointer;
        font-size: 0.95rem;
        color: var(--c-text);
        &:hover, &.active, &:focus { background: var(--c-primary); color: #fff; }
        &:focus { outline: 2px solid var(--c-text); outline-offset: -2px; }
      }
    }
  `],
})
export class StationPickerComponent {
  readonly i18n = inject(I18nService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly uid = `station-picker-${nextPickerId++}`;
  readonly inputId = `${this.uid}-input`;
  readonly listboxId = `${this.uid}-listbox`;

  label      = input<string>('');
  stations   = input<Station[]>([]);
  selectedId = input<string>('');
  stationChange = output<string>();

  inputValue = signal('');
  showList   = signal(false);
  inputRef   = viewChild<ElementRef<HTMLInputElement>>('inputRef');

  private selectedName = computed(() =>
    this.stations().find(s => s.id === this.selectedId())?.name ?? ''
  );

  filtered = computed(() => {
    const q = normalize(this.inputValue());
    if (!q) return this.stations();
    return this.stations().filter(s => normalize(s.name).includes(q));
  });

  constructor() {
    // Sync inputValue when selectedId changes externally (e.g. favorite applied, URL param)
    effect(() => {
      if (!this.showList()) this.inputValue.set(this.selectedName());
    });
  }

  onFocus() {
    this.inputValue.set('');
    this.showList.set(true);
  }

  onInput(val: string) {
    this.inputValue.set(val);
  }

  /** Fires on the wrapper, not just the input, so tabbing from the input into a suggestion
   *  (now keyboard-focusable) doesn't close the list before the suggestion can be activated. */
  onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) return;
    this.inputValue.set(this.selectedName());
    this.showList.set(false);
  }

  onEscape() {
    this.inputValue.set(this.selectedName());
    this.showList.set(false);
    this.inputRef()?.nativeElement.focus();
  }

  select(station: Station) {
    this.stationChange.emit(station.id);
    this.inputValue.set(station.name);
    this.showList.set(false);
  }

  clear() {
    this.stationChange.emit('');
    this.inputValue.set('');
  }
}
