import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Api } from './api';
import { environment } from '../../environments/environment';

describe('Vault requests', () => {
  it('applies the same scope and trimmed tags to history and export', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(Api);
    const http = TestBed.inject(HttpTestingController);
    const filters = { general: true, projectId: 'ignored', tag: '  ui ' };
    api.getHistory({ ...filters, search: '  test  ' }).subscribe();
    api.exportChangelog(filters).subscribe();
    const base = environment.apiUrl + '/api/vault/';
    const history = http.expectOne((req) => req.url === base + 'history');
    const file = http.expectOne((req) => req.url === base + 'changelog');
    for (const { request } of [history, file]) {
      expect(request.params.get('general')).toBe('true');
      expect(request.params.has('projectId')).toBe(false);
      expect(request.params.get('tag')).toBe('ui');
    }
    expect(history.request.params.get('search')).toBe('test');
    expect(file.request.params.has('search')).toBe(false);
    history.flush([]);
    file.flush(new Blob());
    http.verify();
  });
});
