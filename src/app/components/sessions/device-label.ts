// Display hints only. The API's isCurrent flag identifies the current session.
export function describeDevice(agent: string | null) {
  const ua = agent ?? '';
  const browser = [
    [/Edg(?:e|A|iOS)?\//i, 'Edge'],
    [/OPR\/|OPiOS\//i, 'Opera'],
    [/SamsungBrowser\//i, 'Samsung Internet'],
    [/Firefox\/|FxiOS\//i, 'Firefox'],
    [/Chrome\/|CriOS\//i, 'Chrome'],
    [/Version\/.*Safari\//i, 'Safari'],
  ] as const;
  const systems = [
    [/iPhone/i, 'iPhone'],
    [/iPad/i, 'iPad'],
    [/Android/i, 'Android'],
    [/Windows NT/i, 'Windows'],
    [/CrOS/i, 'ChromeOS'],
    [/Macintosh|Mac OS X/i, 'macOS'],
    [/Linux/i, 'Linux'],
  ] as const;
  const name = browser.find(([pattern]) => pattern.test(ua))?.[1];
  const os = systems.find(([pattern]) => pattern.test(ua))?.[1];
  return {
    label: [name, os].filter(Boolean).join(' on ') || 'Unknown device',
    kind: /iPhone|iPad|Android|Mobile/i.test(ua) ? 'mobile' : os ? 'desktop' : 'unknown',
  };
}
