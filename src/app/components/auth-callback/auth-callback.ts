import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Auth } from '../../services/auth';

@Component({
  selector: 'app-auth-callback',
  templateUrl: './auth-callback.html',
  styleUrl: './auth-callback.scss',
})
export class AuthCallback implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(Auth);

  statusText = signal('Completing secure sign-in…');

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

    this.auth.exchangeCode(code).subscribe({
      next: () => {
        this.statusText.set('Session ready. Opening workspace…');
        this.router.navigate(['/dashboard'], { replaceUrl: true });
      },
      error: () => {
        this.router.navigate(['/login'], {
          queryParams: { error: 'exchange_failed' },
          replaceUrl: true,
        });
      },
    });
  }
}