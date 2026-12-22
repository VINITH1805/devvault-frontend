import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';

export function githubDiffUrl(value: string): string | null {
  const match =
    /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(pull|commit)\/([a-f0-9]+)\/?$/i.exec(
      value.trim(),
    );
  if (!match) return null;
  const [, owner, repo, kind, id] = match;
  if ([owner, repo].some((part) => /^\.+$/.test(part))) return null;
  const pull = kind.toLowerCase() === 'pull';
  if (pull ? !/^[1-9]\d*$/.test(id) : !/^[a-f0-9]{7,40}$/i.test(id)) return null;
  return `https://api.github.com/repos/${owner}/${repo}/${pull ? 'pulls' : 'commits'}/${id}`;
}

export async function readDiff(response: Response): Promise<string> {
  if (!response.ok || !response.body) throw new Error('Unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 250_000) throw new Error('Diff too large');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    if (!text.startsWith('diff --git ')) throw new Error('Unexpected response');
    return text;
  } finally {
    await reader.cancel();
  }
}

@Component({
  selector: 'app-github-import',
  template: ` <button type="button" [disabled]="busy()" (click)="dialog.showModal()">
      Import GitHub
    </button>
    <dialog #dialog aria-labelledby="import-heading" (close)="cancel()">
      <form (submit)="$event.preventDefault(); load(url.value, dialog)">
        <h2 id="import-heading">Import from GitHub</h2>
        <label
          >Public pull request or commit URL
          <input
            #url
            type="url"
            required
            autofocus
            placeholder="https://github.com/owner/repo/pull/123"
            [disabled]="loading()"
          />
        </label>
        <p>Import replaces your editor contents. Review the diff before generating notes.</p>
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
        <div>
          <button type="button" (click)="dialog.close()">Cancel</button>
          <button class="primary" type="submit" [disabled]="loading()">
            {{ loading() ? 'Importing…' : 'Import diff' }}
          </button>
        </div>
      </form>
    </dialog>`,
  styles: `
    button {
      background: none;
      border: 0;
      padding: 0;
      font-size: 12.5px;
      color: var(--dim);
      cursor: pointer;
    }
    button:hover {
      color: var(--accent);
    }
    dialog {
      width: min(460px, 92vw);
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
    }
    dialog::backdrop {
      background: #06060bbd;
    }
    h2 {
      margin: 0 0 14px;
      font-size: 19px;
    }
    label,
    p {
      font-size: 13px;
      color: var(--dim);
    }
    input {
      display: block;
      width: 100%;
      margin-top: 6px;
      background: #101117;
      color: var(--text);
      border: 1px solid var(--border);
      padding: 10px;
      border-radius: 8px;
    }
    div {
      display: flex;
      gap: 16px;
      justify-content: flex-end;
    }
    .primary {
      padding: 8px 14px;
      background: var(--accent);
      color: #271610;
      border-radius: 8px;
    }
    [role='alert'] {
      color: var(--red);
    }
  `,
})
export class GithubImport {
  readonly busy = input.required<boolean>();
  readonly imported = output<string>();
  readonly loading = signal(false);
  readonly error = signal('');
  private controller?: AbortController;
  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
  }
  cancel() {
    this.controller?.abort();
    this.controller = undefined;
    this.loading.set(false);
    this.error.set('');
  }
  async load(value: string, dialog: HTMLDialogElement) {
    if (this.loading() || this.busy()) return;
    const url = githubDiffUrl(value);
    if (!url) {
      this.error.set('Enter a public GitHub pull request or commit URL.');
      return;
    }
    const request = (this.controller = new AbortController());
    const timer = setTimeout(() => request.abort(), 20000);
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await fetch(url, {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: request.signal,
        headers: { Accept: 'application/vnd.github.diff' },
      });
      const diff = await readDiff(response);
      if (dialog.open && this.controller === request && !this.busy()) {
        this.imported.emit(diff);
        dialog.close();
      }
    } catch {
      if (this.controller === request)
        this.error.set(
          'Could not load this diff. Check the public URL or paste a diff under 250 KB manually.',
        );
    } finally {
      clearTimeout(timer);
      if (this.controller === request) this.loading.set(false);
    }
  }
}
