// Dynamic imports can fail after deployment or a network interruption.
export function showStartupError(
  message = 'DevVault could not finish loading. Check your connection and try again.',
  retryLabel = 'Return to sign in',
): void {
  const splash = document.getElementById('dv-start');
  if (!splash) return;
  splash.dataset['failed'] = 'true';
  for (const label of splash.querySelectorAll('p')) label.textContent = message;
  const retry = splash.querySelector<HTMLAnchorElement>('.dv-retry');
  if (retry) {
    retry.textContent = retryLabel;
    retry.hidden = false;
  }
  const line = splash.querySelector<HTMLElement>('.dv-line');
  if (line) line.hidden = true;
}
