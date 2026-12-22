import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { VaultHistory } from './vault-history';
import { vi } from 'vitest';
describe('VaultHistory', () => {
  const api = environment.apiUrl + '/api';
  let http: HttpTestingController;
  let vault: VaultHistory;
  const entries = ['Alpha', 'Bravo'].map((title) => ({
    title,
    id: title,
    tags: [title],
    semanticVersion: 'Major',
  }));
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(VaultHistory);
    vault = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(api + '/projects').flush([]);
    http.expectOne(api + '/vault/history').flush(entries);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    http.verify();
  });
  it('binds metadata to the filtered record even during a pending edit', () => {
    expect(vault.editTitle()).toBe('Alpha');
    vault.editTitle.set('Updated');
    vault.saveMetadata();
    vault.searchQuery.set('#brav');
    expect(vault.editTitle()).toBe('Bravo');
    http.expectOne(api + '/vault/Alpha').flush({ ...entries[0], title: 'Updated' });
    expect(vault.editTitle()).toBe('Bravo');
    expect(vault.editTags()).toBe('Bravo');
  });
  it('cancels stale scope requests and clears the detail panel', () => {
    vault.onScopeChange('general');
    const stale = http.expectOne(api + '/vault/history?general=true');
    expect(vault.selectedRecord()).toBeNull();
    vault.onScopeChange('p');
    expect(stale.cancelled).toBe(true);
    http.expectOne(api + '/vault/history?projectId=p').flush([]);
  });
  it('requires confirmation for deletion', () => {
    vault.confirmDelete();
    vault.pendingDelete.set(vault.records()[0]);
    vault.selectedId.set('Bravo');
    vault.confirmDelete();
    expect(vault.records().length).toBe(2);
  });

  it('deletes the confirmed release only once', () => {
    vault.pendingDelete.set(vault.records()[0]);
    vault.confirmDelete();
    vault.confirmDelete();
    const request = http.expectOne(api + '/vault/Alpha');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    expect(vault.selectedRecord()?.id).toBe('Bravo');
  });

  it('combines search and release type without reordering the source history', () => {
    vault.records.set(
      vault.records().map((r, i) => ({
        ...r,
        markdownNotes: 'session changes',
        semanticVersion: i ? 'Minor' : 'Major',
      })),
    );
    vault.searchQuery.set('SESSION');
    vault.version.set('Minor');
    expect(vault.filteredRecords().map((r) => r.id)).toEqual(['Bravo']);
    vault.resetFilters();
    vault.order.set('old');
    expect(vault.filteredRecords()[0].id).toBe('Bravo');
    expect(vault.records()[0].id).toBe('Alpha');
  });
  it('returns to release notes when the selected record changes', () => {
    vault.tab.set('diff');
    vault.selectedId.set('Bravo');
    expect(vault.tab()).toBe('markdown');
  });
  it('distinguishes a failed request from an empty vault and retries', () => {
    vault.loadHistory();
    http.expectOne(api + '/vault/history').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(vault.failed()).toBe(true);
    vault.loadHistory();
    http.expectOne(api + '/vault/history').flush([]);
    expect(vault.failed()).toBe(false);
  });
});
