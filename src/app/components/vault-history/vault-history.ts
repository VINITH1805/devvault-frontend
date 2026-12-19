import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import { Project } from '../../models/project.model';
import { SavedRelease } from '../../models/vault.model';
import { Api } from '../../services/api';
import { ProjectService } from '../../services/project';
import { Toast } from '../../services/toast';
import { CareerImpactModal } from '../modals/career-impact-modal/career-impact-modal';

type ScopeFilter = 'all' | 'general' | string;

@Component({
  selector: 'app-vault-history',
  imports: [CommonModule, FormsModule, CareerImpactModal],
  templateUrl: './vault-history.html',
  styleUrl: './vault-history.scss',
})
export class VaultHistory implements OnInit {
  private api = inject(Api);
  private projectService = inject(ProjectService);
  private toast = inject(Toast);

  readonly projects = this.projectService.projects;
  readonly scope = signal<ScopeFilter>('all');
  readonly searchQuery = signal('');

  readonly records = signal<SavedRelease[]>([]);
  readonly selectedId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly savingEdit = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly showImpactModal = signal(false);

  // Inline editor state for selected release
  editTitle = signal('');
  editTags = signal('');

  readonly filteredRecords = computed(() => {
    const rawQuery = this.searchQuery().trim().toLowerCase();
    if (!rawQuery) return this.records();

    const tagMatch = rawQuery.startsWith('#') ? rawQuery.slice(1) : null;
    return this.records().filter((r) => {
      if (tagMatch) {
        return (r.tags ?? []).some((t) => t.toLowerCase().includes(tagMatch));
      }
      const inTitle = r.title.toLowerCase().includes(rawQuery);
      const inVersion = r.semanticVersion.toLowerCase().includes(rawQuery);
      const inTags = (r.tags ?? []).some((t) => t.toLowerCase().includes(rawQuery));
      return inTitle || inVersion || inTags;
    });
  });

  readonly selectedRecord = computed<SavedRelease | null>(() => {
    const id = this.selectedId();
    const list = this.filteredRecords();
    if (!list.length) return null;
    return list.find((r) => r.id === id) ?? list[0];
  });

  readonly modalProjectId = computed<string | null>(() => {
    const s = this.scope();
    return s === 'all' || s === 'general' ? null : s;
  });

  ngOnInit(): void {
    this.projectService
      .loadProjects()
      .pipe(catchError(() => of([] as Project[])))
      .subscribe();

    this.loadHistory();
  }

  onScopeChange(nextScope: string): void {
    this.scope.set(nextScope || 'all');
    this.loadHistory();
  }

  loadHistory(): void {
    this.loading.set(true);
    const s = this.scope();
    const filters =
      s === 'general'
        ? { general: true }
        : s !== 'all'
          ? { projectId: s }
          : undefined;

    this.api
      .getHistory(filters)
      .pipe(
        catchError(() => {
          this.toast.show('Could not load vault archive.');
          return of([] as SavedRelease[]);
        }),
        finalize(() => this.loading.set(false))
      )
      .subscribe((items) => {
        this.records.set(items);
        const current = this.selectedRecord() ?? items[0] ?? null;
        this.selectedId.set(current?.id ?? null);
        this.syncEditFields(current);
      });
  }

  selectRecord(record: SavedRelease): void {
    this.selectedId.set(record.id);
    this.syncEditFields(record);
  }

  saveMetadata(): void {
    const current = this.selectedRecord();
    const title = this.editTitle().trim();
    if (!current || !title || this.savingEdit()) return;

    const tags = this.editTags()
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    this.savingEdit.set(true);
    this.api
      .updateRelease(current.id, { title, tags })
      .pipe(finalize(() => this.savingEdit.set(false)))
      .subscribe({
        next: (updated) => {
          this.records.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
          this.syncEditFields(updated);
          this.toast.show('Updated release metadata.');
        },
        error: () => this.toast.show('Could not update release.'),
      });
  }

  deleteRecord(record: SavedRelease): void {
    if (this.deletingId()) return;
    this.deletingId.set(record.id);

    this.api
      .deleteRelease(record.id)
      .pipe(finalize(() => this.deletingId.set(null)))
      .subscribe({
        next: () => {
          const remaining = this.records().filter((r) => r.id !== record.id);
          this.records.set(remaining);
          const nextSelected = remaining[0] ?? null;
          this.selectedId.set(nextSelected?.id ?? null);
          this.syncEditFields(nextSelected);
          this.toast.show(`Deleted "${record.title}".`);
        },
        error: () => this.toast.show('Could not delete release.'),
      });
  }

  exportChangelog(): void {
    if (this.exporting()) return;
    this.exporting.set(true);

    const s = this.scope();
    const filters =
      s === 'general'
        ? { general: true }
        : s !== 'all'
          ? { projectId: s }
          : undefined;

    this.api
      .exportChangelog(filters)
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'devvault-changelog.md';
          a.click();
          URL.revokeObjectURL(url);
          this.toast.show('Exported changelog Markdown.');
        },
        error: () => this.toast.show('Could not export changelog.'),
      });
  }

  copyContent(text: string | null | undefined): void {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => this.toast.show('Copied to clipboard.'));
  }

  projectLabel(projectId?: string | null): string {
    if (!projectId) return 'General';
    return this.projects().find((p) => p.id === projectId)?.name ?? 'Project';
  }

  private syncEditFields(record: SavedRelease | null): void {
    this.editTitle.set(record?.title ?? '');
    this.editTags.set((record?.tags ?? []).join(', '));
  }
}