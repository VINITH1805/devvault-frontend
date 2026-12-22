import { InjectionToken } from '@angular/core';

export const DEMO_MODE = new InjectionToken<boolean>('Demo mode', {
  providedIn: 'root',
  factory: () => false,
});
