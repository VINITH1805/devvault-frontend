import { Router } from '@angular/router';
import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { Auth } from '../services/auth';
import { authInterceptor } from './auth-interceptor';

describe('authInterceptor', () => {
  const base = environment.apiUrl;
  const session = { accessToken: 'first', user: { id: 'user' } };
  let http: HttpTestingController;
  let client: HttpClient;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    TestBed.inject(Auth).exchangeCode('code').subscribe();
    http.expectOne(base + '/api/auth/exchange').flush(session);
  });
  afterEach(() => http.verify());
  it('keeps credentials within the exact API origin and path', () => {
    for (const url of [
      base.replace('://', '://unrelated-') + '/api/path',
      new URL(base).protocol + '//' + new URL(base).hostname + '.example.org/api/test',
      base + '/public',
    ]) {
      client.get(url).subscribe();
      const req = http.expectOne(url);
      expect(req.request.withCredentials).toBe(false);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
    }
  });
  it('shares one refresh for simultaneous 401s and retries both requests', () => {
    const url = base + '/api/projects';
    client.get(url).subscribe();
    client.get(url).subscribe();
    for (const req of http.match(url)) req.flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(base + '/api/auth/refresh').flush({ ...session, accessToken: 'second' });
    const requests = http.match(url);
    expect(requests.length).toBe(2);
    for (const req of requests) {
      expect(req.request.headers.get('Authorization')).toBe('Bearer second');
      req.flush([]);
    }
  });
  it('reuses a rotated token when a delayed 401 arrives after refresh', () => {
    const url = base + '/api/projects';
    client.get(url).subscribe();
    client.get(url).subscribe();
    const [first, slow] = http.match(url);
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    first.flush(null, unauthorized);
    http.expectOne(base + '/api/auth/refresh').flush({ ...session, accessToken: 'rotated' });
    http.expectOne(url).flush([]);
    slow.flush(null, unauthorized);
    http.expectNone(base + '/api/auth/refresh');
    const retry = http.expectOne(url);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer rotated');
    retry.flush([]);
  });
  it('does not disturb a new account on a late 401', () => {
    const url = base + '/api/vault/old';
    client.delete(url).subscribe({ error: () => {} });
    const pending = http.expectOne(url);
    const auth = TestBed.inject(Auth);
    auth.exchangeCode('other').subscribe();
    http
      .expectOne(base + '/api/auth/exchange')
      .flush({ accessToken: 'second', user: { id: 'other' } });
    pending.flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectNone(base + '/api/auth/refresh');
    http.expectNone(url);
    expect(auth.getUserId()).toBe('other');
  });
  it('ends a revoked session on a background check without refreshing', () => {
    const auth = TestBed.inject(Auth);
    auth.checkRemoteSession();
    const check = http.expectOne(base + '/api/auth/session-status');
    expect(check.request.withCredentials).toBe(true);
    expect(check.request.headers.has('Authorization')).toBe(false);
    check.flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isAuthenticated()).toBe(false);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
    http.expectNone(base + '/api/auth/refresh');
  });
  it('never retries a delete after the account changes', () => {
    const url = base + '/api/vault/example';
    client.delete(url).subscribe({ error: () => {} });
    http.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });
    http
      .expectOne(base + '/api/auth/refresh')
      .flush({ accessToken: 'next', user: { id: 'another' } });
    http.expectNone(url);
  });
});
