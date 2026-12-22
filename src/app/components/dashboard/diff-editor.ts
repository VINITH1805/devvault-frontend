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

  readonly diffStats = computed(() => {
    const text = this.rawGitDiff();
    if (!text.trim()) return null;
    const lines = text.split('\n');
    let add = 0;
    let del = 0;
    for (const line of lines) {
      if (line.startsWith('+') && !line.startsWith('+++')) add++;
      else if (line.startsWith('-') && !line.startsWith('---')) del++;
    }
    return { lines: lines.length, add, del };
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

  syncScroll(): void {
    const source = this.sourceRef()?.nativeElement;
    const paint = this.paintRef()?.nativeElement;
    if (!source || !paint) return;
    paint.scrollTop = source.scrollTop;
    paint.scrollLeft = source.scrollLeft;
  }
}
