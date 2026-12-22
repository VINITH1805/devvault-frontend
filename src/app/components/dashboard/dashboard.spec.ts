import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { Auth } from '../../services/auth';
import { Dashboard } from './dashboard';
import { vi } from 'vitest';

describe('Dashboard', () => {
  let component: Dashboard;
  let http: HttpTestingController;
  const api = environment.apiUrl + '/api';
  const notes = { semanticVersion: 'Minor', markdownNotes: 'Notes', socialPost: 'Post' };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { isAuthenticated: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(api + '/projects').flush([]);
    http.expectOne(api + '/vault/history?general=true').flush([]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    http.verify();
  });
  it('cancels outdated project requests', () => {
    component.onProjectChange('one');
    const stale = http.expectOne(api + '/vault/history?projectId=one');
    component.onProjectChange('two');
    expect(stale.cancelled).toBe(true);
    http.expectOne(api + '/vault/history?projectId=two').flush([]);
  });
  it('requires regeneration when input changes', () => {
    component.loadSample();
    component.generateNotes();
    http.expectOne(api + '/generate').flush(notes);
    component.changeDiff('+changed');
    expect(component.generatedNotes()).toBeNull();
    component.saveRelease();
  });
  it('keeps the draft after a failed save and preserves new work after retry', () => {
    vi.useFakeTimers();
    component.changeDiff('+original');
    component.generateNotes();
    http.expectOne(api + '/generate').flush(notes);
    component.tagsInput.set('#ui,ui, api');
    component.saveRelease();
    component.saveRelease();
    const req = http.expectOne(api + '/vault');
    expect(req.request.body.tags).toEqual(['ui', 'api']);
    req.flush(null, { status: 500, statusText: 'Unavailable' });
    expect(component.rawGitDiff()).toBe('+original');
    component.saveRelease();
    http.expectOne(api + '/vault').flush({ ...notes, title: 'Test' });
    http.expectOne(api + '/vault/history?general=true').flush([]);
    expect(component.rawGitDiff()).toBe('');
    component.changeDiff('+new');
    vi.advanceTimersByTime(1500);
    expect(component.rawGitDiff()).toBe('+new');
  });

  it('retains the previous draft and title after a failed regeneration', () => {
    component.loadSample();
    component.generateNotes();
    http.expectOne(api + '/generate').flush(notes);
    component.releaseTitle.set('Custom title');
    component.generateNotes();
    expect(component.isGenerating()).toBe(true);
    component.generateNotes();
    http.expectOne(api + '/generate').flush(null, { status: 503, statusText: 'Busy' });
    expect(component.isGenerating()).toBe(false);
    expect(component.errorMessage()).toBeTruthy();
    expect(component.generatedNotes()).toEqual(notes);
    expect(component.releaseTitle()).toBe('Custom title');
  });
  it('falls back to Markdown when an executive summary is missing', () => {
    component.loadSample();
    component.audience.set('Executive');
    component.generateNotes();
    http.expectOne(api + '/generate').flush(notes);
    expect(component.activeTab()).toBe('markdown');
    component.setTab('executive');
    expect(component.activeTabContent()).toBe('');
  });
});
