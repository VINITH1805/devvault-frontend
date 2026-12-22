import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class Toast {
  private readonly _message = signal<string | null>(null);
  private timerId: ReturnType<typeof setTimeout> | null = null;

  readonly message = this._message.asReadonly();

  show(message: string, durationMs = 3500): void {
    this._message.set(message);
    if (this.timerId) {
      clearTimeout(this.timerId);
    }
    this.timerId = setTimeout(() => {
      this._message.set(null);
      this.timerId = null;
    }, durationMs);
  }

  async copy(text: string): Promise<void> {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.show('Copied to clipboard.');
    } catch {
      this.show('Clipboard unavailable. Select and copy the text manually.');
    }
  }

  clear(): void {
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this._message.set(null);
  }
}
