import { DEMO_MODE } from '../../demo/mode';
import { GithubImport } from './github-import';
import { ReleaseAudience } from '../../models/vault.model';
import {
  inject,
  model,
  Component,
  computed,
  ElementRef,
  viewChild,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
@Component({
  selector: 'app-diff-editor',
  imports: [FormsModule, GithubImport],
  templateUrl: './diff-editor.html',
  styleUrl: './diff-editor.scss',
})
export class DiffEditor {
  readonly demo = inject(DEMO_MODE);
  readonly audiences: ReleaseAudience[] = ['Technical', 'Executive', 'Social'];

  readonly audience = model.required<ReleaseAudience>();
  readonly rawGitDiff = input.required<string>();
  readonly busy = input.required<boolean>();
  readonly imported = output<string>();
  readonly changed = output<string>();
  readonly sample = output<void>();
  readonly cleared = output<void>();
  private paintRef = viewChild<ElementRef<HTMLPreElement>>('paintPre');
  private sourceRef = viewChild<ElementRef<HTMLTextAreaElement>>('sourceArea');

  // Keep the native editor usable without rendering thousands of duplicate DOM nodes.
  private readonly analysis = computed(() => {
    const text = this.rawGitDiff();
    const lines = text.split(/\r?\n/);
    const plain = lines.length > 2000 || text.length > 250000;
    const painted: { num: number; content: string; cls: string }[] = [];
    let add = 0;
    let del = 0;
    for (const [idx, content] of lines.entries()) {
      let cls = '';
      if (content.startsWith('@@')) cls = 'hunk';
      else if (content.startsWith('+') && !content.startsWith('+++')) {
        cls = 'add';
        add++;
      } else if (content.startsWith('-') && !content.startsWith('---')) {
        cls = 'del';
        del++;
      }
      if (!plain) painted.push({ num: idx + 1, content, cls });
    }
    return { painted, plain, stats: text.trim() ? { lines: lines.length, add, del } : null };
  });
  readonly plain = computed(() => this.analysis().plain);
  readonly diffStats = computed(() => this.analysis().stats);
  readonly paintedLines = computed(() => this.analysis().painted);

  syncScroll(): void {
    const source = this.sourceRef()?.nativeElement;
    const paint = this.paintRef()?.nativeElement;
    if (!source || !paint) return;
    paint.scrollTop = source.scrollTop;
    paint.scrollLeft = source.scrollLeft;
  }
}
