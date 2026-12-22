import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { Auth } from './auth';
import { ProjectService } from './project';

describe('Auth', () => {
  it('cancels pending token refresh and drops project state when a session ends', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(Auth);
    const projects = TestBed.inject(ProjectService);
    const http = TestBed.inject(HttpTestingController);
    projects.selectedProjectId.set('old-project');
    auth.refreshSession().subscribe();
    const pending = http.expectOne(environment.apiUrl + '/api/auth/refresh');
    auth.clearSession();
    expect(pending.cancelled).toBe(true);
    expect(projects.selectedProjectId()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
    http.verify();
  });
});
