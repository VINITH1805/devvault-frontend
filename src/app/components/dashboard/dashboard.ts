import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { Project } from '../../models/project.model';
import {
  GenerateReleaseResponse,
  ReleaseAudience,
  SavedRelease,
} from '../../models/vault.model';
import { Api } from '../../services/api';
import { Auth } from '../../services/auth';
import { ProjectService } from '../../services/project';
import { Toast } from '../../services/toast';
import { ProjectModal } from '../modals/project-modal/project-modal';
import { SkylineCanvas } from '../skyline-canvas/skyline-canvas';

type OutputTab = 'markdown' | 'executive' | 'social';

const SAMPLE_DIFF = `diff --git a/src/auth/session.ts b/src/auth/session.ts
@@ -14,3 +14,7 @@ async function signIn(user: User) {
-  return issueLegacyToken(user);
+  const session = await createSession(user);
+  await storeRefreshToken(session);
+  const code = await issueOneTimeCode(session);
+  return { code };
 }`;

@Component({
  selector: 'app-dashboard',
  imports: [CommonModule, FormsModule, RouterModule, SkylineCanvas, ProjectModal],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private api = inject(Api);
  private auth = inject(Auth);
  private projectService = inject(ProjectService);
  private toast = inject(Toast);

  private paintRef = viewChild<ElementRef<HTMLPreElement>>('paintPre');
  private sourceRef = viewChild<ElementRef<HTMLTextAreaElement>>('sourceArea');

  readonly projects = this.projectService.projects;
  readonly selectedProjectId = signal<string | null>(null);
  readonly showProjectModal = signal(false);

  rawGitDiff = signal('');
  releaseTitle = signal('');
  tagsInput = signal('');
  audience = signal<ReleaseAudience>('Technical');
  activeTab = signal<OutputTab>('markdown');

  isGenerating = signal(false);
  isSaving = signal(false);
  saveSuccess = signal(false);
  errorMessage = signal<string | null>(null);

  generatedNotes = signal<GenerateReleaseResponse | null>(null);
  recentReleases = signal<SavedRelease[]>([]);
  loadingRecent = signal(false);

  readonly audiences: ReleaseAudience[] = ['Technical', 'Executive', 'Social'];

  readonly selectedProject = computed<Project | null>(() => {
    const id = this.selectedProjectId();
    if (!id) return null;
    return this.projects().find((p) => p.id === id) ?? null;
  });

  readonly diffStats = computed(() => {
    const text = this.rawGitDiff();
    if (!text.trim()) return '';
    const lines = text.split('\n');
    let add = 0;
    let del = 0;
    for (const line of lines) {
      if (line.startsWith('+') && !line.startsWith('+++')) add++;
      else if (line.startsWith('-') && !line.startsWith('---')) del++;
    }
    return `${lines.length} lines · +${add} / -${del}`;
  });

  readonly paintedLines = computed(() => {
    const text = this.rawGitDiff();
    const lines = (text || '').split('\n');
    return lines.map((content, idx) => {
      let cls = '';
      if (content.startsWith('@@')) cls = 'hunk';
      else if (content.startsWith('+') && !content.startsWith('+++')) cls = 'add';
      else if (content.startsWith('-') && !content.startsWith('---')) cls = 'del';
      return { num: idx + 1, content, cls };
    });
  });

  readonly activeTabContent = computed(() => {
    const notes = this.generatedNotes();
    if (!notes) return '';
    const tab = this.activeTab();
    if (tab === 'executive') {
      return notes.executiveSummary || 'No executive summary returned for this draft.';
    }
    if (tab === 'social') {
      return notes.socialPost || '';
    }
    return notes.markdownNotes || '';
  });

  ngOnInit(): void {
    this.projectService
      .loadProjects()
      .pipe(catchError(() => of([] as Project[])))
      .subscribe((list) => {
        const persisted = this.projectService.selectedProjectId();
        if (persisted && list.some((p) => p.id === persisted)) {
          this.selectedProjectId.set(persisted);
        }
      });

    this.loadRecentReleases();
  }

  @HostListener('window:keydown', ['$event'])
  handleKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      if (this.rawGitDiff().trim() && !this.isGenerating()) {
        event.preventDefault();
        this.generateNotes();
      }
    }
  }

  onProjectChange(value: string): void {
    const id = value || null;
    this.selectedProjectId.set(id);
    this.projectService.selectedProjectId.set(id);
    this.loadRecentReleases();
  }

  openProjectModal(): void {
    this.showProjectModal.set(true);
  }

  closeProjectModal(): void {
    this.showProjectModal.set(false);
  }

  onProjectCreated(project: Project): void {
    this.selectedProjectId.set(project.id);
    this.projectService.selectedProjectId.set(project.id);
    this.showProjectModal.set(false);
    this.toast.show(`Created project "${project.name}".`);
    this.loadRecentReleases();
  }

  loadSample(): void {
    this.rawGitDiff.set(SAMPLE_DIFF);
    this.errorMessage.set(null);
    this.toast.show('Loaded sample diff.');
  }

  clearEditor(): void {
    this.rawGitDiff.set('');
    this.generatedNotes.set(null);
    this.releaseTitle.set('');
    this.tagsInput.set('');
    this.saveSuccess.set(false);
    this.errorMessage.set(null);
  }

  syncScroll(): void {
    const source = this.sourceRef()?.nativeElement;
    const paint = this.paintRef()?.nativeElement;
    if (!source || !paint) return;
    paint.scrollTop = source.scrollTop;
    paint.scrollLeft = source.scrollLeft;
  }

  setAudience(next: ReleaseAudience): void {
    this.audience.set(next);
  }

  setTab(tab: OutputTab): void {
    this.activeTab.set(tab);
  }

  generateNotes(): void {
    const diff = this.rawGitDiff().trim();
    if (!diff || this.isGenerating()) return;

    this.isGenerating.set(true);
    this.generatedNotes.set(null);
    this.saveSuccess.set(false);
    this.errorMessage.set(null);

    this.api
      .generateReleaseNotes({
        rawGitDiff: diff,
        audience: this.audience(),
      })
      .pipe(
        finalize(() => this.isGenerating.set(false))
      )
      .subscribe({
        next: (response) => {
          this.generatedNotes.set(response);
          if (!this.releaseTitle().trim()) {
            const dateStr = new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            });
            this.releaseTitle.set(`Release ${response.semanticVersion} · ${dateStr}`);
          }
          if (response.audience === 'Executive') this.activeTab.set('executive');
          else if (response.audience === 'Social') this.activeTab.set('social');
          else this.activeTab.set('markdown');
        },
        error: (err) => {
          if (err.status === 429) {
            this.errorMessage.set('AI quota or rate limit reached. Wait a moment and retry.');
          } else if (err.status === 503 || err.status === 504 || err.status === 500) {
            this.errorMessage.set(
              'AI engine is temporarily busy or waking up. Try again shortly.'
            );
          } else if (err.status === 400) {
            this.errorMessage.set('Provide a valid diff or commit summary before generating.');
          } else {
            this.errorMessage.set('Network error while contacting the API.');
          }
        },
      });
  }

  copyActiveTab(): void {
    const text = this.activeTabContent();
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      this.toast.show('Copied to clipboard.');
    });
  }

  saveRelease(): void {
    const notes = this.generatedNotes();
    const title = this.releaseTitle().trim();
    if (!notes || !title || this.isSaving()) return;

    if (!this.auth.isAuthenticated()) {
      this.errorMessage.set('Please sign in to commit releases to your vault.');
      return;
    }

    const parsedTags = this.tagsInput()
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    this.isSaving.set(true);
    this.errorMessage.set(null);

    this.api
      .saveToVault({
        projectId: this.selectedProjectId(),
        title,
        rawInput: this.rawGitDiff(),
        markdownNotes: notes.markdownNotes,
        executiveSummary: notes.executiveSummary ?? null,
        socialPost: notes.socialPost,
        semanticVersion: notes.semanticVersion,
        tags: parsedTags,
      })
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (saved) => {
          this.saveSuccess.set(true);
          this.toast.show(`Saved "${saved.title}" to vault.`);
          this.recentReleases.update((curr) => [saved, ...curr.slice(0, 4)]);

          setTimeout(() => {
            this.saveSuccess.set(false);
            this.rawGitDiff.set('');
            this.releaseTitle.set('');
            this.tagsInput.set('');
            this.generatedNotes.set(null);
          }, 1200);
        },
        error: () => {
          this.errorMessage.set('Could not save release to PostgreSQL vault.');
        },
      });
  }

  loadRecentIntoWorkspace(item: SavedRelease): void {
    this.rawGitDiff.set(item.rawInput);
    this.releaseTitle.set(item.title);
    this.tagsInput.set((item.tags ?? []).join(', '));
    this.selectedProjectId.set(item.projectId ?? null);
    this.generatedNotes.set({
      semanticVersion: item.semanticVersion,
      markdownNotes: item.markdownNotes,
      executiveSummary: item.executiveSummary ?? null,
      socialPost: item.socialPost,
    });
    this.activeTab.set('markdown');
    this.toast.show(`Loaded "${item.title}" into workspace.`);
  }

  projectNameFor(projectId?: string | null): string {
    if (!projectId) return 'General';
    return this.projects().find((p) => p.id === projectId)?.name ?? 'Project';
  }

  private loadRecentReleases(): void {
    this.loadingRecent.set(true);
    const id = this.selectedProjectId();
    this.api
      .getHistory(id ? { projectId: id } : undefined)
      .pipe(
        catchError(() => of([] as SavedRelease[])),
        finalize(() => this.loadingRecent.set(false))
      )
      .subscribe((list) => this.recentReleases.set(list.slice(0, 5)));
  }
}