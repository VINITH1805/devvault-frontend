import { sessionOrigin } from '../session-origin';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, of, switchMap, throwError } from 'rxjs';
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
  const directApi =
    url.origin === new URL(environment.apiUrl).origin && url.pathname.startsWith('/api/');
  // Only these two proxy routes require bearer authentication and 401 replay.
  const protectedSession =
    url.origin === sessionOrigin &&
    (url.pathname === '/api/auth/sessions' || url.pathname === '/api/auth/logout-all');
  if (!directApi && !protectedSession) {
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
    timeout: req.timeout ?? 120000,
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

      // A late 401 may refer to a token that another request already refreshed.
      if (auth.getUserId() !== userId) return throwError(() => error);
      const current = auth.getToken();
      const replacement = current === token ? auth.refreshSession() : of(current);
      return replacement.pipe(
        switchMap((newToken) => {
          if (!newToken || auth.getUserId() !== userId) {
            if (newToken) auth.clearSession();
            router.navigate(['/login'], { replaceUrl: true });
            return throwError(() => error);
          }

          const retried = authReq.clone({
            withCredentials: true,
            setHeaders: { Authorization: `Bearer ${newToken}` },
          });
          return next(retried);
        }),
      );
    }),
  );
};
