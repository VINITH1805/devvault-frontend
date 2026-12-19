import { Routes } from '@angular/router';
import { AuthCallback } from './components/auth-callback/auth-callback';
import { Dashboard } from './components/dashboard/dashboard';
import { Login } from './components/login/login';
import { Sessions } from './components/sessions/sessions';
import { VaultHistory } from './components/vault-history/vault-history';
import { authGuard, guestGuard } from './guards/auth-guard';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'login', component: Login, canActivate: [guestGuard] },
  { path: 'auth/callback', component: AuthCallback },
  { path: 'dashboard', component: Dashboard, canActivate: [authGuard] },
  { path: 'history', component: VaultHistory, canActivate: [authGuard] },
  { path: 'sessions', component: Sessions, canActivate: [authGuard] },
  { path: '**', redirectTo: 'dashboard' },
];