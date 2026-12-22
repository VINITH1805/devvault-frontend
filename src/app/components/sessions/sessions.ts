import { describeDevice } from './device-label';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { catchError, finalize, of, EMPTY } from 'rxjs';
import { ActiveSession } from '../../models/auth.model';
import { Auth } from '../../services/auth';
import { Toast } from '../../services/toast';

@Component({
  selector: 'app-sessions',
  imports: [CommonModule],
  templateUrl: './sessions.html',
  styleUrl: './sessions.scss',
})
export class Sessions implements OnInit {
  private auth = inject(Auth);
  private toast = inject(Toast);

  sessions = signal<ActiveSession[]>([]);
  private destroyRef = inject(DestroyRef);
  readonly devices = computed(() =>
    this.sessions()
      .map((session) => ({ ...session, ...describeDevice(session.userAgent) }))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent)),
  );
  loading = signal(false);
  signingOut = signal(false);
  readonly busy = computed(() => this.loading() || this.revokingAll() || this.signingOut());
  revokingAll = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadSessions();
  }

  loadSessions(): void {
    if (this.busy()) return;
    this.loading.set(true);
    this.error.set(null);

    this.auth
      .getActiveSessions()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.error.set('Could not load active sessions.');
          return of([] as ActiveSession[]);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((items) => this.sessions.set(items));
  }

  logoutCurrent(): void {
    if (this.busy()) return;
    this.signingOut.set(true);
    this.auth.logout();
  }

  logoutAllDevices(): void {
    if (this.busy()) return;
    this.revokingAll.set(true);

    this.auth
      .logoutAll()
      .pipe(
        catchError(() => {
          this.toast.show('Signed out locally. Could not confirm logout on other devices.');
          return EMPTY;
        }),
        finalize(() => this.revokingAll.set(false)),
      )
      .subscribe(() => {
        this.toast.show('Signed out of all devices.');
      });
  }

  providerLabel(provider: string): string {
    const p = provider.toLowerCase();
    if (p === 'github') return 'GitHub';
    if (p === 'google') return 'Google';
    return provider;
  }
}
