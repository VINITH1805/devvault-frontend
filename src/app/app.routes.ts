import { Routes } from '@angular/router';

import { authGuard, guestGuard } from './guards/auth-guard';

export const routes: Routes = [
  { path: '', redirectTo: 'workspace', pathMatch: 'full' },
  {
    path: 'login',
    loadComponent: () => import('./components/login/login').then((m) => m.Login),
    canActivate: [guestGuard],
  },
  {
    path: 'auth/callback',
    loadComponent: () =>
      import('./components/auth-callback/auth-callback').then((m) => m.AuthCallback),
  },
  { path: 'dashboard', redirectTo: 'workspace', pathMatch: 'full' },
  {
    path: 'workspace',
    loadComponent: () => import('./components/dashboard/dashboard').then((m) => m.Dashboard),
    canActivate: [authGuard],
  },
  {
    path: 'history',
    loadComponent: () =>
      import('./components/vault-history/vault-history').then((m) => m.VaultHistory),
    canActivate: [authGuard],
  },
  {
    path: 'sessions',
    loadComponent: () => import('./components/sessions/sessions').then((m) => m.Sessions),
    canActivate: [authGuard],
  },
  { path: '**', redirectTo: 'workspace' },
];
