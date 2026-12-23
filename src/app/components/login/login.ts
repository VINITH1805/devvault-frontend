import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Showcase } from './showcase';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { OAuthProvider } from '../../models/auth.model';
import { Auth } from '../../services/auth';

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
  loadingProviders = signal(true);
  redirectingProvider = signal<OAuthProvider | null>(null);
  errorMessage = signal<string | null>(null);
  apiOffline = signal(false);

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
    this.loadingProviders.set(true);
    this.apiOffline.set(false);

    this.auth
      .getProviders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.providers.set(list);
          this.loadingProviders.set(false);
        },
        error: () => {
          // Fallback so buttons remain visible even if Render is waking up
          this.providers.set(['github', 'google']);
          this.apiOffline.set(true);
          this.loadingProviders.set(false);
        },
      });
  }

  signIn(provider: OAuthProvider): void {
    this.errorMessage.set(null);
    this.redirectingProvider.set(provider);
    this.auth.loginWith(provider);
  }
}
