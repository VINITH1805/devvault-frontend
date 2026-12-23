import { HttpErrorResponse } from '@angular/common/http';
import { retry, throwError, timeout, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Showcase } from './showcase';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { OAuthProvider } from '../../models/auth.model';
import { Auth } from '../../services/auth';

// Only retry the read-only provider lookup. Never replay rotating tokens or OAuth codes.
const RETRY_DELAYS = [5000, 15000, 45000];

function cooldownMs(error: unknown): number {
  if (!(error instanceof HttpErrorResponse)) return 0;
  const value = error.headers.get('Retry-After');
  const delay =
    value && /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value ?? '') - Date.now();
  if (Number.isFinite(delay) && delay > 0) return delay;
  return error.status === 429 ? 30000 : 0;
}

const ERROR_MESSAGES: Record<string, string> = {
  login_failed: 'Sign-in was cancelled or failed. Please try again.',
  missing_provider_id: 'Could not read your account ID from the provider.',
  unsupported_provider: 'That sign-in provider is not enabled.',
  account_conflict:
    'This email is already linked to a different provider account. Sign in with your original provider.',
  exchange_unavailable: 'We could not reach DevVault to finish signing in. Please try again.',
  exchange_failed: 'Your sign-in link expired or was already used. Please sign in again.',
};

@Component({
  selector: 'app-login',
  imports: [Showcase],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private auth = inject(Auth);
  private route = inject(ActivatedRoute);

  providers = signal<OAuthProvider[]>([]);
  loadingProviders = signal(false);
  redirectingProvider = signal<OAuthProvider | null>(null);
  errorMessage = signal<string | null>(null);
  readonly message = signal('');
  readonly coolingDown = signal(false);

  ngOnInit(): void {
    const errorKey = this.route.snapshot.queryParamMap.get('error');
    if (errorKey) {
      this.errorMessage.set(
        ERROR_MESSAGES[errorKey] ?? 'Unable to complete sign-in. Please try again.',
      );
    }

    this.loadProviders();
  }

  loadProviders(): void {
    if (this.loadingProviders() || this.coolingDown()) return;
    this.loadingProviders.set(true);
    this.message.set('Connecting to DevVault…');

    this.auth
      .getProviders()
      .pipe(
        retry({
          count: RETRY_DELAYS.length,
          delay: (error: unknown, attempt) => {
            if (
              !(error instanceof HttpErrorResponse) ||
              ![0, 408, 500, 502, 503, 504].includes(error.status) ||
              cooldownMs(error) ||
              error.headers.get('cf-mitigated') === 'challenge' ||
              navigator.onLine === false
            ) {
              return throwError(() => error);
            }
            this.message.set(
              `Still connecting. Automatic retry ${attempt} of ${RETRY_DELAYS.length}…`,
            );
            return timer(RETRY_DELAYS[attempt - 1]);
          },
        }),
        timeout({ first: 90000 }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => {
          this.providers.set(list);
          this.loadingProviders.set(false);
          this.message.set(
            list.length
              ? 'Choose an account to continue.'
              : 'No sign-in options are available. You can still explore the demo.',
          );
        },
        error: (error: unknown) => {
          this.loadingProviders.set(false);
          const wait = cooldownMs(error);
          if (wait) {
            this.message.set(
              'Sign-in is temporarily limited. You can explore the demo while you wait.',
            );
            this.coolingDown.set(true);
            timer(Math.min(wait, 2147483647))
              .pipe(takeUntilDestroyed(this.destroyRef))
              .subscribe(() => this.coolingDown.set(false));
          } else {
            this.message.set(
              navigator.onLine === false
                ? 'You appear to be offline. Check your connection and try again.'
                : 'We couldn’t reach the sign-in service. Try again or explore the demo.',
            );
          }
        },
      });
  }

  signIn(provider: OAuthProvider): void {
    this.errorMessage.set(null);
    this.redirectingProvider.set(provider);
    this.auth.loginWith(provider);
  }
}
