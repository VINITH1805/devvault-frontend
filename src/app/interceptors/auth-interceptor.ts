import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Auth } from '../services/auth';

const AUTH_SKIP_REFRESH = ['/api/auth/refresh', '/api/auth/exchange', '/api/auth/logout'];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const auth = inject(Auth);
  const router = inject(Router);
  const token = auth.getToken();

  const authReq = req.clone({
    withCredentials: true,
    ...(token ? { setHeaders: { Authorization: `Bearer ${token}` } } : {}),
  });

  return next(authReq).pipe(
    catchError((error: unknown) => {
      const shouldSkip = AUTH_SKIP_REFRESH.some((path) => req.url.includes(path));

      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || shouldSkip) {
        return throwError(() => error);
      }

      return auth.refreshSession().pipe(
        switchMap((newToken) => {
          if (!newToken) {
            router.navigate(['/login'], { replaceUrl: true });
            return throwError(() => error);
          }

          const retried = req.clone({
            withCredentials: true,
            setHeaders: { Authorization: `Bearer ${newToken}` },
          });
          return next(retried);
        })
      );
    })
  );
};