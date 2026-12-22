import {
  ApplicationConfig,
  DestroyRef,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './interceptors/auth-interceptor';
import { Auth } from './services/auth';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAppInitializer(() => {
      const auth = inject(Auth);
      const check = () => auth.checkRemoteSession();
      const timer = window.setInterval(check, 30000);
      window.addEventListener('focus', check);
      document.addEventListener('visibilitychange', check);
      inject(DestroyRef).onDestroy(() => {
        window.clearInterval(timer);
        window.removeEventListener('focus', check);
        document.removeEventListener('visibilitychange', check);
      });
      return auth.initializeSession();
    }),
  ],
};
