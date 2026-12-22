import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

async function start() {
  const config = /^\/demo(?:\/|$)/.test(location.pathname)
    ? (await import('./app/demo/config')).demoConfig
    : (await import('./app/app.config')).appConfig;
  return bootstrapApplication(App, config);
}
start().catch((err) => console.error(err));
