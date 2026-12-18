import { Component, inject, signal } from '@angular/core';
import { ThemeService } from './theme.service';
import { LanguageSwitcherComponent } from './language-switcher.component';
import { I18nService } from '../i18n/i18n.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [LanguageSwitcherComponent],
  template: `
    <header>
      <button class="hamburger" (click)="menuOpen.set(!menuOpen())" [attr.aria-label]="i18n.t('header.menuAria')" [attr.aria-expanded]="menuOpen()">☰</button>
      <h1><a href="?">🚌 Metropolitano</a></h1>
      <app-language-switcher />
      <button
        class="theme-btn"
        (click)="theme.toggle()"
        [title]="theme.isLight() ? i18n.t('header.themeDark') : i18n.t('header.themeLight')"
        [attr.aria-label]="theme.isLight() ? i18n.t('header.themeDark') : i18n.t('header.themeLight')"
      >
        {{ theme.isLight() ? '🌙' : '☀️' }}
      </button>

      @if (menuOpen()) {
        <div class="menu-backdrop" (click)="menuOpen.set(false)"></div>
      }
      <nav class="menu" [class.open]="menuOpen()">
        <a href="?" (click)="menuOpen.set(false)">{{ i18n.t('header.home') }}</a>
        <a href="?page=rutas" (click)="menuOpen.set(false)">{{ i18n.t('header.routes') }}</a>
        <a href="?page=contacto" (click)="menuOpen.set(false)">{{ i18n.t('header.contact') }}</a>
        <a href="?page=nosotros" (click)="menuOpen.set(false)">{{ i18n.t('header.about') }}</a>
        <a href="?page=instalar" (click)="menuOpen.set(false)">{{ i18n.t('header.install') }}</a>
        <a [href]="tourHref()" (click)="menuOpen.set(false)">{{ i18n.t('header.tour') }}</a>
      </nav>
    </header>
  `,
  styles: [`
    header {
      position: relative;
      max-width: 600px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      padding: 0.75rem 1rem;
      border-bottom: 2px solid var(--c-primary);
      gap: 0.5rem;
    }
    h1 {
      flex: 1;
      text-align: center;
      font-size: 1.4rem;
      margin: 0;
    }
    h1 a {
      color: var(--c-primary);
      text-decoration: none;
    }
    .hamburger, .theme-btn {
      background: transparent;
      border: 1px solid var(--c-border);
      color: var(--c-text-muted);
      border-radius: 8px;
      padding: 0.3rem 0.5rem;
      font-size: 1rem;
      cursor: pointer;
      line-height: 1;
      flex-shrink: 0;
    }
    .hamburger:hover, .theme-btn:hover { border-color: var(--c-primary); color: var(--c-primary); }
    .menu-backdrop {
      position: fixed;
      inset: 0;
      z-index: 10;
    }
    .menu {
      position: absolute;
      top: 100%;
      left: 1rem;
      z-index: 20;
      display: flex;
      flex-direction: column;
      background: var(--c-surface);
      border: 1px solid var(--c-border);
      border-radius: 10px;
      overflow: hidden;
      max-height: 20rem;
      opacity: 0;
      transform-origin: top;
      transform: scaleY(0) translateY(-8px);
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.25s ease;
    }
    .menu.open {
      opacity: 1;
      transform: scaleY(1) translateY(0);
      pointer-events: auto;
    }
    .menu a {
      padding: 0.7rem 1.1rem;
      color: var(--c-text);
      text-decoration: none;
      border-bottom: 1px solid var(--c-border);
      white-space: nowrap;
    }
    .menu a:last-child { border-bottom: none; }
    .menu a:hover { background: var(--c-surface-2); }
  `],
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);
  readonly menuOpen = signal(false);

  // Keeps the current trip (if any) so the tour can also walk through the result-card
  // buttons (favorite, gate, Guíame, share) instead of always restarting on a blank form.
  tourHref(): string {
    const params = new URLSearchParams(window.location.search);
    const from = params.get('from');
    const to = params.get('to');
    const next = new URLSearchParams();
    if (from) next.set('from', from);
    if (to) next.set('to', to);
    next.set('tour', '1');
    return `?${next.toString()}`;
  }
}
