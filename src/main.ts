import { bootstrapApplication } from '@angular/platform-browser';
import { showStartupError } from './app/startup';
import { useStartupProbe, waitForApi } from './app/startup-probe';
import { App } from './app/app';

async function start() {
  const splash = document.getElementById('dv-start');
  const isDemo = /^\/demo(?:\/|$)/.test(location.pathname);
  const isCallback = location.pathname.startsWith('/auth/callback');
  if (!isDemo && !isCallback) {
    const demo = splash?.querySelector<HTMLAnchorElement>('a[href="/demo"]');
    const status = splash?.querySelector('.dv-opening');
    if (demo) demo.hidden = false;
    // A quick session check should never be delayed by the splash.
    const hint = window.setTimeout(() => {
      if (status?.isConnected && !splash?.hasAttribute('data-failed'))
        status.textContent =
          'Starting DevVault can take about a minute. You can try the demo while you wait.';
    }, 4000);
    if (useStartupProbe) {
      const healthy = await waitForApi((attempt, total) => {
        window.clearTimeout(hint);
        if (status)
          status.textContent = `Still connecting. Retry ${attempt} of ${total} coming up…`;
      });
      window.clearTimeout(hint);
      if (!healthy) {
        showStartupError(
          'We couldn’t confirm the server is ready. Try again shortly or explore the demo.',
          'Try again',
        );
        return;
      }
      if (status) status.textContent = 'Checking your session…';
    }
  }
  const config = isDemo
    ? (await import('./app/demo/config')).demoConfig
    : (await import('./app/app.config')).appConfig;
  return bootstrapApplication(App, config);
}
start().catch(() => showStartupError());
