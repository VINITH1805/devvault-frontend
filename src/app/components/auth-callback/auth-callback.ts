import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, DOCUMENT, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Auth } from '../../services/auth';

@Component({
  selector: 'app-auth-callback',
  templateUrl: './auth-callback.html',
  styleUrl: './auth-callback.scss',
})
export class AuthCallback implements OnInit {
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(Auth);

  readonly hasStartupScreen = !!inject(DOCUMENT).getElementById('dv-start');
  statusText = signal('Preparing your workspace…');

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const error = params.get('error');
    const code = params.get('code');

    if (error) {
      this.router.navigate(['/login'], { queryParams: { error }, replaceUrl: true });
      return;
    }

    if (!code) {
      this.router.navigate(['/login'], {
        queryParams: { error: 'exchange_failed' },
        replaceUrl: true,
      });
      return;
    }

    this.auth
      .exchangeCode(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.statusText.set('Session ready. Opening workspace…');
          this.router.navigate(['/workspace'], { replaceUrl: true });
        },
        error: (err) => {
          const error =
            err.status === 0 || err.status >= 500 ? 'exchange_unavailable' : 'exchange_failed';
          this.router.navigate(['/login'], {
            queryParams: { error },
            replaceUrl: true,
          });
        },
      });
  }
}
