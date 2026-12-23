import { DeleteReleaseDialog } from './delete-release-dialog';
import { ReleasePreview } from '../dashboard/release-preview';
import { ReleaseList } from './release-list';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, finalize, of } from 'rxjs';
import {
  linkedSignal,
  DestroyRef,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { parseTags, scopeFilters, downloadFile, downloadMarkdown } from '../../release-utils';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Project } from '../../models/project.model';
import { SavedRelease } from '../../models/vault.model';
import { Api } from '../../services/api';
import { ProjectService } from '../../services/project';
import { Toast } from '../../services/toast';
import { CareerImpactModal } from '../modals/career-impact-modal/career-impact-modal';

@Component({
  selector: 'app-vault-history',
  imports: [
    CommonModule,
    FormsModule,
    CareerImpactModal,
    ReleaseList,
    ReleasePreview,
    RouterLink,
    DeleteReleaseDialog,
  ],
  templateUrl: './vault-history.html',
  styleUrl: './vault-history.scss',
})
export class VaultHistory implements OnInit {
  private api = inject(Api);
  private projectService = inject(ProjectService);
  private toast = inject(Toast);

  readonly projects = this.projectService.projects;
  readonly scope = signal('all');
  readonly searchQuery = signal('');

  readonly records = signal<SavedRelease[]>([]);
  readonly selectedId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly savingEdit = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly showImpactModal = signal(false);

  // Inline editor state for selected release
  private destroyRef = inject(DestroyRef);
  private historyRequest?: Subscription;
  editTitle = linkedSignal(() => this.selectedRecord()?.title ?? '');
  editTags = linkedSignal(() => this.selectedRecord()?.tags?.join(', ') ?? '');

  readonly version = signal('');
  readonly order = signal('new');
  readonly failed = signal(false);
  readonly editing = signal(false);
  readonly filteredRecords = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const version = this.version();
    const matches = this.records().filter((r) => {
      if (version && r.semanticVersion !== version) return false;
      if (!query) return true;
      const tagOnly = query.startsWith('#');
      const tag = tagOnly ? query.slice(1) : query;
      if (r.tags?.some((t) => t.toLowerCase().includes(tag))) return true;
      return (
        !tagOnly &&
        [r.title, r.semanticVersion, r.markdownNotes, r.executiveSummary, r.socialPost].some(
          (field) => field?.toLowerCase().includes(query),
        )
      );
    });
    if (this.order() === 'title') return matches.sort((a, b) => a.title.localeCompare(b.title));
    // History arrives newest first from the API.
    return this.order() === 'old' ? matches.reverse() : matches;
  });

  resetFilters(): void {
    this.searchQuery.set('');
    this.version.set('');
    this.order.set('new');
    if (this.scope() !== 'all') this.onScopeChange('all');
  }

  readonly selectedRecord = computed<SavedRelease | null>(() => {
    const id = this.selectedId();
    const list = this.filteredRecords();
    if (!list.length) return null;
    return list.find((r) => r.id === id) ?? list[0];
  });

  readonly tab = linkedSignal({
    source: () => this.selectedRecord()?.id,
    computation: (): string => 'markdown',
  });
  readonly content = computed(() => {
    const r = this.selectedRecord();
    if (!r) return '';
    switch (this.tab()) {
      case 'executive':
        return r.executiveSummary ?? '';
      case 'social':
        return r.socialPost;
      case 'diff':
        return r.rawInput;
      default:
        return r.markdownNotes;
    }
  });

  startEdit(): void {
    this.editTitle.set(this.selectedRecord()?.title ?? '');
    this.editTags.set(this.selectedRecord()?.tags?.join(', ') ?? '');
    this.editing.set(true);
  }

  readonly modalProjectId = computed<string | null>(() => {
    const s = this.scope();
    return s === 'all' || s === 'general' ? null : s;
  });

  ngOnInit(): void {
    this.projectService
      .loadProjects()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.toast.show('Could not load projects.');
          return of([] as Project[]);
        }),
      )
      .subscribe();

    this.loadHistory();
  }

  onScopeChange(nextScope: string): void {
    this.scope.set(nextScope || 'all');
    this.loadHistory();
  }

  loadHistory(): void {
    this.historyRequest?.unsubscribe();
    this.records.set([]);
    this.failed.set(false);
    this.loading.set(true);
    const filters = scopeFilters(this.scope());
    this.historyRequest = this.api
      .getHistory(filters)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.failed.set(true);
          return of([] as SavedRelease[]);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((items) => {
        this.records.set(items);
        this.selectedId.set(this.selectedRecord()?.id ?? null);
      });
  }

  selectRecord(record: SavedRelease): void {
    this.selectedId.set(record.id);
    if (window.matchMedia?.('(max-width: 820px)').matches) {
      document.getElementById('release-detail')?.focus({ preventScroll: true });
      document.getElementById('release-detail')?.scrollIntoView({ block: 'start' });
    }
  }

  saveMetadata(): void {
    const current = this.selectedRecord();
    const title = this.editTitle().trim();
    if (!current || !title || this.savingEdit() || this.deletingId()) return;

    const tags = parseTags(this.editTags());
    this.savingEdit.set(true);
    this.api
      .updateRelease(current.id, { title, tags })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.savingEdit.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.records.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));

          this.editing.set(false);
          this.toast.show('Release updated.');
        },
        error: () => this.toast.show('Could not update release.'),
      });
  }

  readonly pendingDelete = signal<SavedRelease | null>(null);

  confirmDelete(): void {
    const record = this.pendingDelete();
    this.pendingDelete.set(null);
    if (
      !record ||
      this.deletingId() ||
      this.savingEdit() ||
      this.selectedRecord()?.id !== record.id
    )
      return;
    this.deletingId.set(record.id);

    this.api
      .deleteRelease(record.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.deletingId.set(null)),
      )
      .subscribe({
        next: () => {
          const remaining = this.records().filter((r) => r.id !== record.id);
          this.records.set(remaining);
          this.toast.show(`Deleted "${record.title}".`);
        },
        error: () => this.toast.show('Could not delete release.'),
      });
  }

  exportChangelog(): void {
    if (this.exporting()) return;
    this.exporting.set(true);

    const filters = scopeFilters(this.scope());
    this.api
      .exportChangelog(filters)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.exporting.set(false)),
      )
      .subscribe({
        next: (blob) => {
          downloadFile(blob, 'devvault-changelog.md');
          this.toast.show('Exported changelog Markdown.');
        },
        error: () => this.toast.show('Could not export changelog.'),
      });
  }

  downloadMarkdown(record: SavedRelease): void {
    downloadMarkdown(record.markdownNotes);
  }
  copyContent(text: string | null | undefined): void {
    if (!text) return;
    void this.toast.copy(text);
  }

  projectLabel(projectId?: string | null): string {
    if (!projectId) return 'General';
    return this.projects().find((p) => p.id === projectId)?.name ?? 'Project';
  }
}
