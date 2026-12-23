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
  templateUrl: './project-modal.html',
  styleUrl: './project-modal.scss',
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
