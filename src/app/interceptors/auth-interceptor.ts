import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Auth } from '../services/auth';

const AUTH_SKIP_REFRESH = new Set([
  '/api/auth/providers',
  '/api/auth/refresh',
  '/api/auth/exchange',
  '/api/auth/logout',
]);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const url = new URL(req.url, document.baseURI);
  if (url.origin !== new URL(environment.apiUrl).origin || !url.pathname.startsWith('/api/')) {
    return next(req);
  }

  // A background status check must never trigger a refresh or replay.
  if (url.pathname === '/api/auth/session-status') return next(req);
  const auth = inject(Auth);
  const userId = auth.getUserId();
  const router = inject(Router);
  const token = auth.getToken();

  const authReq = req.clone({
    withCredentials: true,
    ...(token ? { setHeaders: { Authorization: `Bearer ${token}` } } : {}),
  });

  return next(authReq).pipe(
    catchError((error: unknown) => {
      const shouldSkip = AUTH_SKIP_REFRESH.has(url.pathname);

      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        shouldSkip ||
        !token ||
        !auth.getToken()
      ) {
        return throwError(() => error);
      }

      return auth.refreshSession().pipe(
        switchMap((newToken) => {
          if (!newToken || auth.getUserId() !== userId) {
            if (newToken) auth.clearSession();
            router.navigate(['/login'], { replaceUrl: true });
            return throwError(() => error);
          }

          const retried = req.clone({
            withCredentials: true,
            setHeaders: { Authorization: `Bearer ${newToken}` },
          });
          return next(retried);
        }),
      );
    }),
  );
};
