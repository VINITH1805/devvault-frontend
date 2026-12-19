import { CommonModule } from '@angular/common';
import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Project } from '../../../models/project.model';
import { CareerImpactResponse } from '../../../models/vault.model';
import { Api } from '../../../services/api';
import { Toast } from '../../../services/toast';

@Component({
  selector: 'app-career-impact-modal',
  imports: [CommonModule, FormsModule],
  template: `
    <div class="backdrop" (click)="close.emit()">
      <div class="dialog" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" aria-label="Career impact">
        <div class="dialog-head">
          <div>
            <h3>Career impact</h3>
            <p>Synthesize appraisal summaries, resume bullets, and STAR stories from your vaulted releases.</p>
          </div>
          <button type="button" class="close-btn" (click)="close.emit()" aria-label="Close">✕</button>
        </div>

        <form class="filters" (ngSubmit)="generate()">
          <label>
            <span>Project scope</span>
            <select [ngModel]="projectId()" (ngModelChange)="projectId.set($event || null)" name="projectId">
              <option value="">All projects</option>
              @for (p of projects(); track p.id) {
                <option [value]="p.id">{{ p.name }}</option>
              }
            </select>
          </label>

          <label>
            <span>Window (months)</span>
            <input type="number" min="1" max="24" [ngModel]="months()" (ngModelChange)="months.set(+$event || 6)" name="months" />
          </label>

          <label>
            <span>Target role</span>
            <input type="text" [(ngModel)]="role" name="role" placeholder="Senior Full Stack Engineer" />
          </label>

          <label>
            <span>Focus</span>
            <input type="text" [(ngModel)]="focus" name="focus" placeholder="Architecture, reliability, AI" />
          </label>

          <div class="form-actions">
            <button type="submit" class="primary" [disabled]="loading()">
              {{ loading() ? 'Synthesizing…' : 'Generate impact draft' }}
            </button>
          </div>
        </form>

        @if (error()) {
          <div class="alert" role="alert">{{ error() }}</div>
        }

        @if (result(); as res) {
          <div class="results">
            <div class="source-meta">
              <span>{{ res.source.releaseCount }} releases</span>
              @if (res.source.from && res.source.to) {
                <span>· {{ res.source.from | date: 'mediumDate' }} – {{ res.source.to | date: 'mediumDate' }}</span>
              }
            </div>

            <section class="block">
              <div class="block-head">
                <h4>Appraisal summary</h4>
                <button type="button" class="plain" (click)="copyText(res.draft.appraisalSummary)">Copy</button>
              </div>
              <p>{{ res.draft.appraisalSummary }}</p>
            </section>

            <section class="block">
              <div class="block-head">
                <h4>Resume bullets</h4>
                <button type="button" class="plain" (click)="copyText(res.draft.resumeBullets.map(b => '• ' + b).join('\n'))">Copy all</button>
              </div>
              <ul>
                @for (bullet of res.draft.resumeBullets; track $index) {
                  <li>{{ bullet }}</li>
                }
              </ul>
            </section>

            @if (res.draft.starStories.length > 0) {
              <section class="block">
                <h4>STAR stories</h4>
                @for (story of res.draft.starStories; track $index) {
                  <div class="star-card">
                    <p><strong>Situation:</strong> {{ story.situation }}</p>
                    <p><strong>Task:</strong> {{ story.task }}</p>
                    <p><strong>Action:</strong> {{ story.action }}</p>
                    <p><strong>Result:</strong> {{ story.result }}</p>
                  </div>
                }
              </section>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .backdrop {
      position: fixed;
      inset: 0;
      background: #06060bbd;
      backdrop-filter: blur(5px);
      display: grid;
      place-items: center;
      padding: 20px;
      z-index: 50;
    }
    .dialog {
      width: min(720px, 95vw);
      max-height: 86vh;
      overflow: auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 24px;
      display: grid;
      gap: 18px;
    }
    .dialog-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      h3 { margin: 0; font-size: 20px; letter-spacing: -0.5px; }
      p { margin: 4px 0 0; color: var(--dim); font-size: 13px; }
    }
    .close-btn {
      border: 1px solid var(--border);
      background: var(--surface-elevated);
      color: var(--text);
      border-radius: 8px;
      padding: 6px 10px;
      cursor: pointer;
    }
    .filters {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      label { display: grid; gap: 6px; font-size: 12px; color: var(--dim); }
      input, select {
        background: #101117;
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 9px 11px;
        color: var(--text);
      }
      .form-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; }
    }
    button.primary {
      background: var(--accent);
      color: #271610;
      border: 0;
      border-radius: 8px;
      padding: 9px 16px;
      font-weight: 650;
      cursor: pointer;
      &:disabled { opacity: 0.5; cursor: default; }
    }
    .alert {
      padding: 10px 13px;
      border-radius: 8px;
      background: #301e26;
      border: 1px solid #6b3544;
      color: #ffb8bb;
      font-size: 13px;
    }
    .results { display: grid; gap: 16px; }
    .source-meta { font: 12px var(--mono); color: var(--dim); }
    .block {
      background: #101117;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
      h4 { margin: 0; font-size: 14px; font-weight: 600; }
      p, li { color: #c5c7d8; font-size: 13.5px; line-height: 1.6; }
      ul { margin: 8px 0 0; padding-left: 18px; li::marker { color: var(--accent); } }
    }
    .block-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .plain { border: 0; background: transparent; color: var(--accent); font-size: 12px; cursor: pointer; padding: 0; }
    .star-card {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid #252734;
      p { margin: 4px 0; }
    }
    @media (max-width: 640px) {
      .filters { grid-template-columns: minmax(0, 1fr); }
    }
  `,
})
export class CareerImpactModal implements OnInit {
  private api = inject(Api);
  private toast = inject(Toast);

  projects = input<Project[]>([]);
  initialProjectId = input<string | null>(null);
  close = output<void>();

  projectId = signal<string | null>(null);
  months = signal(6);
  role = '';
  focus = '';

  loading = signal(false);
  error = signal<string | null>(null);
  result = signal<CareerImpactResponse | null>(null);

  ngOnInit(): void {
    this.projectId.set(this.initialProjectId());
  }

  generate(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(null);

    this.api
      .synthesizeCareerImpact({
        projectId: this.projectId(),
        months: this.months(),
        role: this.role.trim() || undefined,
        focus: this.focus.trim() || undefined,
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.result.set(res),
        error: () => this.error.set('Could not synthesize career impact for this range.'),
      });
  }

  copyText(text: string): void {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => this.toast.show('Copied to clipboard.'));
  }
}