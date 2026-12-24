import { sessionOrigin } from '../session-origin';
import { ProjectService } from './project';
import { Toast } from './toast';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  catchError,
  finalize,
  firstValueFrom,
  map,
  Observable,
  of,
  shareReplay,
  tap,
  Subject,
  takeUntil,
  defaultIfEmpty,
} from 'rxjs';
import { environment } from '../../environments/environment';
import {
  ActiveSession,
  AuthProvidersResponse,
  AuthTokenResponse,
  AuthUser,
  OAuthProvider,
} from '../models/auth.model';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private projects = inject(ProjectService);
  private toast = inject(Toast);
  private http = inject(HttpClient);
  private router = inject(Router);
  private readonly _accessToken = signal<string | null>(null);
  private readonly _user = signal<AuthUser | null>(null);

  private readonly sessionEnded = new Subject<void>();
  // Concurrent requests must share one rotating refresh token exchange.
  private refreshInFlight$: Observable<string | null> | null = null;

  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => !!this._accessToken() && !!this._user());

  // Runs once on app boot via provideAppInitializer
  async initializeSession(): Promise<void> {
    if (window.location.pathname.startsWith('/auth/callback')) return;
    await firstValueFrom(this.refreshSession(65_000));
  }

  getProviders(): Observable<OAuthProvider[]> {
    return this.http
      .get<AuthProvidersResponse>(`${sessionOrigin}/api/auth/providers`, { timeout: 15000 })
      .pipe(
        map((res) =>
          Array.isArray(res?.providers)
            ? res.providers.filter((provider) => provider === 'github' || provider === 'google')
            : [],
        ),
      );
  }

  // OAuth must start on Render, where the provider callback receives its correlation cookie.
  loginWith(provider: OAuthProvider): void {
    window.location.href = `${environment.apiUrl}/api/auth/login/${provider}`;
  }

  exchangeCode(code: string): Observable<AuthTokenResponse> {
    return this.http
      .post<AuthTokenResponse>(
        `${sessionOrigin}/api/auth/exchange`,
        { code },
        { withCredentials: true, timeout: 30000 },
      )
      .pipe(tap((res) => this.applySession(res)));
  }

  refreshSession(timeout = 20_000): Observable<string | null> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    this.refreshInFlight$ = this.http
      .post<AuthTokenResponse>(
        `${sessionOrigin}/api/auth/refresh`,
        {},
        { withCredentials: true, timeout },
      )
      .pipe(
        takeUntil(this.sessionEnded),
        tap((res) => this.applySession(res)),
        map((res) => res.accessToken),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        defaultIfEmpty(null),
        shareReplay(1),
      );

    return this.refreshInFlight$;
  }

  private checking = false;
  checkRemoteSession(): void {
    const token = this.getToken();
    if (!token || this.checking || this.refreshInFlight$ || document.hidden) return;
    this.checking = true;
    this.http
      .get<void>(sessionOrigin + '/api/auth/session-status', {
        withCredentials: true,
        timeout: 10000,
      })
      .pipe(
        takeUntil(this.sessionEnded),
        finalize(() => (this.checking = false)),
      )
      .subscribe({
        error: (error: HttpErrorResponse) => {
          // Ignore offline errors and responses for a session that already rotated.
          if (error.status !== 401 || token !== this.getToken() || this.refreshInFlight$) return;
          this.clearSession();
          this.toast.show('Your session ended. Please sign in again.');
          void this.router.navigate(['/login'], { replaceUrl: true });
        },
      });
  }

  getActiveSessions(): Observable<ActiveSession[]> {
    return this.http.get<ActiveSession[]>(`${sessionOrigin}/api/auth/sessions`, {
      withCredentials: true,
    });
  }

  logout(): void {
    this.http
      .post(`${sessionOrigin}/api/auth/logout`, {}, { withCredentials: true, timeout: 20000 })
      .pipe(
        catchError(() => {
          this.toast.show('Signed out locally. Server logout could not be confirmed.');
          return of(null);
        }),
        finalize(() => {
          this.clearSession();
          this.router.navigate(['/login'], { replaceUrl: true });
        }),
      )
      .subscribe();
  }

  logoutAll(): Observable<void> {
    return this.http
      .post<void>(
        `${sessionOrigin}/api/auth/logout-all`,
        {},
        { withCredentials: true, timeout: 20000 },
      )
      .pipe(
        finalize(() => {
          this.clearSession();
          this.router.navigate(['/login'], { replaceUrl: true });
        }),
      );
  }

  clearSession(): void {
    this.sessionEnded.next();
    this.projects.reset();
    this._accessToken.set(null);
    this._user.set(null);
    try {
      localStorage.removeItem('devvault_jwt');
    } catch {
      /* Storage may be blocked. */
    }
  }

  getToken(): string | null {
    return this._accessToken();
  }

  isAuthenticated(): boolean {
    return this.isLoggedIn();
  }

  getUserId(): string | null {
    return this._user()?.id ?? null;
  }

  private applySession(res: AuthTokenResponse): void {
    this._accessToken.set(res.accessToken);
    this._user.set(res.user);
  }
}
