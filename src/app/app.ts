import { DEMO_MODE } from './demo/mode';
import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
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
    const updateChrome = (url: string) => {
      const clean = url.split('?')[0];
      this.showChrome.set(!clean.startsWith('/login') && !clean.startsWith('/auth/callback'));
    };

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => updateChrome(event.urlAfterRedirects));
  }
}
