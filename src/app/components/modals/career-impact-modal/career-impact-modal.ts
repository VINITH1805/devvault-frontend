import {
  DestroyRef,
  viewChild,
  ElementRef,
  afterNextRender,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { downloadFile } from '../../../release-utils';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Project } from '../../../models/project.model';
import { CareerImpactResponse } from '../../../models/vault.model';
import { Api } from '../../../services/api';
import { Toast } from '../../../services/toast';

@Component({
  selector: 'app-career-impact-modal',
  imports: [CommonModule, FormsModule],
  templateUrl: './career-impact-modal.html',
  styleUrl: './career-impact-modal.scss',
})
export class CareerImpactModal implements OnInit {
  private api = inject(Api);
  private toast = inject(Toast);

  projects = input<Project[]>([]);
  initialProjectId = input<string | null>(null);
  close = output<void>();
  private destroyRef = inject(DestroyRef);
  private modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  constructor() {
    afterNextRender(() => this.modal().nativeElement.showModal());
  }

  projectId = signal<string | null>(null);
  months = signal(6);
  role = '';
  focus = '';

  configuring = signal(true);
  section = signal('Summary');
  loading = signal(false);
  error = signal<string | null>(null);
  result = signal<CareerImpactResponse | null>(null);

  ngOnInit(): void {
    this.projectId.set(this.initialProjectId());
  }

  generate(): void {
    if (this.loading()) return;
    if (!Number.isInteger(this.months()) || this.months() < 1 || this.months() > 24) {
      this.error.set('Enter a whole number of months between 1 and 24.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.api
      .synthesizeCareerImpact({
        projectId: this.projectId(),
        months: this.months(),
        role: this.role.trim() || undefined,
        focus: this.focus.trim() || undefined,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (res) => {
          this.result.set(res);
          this.section.set('Summary');
          this.configuring.set(false);
        },
        error: () =>
          this.error.set(
            'Could not create a draft. Check the project and date range, then try again.',
          ),
      });
  }

  download({ draft }: CareerImpactResponse): void {
    const lines = [
      '# Career impact',
      '',
      draft.appraisalSummary,
      '',
      '## Resume bullets',
      '',
      ...draft.resumeBullets.map((item) => '- ' + item),
    ];
    for (const story of draft.starStories) {
      lines.push(
        '',
        '## STAR story',
        '',
        'Situation — ' + story.situation,
        '',
        'Task — ' + story.task,
        '',
        'Action — ' + story.action,
        '',
        'Result — ' + story.result,
      );
    }
    downloadFile(new Blob([lines.join('\n')], { type: 'text/markdown' }), 'career-impact.md');
  }

  copyText(text: string): void {
    if (!text) return;
    void this.toast.copy(text);
  }
}
