import { DEMO_MODE } from '../../demo/mode';
import { Subscription, catchError, finalize, of } from 'rxjs';
import { ReleasePreview } from './release-preview';
import { DiffEditor } from './diff-editor';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { parseTags, downloadFile } from '../../release-utils';
import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  HostListener,
  ElementRef,
  viewChild,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RecentReleases } from './recent-releases';
import { Project } from '../../models/project.model';
import { GenerateReleaseResponse, ReleaseAudience, SavedRelease } from '../../models/vault.model';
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
  imports: [
    CommonModule,
    FormsModule,
    ReleasePreview,
    DiffEditor,
    RecentReleases,
    SkylineCanvas,
    ProjectModal,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  readonly demo = inject(DEMO_MODE);
  private api = inject(Api);
  private auth = inject(Auth);
  private projectService = inject(ProjectService);
  private toast = inject(Toast);

  readonly projects = this.projectService.projects;
  private destroyRef = inject(DestroyRef);
  private recentRequest?: Subscription;
  readonly selectedProjectId = this.projectService.selectedProjectId;
  readonly busy = computed(() => this.isGenerating() || this.isSaving());
  readonly loadingProjects = signal(true);
  readonly showProjectModal = signal(false);

  private readonly result = viewChild.required<ElementRef<HTMLElement>>('result');
  rawGitDiff = signal(this.demo ? SAMPLE_DIFF : '');
  readonly hasInput = computed(() => !!this.rawGitDiff().trim());
  releaseTitle = signal('');
  tagsInput = signal('');
  audience = signal<ReleaseAudience>('Technical');
  activeTab = signal<OutputTab>('markdown');

  isGenerating = signal(false);
  isSaving = signal(false);

  errorMessage = signal<string | null>(null);

  generatedNotes = signal<GenerateReleaseResponse | null>(null);
  recentReleases = signal<SavedRelease[]>([]);
  loadingRecent = signal(false);

  readonly selectedProject = computed<Project | null>(() => {
    const id = this.selectedProjectId();
    if (!id) return null;
    return this.projects().find((p) => p.id === id) ?? null;
  });

  readonly activeTabContent = computed(() => {
    const notes = this.generatedNotes();
    if (!notes) return '';
    const tab = this.activeTab();
    if (tab === 'executive') {
      return notes.executiveSummary || '';
    }
    if (tab === 'social') {
      return notes.socialPost || '';
    }
    return notes.markdownNotes || '';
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
      .subscribe((list) => {
        if (!list.some((p) => p.id === this.selectedProjectId())) this.selectedProjectId.set(null);
        this.loadingProjects.set(false);
        this.loadRecentReleases();
      });
  }

  @HostListener('window:keydown', ['$event'])
  handleKeydown(event: KeyboardEvent): void {
    if (document.querySelector('dialog[open]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      if (this.rawGitDiff().trim() && !this.busy() && !this.showProjectModal()) {
        event.preventDefault();
        this.generateNotes();
      }
    }
  }

  onProjectChange(value: string): void {
    const id = value || null;
    this.selectedProjectId.set(id);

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

    this.showProjectModal.set(false);
    this.toast.show(`Created project "${project.name}".`);
    this.loadRecentReleases();
  }

  loadSample(): void {
    this.clearEditor();
    this.changeDiff(SAMPLE_DIFF);
    this.toast.show('Loaded sample diff.');
  }

  changeDiff(text: string): void {
    this.rawGitDiff.set(text);
    this.generatedNotes.set(null);
    this.errorMessage.set(null);
  }

  clearEditor(): void {
    this.rawGitDiff.set('');
    this.generatedNotes.set(null);
    this.releaseTitle.set('');
    this.tagsInput.set('');

    this.errorMessage.set(null);
  }

  setTab(tab: OutputTab): void {
    this.activeTab.set(tab);
  }

  generateNotes(): void {
    const diff = this.rawGitDiff();
    if (!diff.trim() || this.busy()) return;

    this.isGenerating.set(true);
    if (window.matchMedia?.('(max-width: 970px)').matches) {
      this.result().nativeElement.scrollIntoView({ block: 'start' });
    }

    this.errorMessage.set(null);

    this.api
      .generateReleaseNotes({
        rawGitDiff: diff,
        audience: this.audience(),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isGenerating.set(false)),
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
          const audience = response.audience ?? this.audience();
          if (audience === 'Executive' && response.executiveSummary?.trim())
            this.activeTab.set('executive');
          else if (audience === 'Social' && response.socialPost?.trim())
            this.activeTab.set('social');
          else this.activeTab.set('markdown');
        },
        error: (err) => {
          if (err.status === 429) {
            this.errorMessage.set('AI quota or rate limit reached. Wait a moment and retry.');
          } else if (err.status === 503 || err.status === 504 || err.status === 500) {
            this.errorMessage.set('AI engine is temporarily busy or waking up. Try again shortly.');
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
    void this.toast.copy(text);
  }

  downloadMarkdown(): void {
    const notes = this.generatedNotes();
    if (notes)
      downloadFile(new Blob([notes.markdownNotes], { type: 'text/markdown' }), 'release.md');
  }

  saveRelease(): void {
    const notes = this.generatedNotes();
    const title = this.releaseTitle().trim();
    if (!notes || !title || this.busy() || this.loadingProjects()) return;

    if (!this.demo && !this.auth.isAuthenticated()) {
      this.errorMessage.set('Please sign in to commit releases to your vault.');
      return;
    }

    const parsedTags = parseTags(this.tagsInput());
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
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSaving.set(false)),
      )
      .subscribe({
        next: (saved) => {
          this.clearEditor();
          this.toast.show(`Saved "${saved.title}" to vault.`);
          this.loadRecentReleases();
        },
        error: () => {
          this.errorMessage.set('Could not save release. Your draft is still here.');
        },
      });
  }

  loadRecentIntoWorkspace(item: SavedRelease): void {
    this.rawGitDiff.set(item.rawInput);
    this.releaseTitle.set(item.title);
    this.tagsInput.set((item.tags ?? []).join(', '));
    this.errorMessage.set(null);
    this.generatedNotes.set({
      semanticVersion: item.semanticVersion,
      markdownNotes: item.markdownNotes,
      executiveSummary: item.executiveSummary ?? null,
      socialPost: item.socialPost,
    });
    this.activeTab.set('markdown');
    this.toast.show(`Loaded "${item.title}" into workspace.`);
  }

  private loadRecentReleases(): void {
    this.recentRequest?.unsubscribe();
    this.loadingRecent.set(true);
    const id = this.selectedProjectId();
    this.recentRequest = this.api
      .getHistory(id ? { projectId: id } : { general: true })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.toast.show('Could not load recent releases.');
          return of([] as SavedRelease[]);
        }),
        finalize(() => this.loadingRecent.set(false)),
      )
      .subscribe((list) => this.recentReleases.set(list.slice(0, 5)));
  }
}
