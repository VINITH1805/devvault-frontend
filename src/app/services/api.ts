import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CareerImpactRequest,
  CareerImpactResponse,
  GenerateReleaseRequest,
  GenerateReleaseResponse,
  SavedRelease,
  SaveReleaseRequest,
  UpdateReleaseRequest,
  VaultHistoryFilters,
} from '../models/vault.model';

@Injectable({
  providedIn: 'root',
})
export class Api {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  generateReleaseNotes(request: GenerateReleaseRequest): Observable<GenerateReleaseResponse> {
    return this.http.post<GenerateReleaseResponse>(`${this.apiUrl}/api/generate`, request);
  }

  saveToVault(request: SaveReleaseRequest): Observable<SavedRelease> {
    return this.http.post<SavedRelease>(`${this.apiUrl}/api/vault`, request);
  }

  getHistory(filters?: VaultHistoryFilters): Observable<SavedRelease[]> {
    let params = new HttpParams();
    if (filters?.general) {
      params = params.set('general', 'true');
    } else if (filters?.projectId) {
      params = params.set('projectId', filters.projectId);
    }
    if (filters?.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }
    if (filters?.tag?.trim()) {
      params = params.set('tag', filters.tag.trim());
    }
    return this.http.get<SavedRelease[]>(`${this.apiUrl}/api/vault/history`, { params });
  }

  getReleaseDetail(id: string): Observable<SavedRelease> {
    return this.http.get<SavedRelease>(`${this.apiUrl}/api/vault/${id}`);
  }

  updateRelease(id: string, request: UpdateReleaseRequest): Observable<SavedRelease> {
    return this.http.patch<SavedRelease>(`${this.apiUrl}/api/vault/${id}`, request);
  }

  deleteRelease(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/api/vault/${id}`);
  }

  exportChangelog(
    filters?: Pick<VaultHistoryFilters, 'projectId' | 'general' | 'tag'>,
  ): Observable<Blob> {
    let params = new HttpParams();
    if (filters?.general) {
      params = params.set('general', 'true');
    } else if (filters?.projectId) {
      params = params.set('projectId', filters.projectId);
    }
    if (filters?.tag?.trim()) {
      params = params.set('tag', filters.tag.trim());
    }
    return this.http.get(`${this.apiUrl}/api/vault/changelog`, {
      params,
      responseType: 'blob',
    });
  }

  synthesizeCareerImpact(request: CareerImpactRequest): Observable<CareerImpactResponse> {
    return this.http.post<CareerImpactResponse>(`${this.apiUrl}/api/career/impact`, request);
  }
}
