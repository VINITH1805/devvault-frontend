import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { DEMO_MODE } from './mode';
import { demoInterceptor } from './store';

// A separate application bootstrap keeps authentication, refresh and session polling out of the demo.
export const demoConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: APP_BASE_HREF, useValue: '/demo' },
    { provide: DEMO_MODE, useValue: true },
    provideHttpClient(withInterceptors([demoInterceptor])),
    provideRouter([
      {
        path: 'workspace',
        loadComponent: () => import('../components/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'history',
        loadComponent: () =>
          import('../components/vault-history/vault-history').then((m) => m.VaultHistory),
      },
      { path: '**', redirectTo: 'workspace' },
    ]),
  ],
};
