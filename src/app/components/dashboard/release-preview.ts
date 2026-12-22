import {
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-release-preview',
  templateUrl: './release-preview.html',
  styleUrl: './release-preview.scss',
})
export class ReleasePreview {
  readonly generating = input.required<boolean>();
  readonly ready = input.required<boolean>();
  readonly hasInput = input.required<boolean>();
  readonly content = input.required<string>();
  readonly format = input.required<string>();
  readonly sample = output<void>();
  readonly copy = output<void>();
  readonly download = output<void>();
  readonly source = signal(false);
  private readonly draft = viewChild<ElementRef<HTMLElement>>('draft');

  constructor() {
    // Start each format or source view at the top without rebuilding the region.
    effect(() => {
      this.format();
      this.source();
      const region = this.draft()?.nativeElement;
      if (region) {
        region.scrollTop = 0;
        region.scrollLeft = 0;
      }
    });
  }

  readonly words = computed(() => this.content().match(/\S+/g)?.length ?? 0);

  // A deliberately small, text-only preview. Never interpret model output as HTML.
  readonly lines = computed(() => {
    let fence = '';
    return this.content()
      .split(/\r?\n/)
      .map((line) => {
        const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
        if (marker && (!fence || marker === fence)) {
          fence = fence ? '' : marker;
          return { kind: 'marker', text: '' };
        }
        if (fence) return { kind: 'code', text: line };
        if (/^#{1,6}\s/.test(line)) return { kind: 'heading', text: line.replace(/^#+\s+/, '') };
        if (/^\s*[-*+]\s/.test(line))
          return { kind: 'bullet', text: line.replace(/^\s*[-*+]\s+/, '') };
        return { kind: line.trim() ? 'text' : 'space', text: line };
      });
  });
}
