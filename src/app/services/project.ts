import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { Project, ProjectRequest } from '../models/project.model';

@Injectable({
  providedIn: 'root',
})
export class ProjectService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  private readonly _projects = signal<Project[]>([]);
  readonly projects = this._projects.asReadonly();
  readonly selectedProjectId = signal<string | null>(null);

  reset(): void {
    this._projects.set([]);
    this.selectedProjectId.set(null);
  }

  loadProjects(): Observable<Project[]> {
    return this.http
      .get<Project[]>(`${this.apiUrl}/api/projects`)
      .pipe(tap((list) => this._projects.set(list)));
  }

  createProject(request: ProjectRequest): Observable<Project> {
    return this.http.post<Project>(`${this.apiUrl}/api/projects`, request).pipe(
      tap((created) => {
        this._projects.update((curr) =>
          [...curr, created].sort((a, b) => a.name.localeCompare(b.name)),
        );
      }),
    );
  }

  updateProject(id: string, request: ProjectRequest): Observable<Project> {
    return this.http.put<Project>(`${this.apiUrl}/api/projects/${id}`, request).pipe(
      tap((updated) => {
        this._projects.update((curr) =>
          curr.map((p) => (p.id === id ? updated : p)).sort((a, b) => a.name.localeCompare(b.name)),
        );
      }),
    );
  }

  deleteProject(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/api/projects/${id}`).pipe(
      tap(() => {
        this._projects.update((curr) => curr.filter((p) => p.id !== id));
        if (this.selectedProjectId() === id) {
          this.selectedProjectId.set(null);
        }
      }),
    );
  }
}
