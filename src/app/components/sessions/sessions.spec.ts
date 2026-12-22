import { describeDevice } from './device-label';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { vi } from 'vitest';
import { Auth } from '../../services/auth';
import { Toast } from '../../services/toast';
import { Sessions } from './sessions';

it('does not announce success after session revocation fails', () => {
  const show = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: Auth, useValue: { logoutAll: () => throwError(() => new Error('Unavailable')) } },
      { provide: Toast, useValue: { show } },
    ],
  });
  const sessions = TestBed.createComponent(Sessions).componentInstance;
  sessions.logoutAllDevices();
  expect(show).toHaveBeenCalledExactlyOnceWith(
    'Signed out locally. Could not confirm logout on other devices.',
  );
  expect(sessions.revokingAll()).toBe(false);
});

it('recognizes common browsers with overlapping user-agent tokens', () => {
  expect(describeDevice('Windows NT 10.0 Chrome/159.0 Safari/537.36').label).toBe(
    'Chrome on Windows',
  );
  expect(describeDevice('Windows NT 10.0 Chrome/159.0 Safari/537.36 Edg/159').label).toBe(
    'Edge on Windows',
  );
  expect(describeDevice('iPhone like Mac OS X Version/18 Mobile Safari/604').label).toBe(
    'Safari on iPhone',
  );
  expect(describeDevice('Android 14 Chrome/132 Mobile Safari/537').kind).toBe('mobile');
  expect(describeDevice(null).label).toBe('Unknown device');
});

it('prioritizes only the session marked current by the server', () => {
  TestBed.configureTestingModule({ providers: [{ provide: Auth, useValue: {} }] });
  const sessions = TestBed.createComponent(Sessions).componentInstance;
  const shared = {
    provider: 'github',
    userAgent: null,
    createdAt: '2026-12-20',
    expiresAt: '2027-01-03',
  };
  sessions.sessions.set([
    { ...shared, id: 'one', isCurrent: false },
    { ...shared, id: 'two', isCurrent: true },
  ]);
  expect(sessions.devices().map((item) => item.id)).toEqual(['two', 'one']);
  expect(sessions.sessions()[0].id).toBe('one');
});
