import { bootstrapApplication } from '@angular/platform-browser';
import { showStartupError } from './app/startup';
import { App } from './app/app';

async function start() {
  const splash = document.getElementById('dv-start');
  if (splash && !/^\/(?:demo|auth\/callback)(?:\/|$)/.test(location.pathname)) {
    const demo = splash.querySelector<HTMLAnchorElement>('a[href="/demo"]');
    const status = splash.querySelector('.dv-opening');
    if (demo) demo.hidden = false;
    // A quick session check should never be delayed by the splash.
    window.setTimeout(() => {
      if (status?.isConnected && !splash.hasAttribute('data-failed'))
        status.textContent =
          'Starting DevVault can take about a minute. You can try the demo while you wait.';
    }, 4000);
  }
  const config = /^\/demo(?:\/|$)/.test(location.pathname)
    ? (await import('./app/demo/config')).demoConfig
    : (await import('./app/app.config')).appConfig;
  return bootstrapApplication(App, config);
}
start().catch(() => showStartupError());
