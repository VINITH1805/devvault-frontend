import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

async function start() {
  const splash = document.getElementById('dv-start');
  if (splash && ['/', '/login', '/login/'].includes(location.pathname)) {
    const demo = splash.querySelector('a');
    const status = splash.querySelector('p');
    if (demo) demo.hidden = false;
    // A quick session check should never be delayed by the splash.
    window.setTimeout(() => {
      if (status?.isConnected) status.textContent = 'Still connecting to DevVault…';
    }, 4000);
  }
  const config = /^\/demo(?:\/|$)/.test(location.pathname)
    ? (await import('./app/demo/config')).demoConfig
    : (await import('./app/app.config')).appConfig;
  return bootstrapApplication(App, config);
}
start().catch((err) => console.error(err));
