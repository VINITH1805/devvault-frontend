import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { catchError, finalize, of } from 'rxjs';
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
  loading = signal(true);
  revokingAll = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadSessions();
  }

  loadSessions(): void {
    this.loading.set(true);
    this.error.set(null);

    this.auth
      .getActiveSessions()
      .pipe(
        catchError(() => {
          this.error.set('Could not load active sessions.');
          return of([] as ActiveSession[]);
        }),
        finalize(() => this.loading.set(false))
      )
      .subscribe((items) => this.sessions.set(items));
  }

  logoutCurrent(): void {
    this.auth.logout();
  }

  logoutAllDevices(): void {
    if (this.revokingAll()) return;
    this.revokingAll.set(true);

    this.auth
      .logoutAll()
      .pipe(
        catchError(() => {
          this.toast.show('Could not revoke all sessions. Try again.');
          return of(void 0);
        }),
        finalize(() => this.revokingAll.set(false))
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