import { DEMO_MODE } from '../../demo/mode';
import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  inject,
  viewChild,
  ElementRef,
  HostListener,
  signal,
} from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { Auth } from '../../services/auth';

@Component({
  selector: 'app-navbar',
  imports: [RouterModule, CommonModule],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
})
export class Navbar {
  readonly demo = inject(DEMO_MODE);
  private router = inject(Router);
  authService = inject(Auth);

  readonly imageFailed = signal(false);
  private account = viewChild<ElementRef<HTMLDetailsElement>>('account');

  @HostListener('document:click', ['$event'])
  @HostListener('document:focusin', ['$event'])
  dismissOutside(event: Event): void {
    const panel = this.account()?.nativeElement;
    if (panel?.open && !event.composedPath().includes(panel)) this.closeAccount();
  }

  closeAccount(restoreFocus = false): void {
    const panel = this.account()?.nativeElement;
    if (!panel?.open) return;
    panel.open = false;
    if (restoreFocus) panel.querySelector('summary')?.focus();
  }

  readonly initials = computed(() => {
    const u = this.authService.user();
    const source = (u?.name || u?.username || 'DV').trim();
    const parts = source.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  });

  readonly displayName = computed(() => {
    const u = this.authService.user();
    return u?.username || u?.name || 'Developer';
  });

  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  logout(): void {
    this.authService.logout();
  }
}
