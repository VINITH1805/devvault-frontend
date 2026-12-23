import { environment } from '../environments/environment';

// Only Netlify serves the rewrite. Local Angular builds keep their existing API path.
export const useStartupProbe = environment.production && location.hostname.endsWith('.netlify.app');

const delays = [0, 5000, 15000, 40000];
const transient = new Set([408, 500, 502, 503, 504]);

// Probe liveness only. No session cookies, bearer tokens or one-time codes.
export async function waitForApi(
  onRetry: (attempt: number, total: number) => void,
): Promise<boolean> {
  const deadline = Date.now() + 90000;
  for (const [attempt, delay] of delays.entries()) {
    if (!navigator.onLine || Date.now() + delay >= deadline) return false;
    if (delay) {
      onRetry(attempt, delays.length - 1);
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
    }

    const remaining = deadline - Date.now();
    if (remaining <= 0 || !navigator.onLine) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(28000, remaining));
    try {
      const response = await fetch('/api/health', {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'manual',
        signal: controller.signal,
      });
      if (response.status === 200) {
        return (
          response.headers.get('content-type')?.toLowerCase().startsWith('text/plain') === true &&
          (await response.text()).trim() === 'Healthy'
        );
      }
      if (
        !transient.has(response.status) ||
        response.headers.has('retry-after') ||
        response.headers.get('cf-mitigated') === 'challenge'
      )
        return false;
    } catch (error) {
      if (!controller.signal.aborted && !(error instanceof TypeError)) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  return false;
}
