import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DEMO_MODE } from './demo/mode';
import { Component, DOCUMENT, inject, signal } from '@angular/core';
import { showStartupError } from './startup';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';

import { Navbar } from './components/navbar/navbar';
import { Toast } from './services/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly demo = inject(DEMO_MODE);
  private router = inject(Router);
  showChrome = signal(false);
  private toastService = inject(Toast);
  toastMessage = this.toastService.message;

  constructor() {
    const doc = inject(DOCUMENT);
    const updateChrome = (url: string) => {
      const clean = url.split('?')[0];
      const callback = clean.startsWith('/auth/callback');
      this.showChrome.set(!clean.startsWith('/login') && !callback);
      // Keep the original loading screen through the code exchange and lazy route load.
      if (!callback) doc.getElementById('dv-start')?.remove();
    };

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) updateChrome(event.urlAfterRedirects);
      if (event instanceof NavigationError) {
        if (doc.getElementById('dv-start')) showStartupError();
        else this.toastService.show('Could not open that page. Refresh and try again.');
      }
    });
  }
}
