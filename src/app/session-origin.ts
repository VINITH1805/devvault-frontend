import { environment } from '../environments/environment';

// Only the production site is approved by the API's Origin guard.
export const sessionOrigin =
  environment.production && location.origin === 'https://thedevvault.netlify.app'
    ? location.origin
    : new URL(environment.apiUrl).origin;
