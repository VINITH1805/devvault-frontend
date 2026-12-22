import {
  DestroyRef,
  viewChild,
  ElementRef,
  afterNextRender,
  Component,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Project } from '../../../models/project.model';
import { ProjectService } from '../../../services/project';

@Component({
  selector: 'app-project-modal',
  imports: [FormsModule],
  template: `
    <dialog
      #modal
      class="backdrop"
      aria-labelledby="modal-title"
      (cancel)="close.emit()"
      (click)="close.emit()"
    >
      <div class="dialog" (click)="$event.stopPropagation()">
        <h3 id="modal-title">New project</h3>
        <label>
          <span>Name</span>
          <input type="text" [(ngModel)]="name" placeholder="DevVault API" />
        </label>
        <label>
          <span>Tech stack</span>
          <input type="text" [(ngModel)]="techStack" placeholder="Angular · .NET Core" />
        </label>
        @if (error()) {
          <p class="err">{{ error() }}</p>
        }
        <div class="actions">
          <button type="button" (click)="close.emit()">Cancel</button>
          <button
            type="button"
            class="primary"
            [disabled]="saving() || !name.trim()"
            (click)="submit()"
          >
            {{ saving() ? 'Saving…' : 'Create' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    .backdrop:not([open]) {
      display: none;
    }
    .backdrop {
      width: 100%;
      height: 100%;
      max-width: none;
      max-height: none;
      padding: 0;
      border: none;
      color: inherit;
      position: fixed;
      inset: 0;
      background: #06060bbd;
      backdrop-filter: blur(4px);
      display: grid;
      place-items: center;
      z-index: 50;
    }
    .dialog {
      max-height: 90vh;
      overflow: auto;
      width: min(440px, 92%);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
      display: grid;
      gap: 14px;
    }
    h3 {
      margin: 0;
      font-size: 19px;
    }
    label {
      display: grid;
      gap: 6px;
      font-size: 12.5px;
      color: var(--dim);
    }
    input {
      background: #101117;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 9px 11px;
      color: var(--text);
    }
    .err {
      margin: 0;
      color: #ffb8bb;
      font-size: 12.5px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 6px;
    }
    button {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-elevated);
      color: var(--text);
      padding: 8px 14px;
      cursor: pointer;
    }
    .primary {
      background: var(--accent);
      color: #271610;
      border: 0;
      font-weight: 650;
    }
  `,
})
export class ProjectModal {
  private projectService = inject(ProjectService);

  close = output<void>();
  private destroyRef = inject(DestroyRef);
  private modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  constructor() {
    afterNextRender(() => this.modal().nativeElement.showModal());
  }

  created = output<Project>();

  name = '';
  techStack = '';
  saving = signal(false);
  error = signal<string | null>(null);

  submit(): void {
    const trimmed = this.name.trim();
    if (!trimmed || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);

    this.projectService
      .createProject({ name: trimmed, techStack: this.techStack.trim() || null })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (project) => this.created.emit(project),
        error: () => this.error.set('Could not create project.'),
      });
  }
}
