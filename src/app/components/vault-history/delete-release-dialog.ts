import { afterNextRender, Component, ElementRef, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-delete-release-dialog',
  template: `
    <dialog
      #modal
      aria-labelledby="delete-heading"
      aria-describedby="delete-copy"
      (cancel)="cancelled.emit()"
    >
      <h2 id="delete-heading">Delete release?</h2>
      <p id="delete-copy">
        This permanently deletes <strong>“{{ title() }}”</strong> and its saved input from My Vault.
        You can’t undo this action.
      </p>
      <div>
        <button type="button" autofocus (click)="cancelled.emit()">Cancel</button>
        <button type="button" class="danger" (click)="confirmed.emit()">Delete release</button>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(420px, 92%);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--surface);
      padding: 22px;
      overflow-wrap: anywhere;
    }
    dialog::backdrop {
      background: #070812bf;
      backdrop-filter: blur(4px);
    }
    h2 {
      margin: 0;
      font-size: 18px;
      letter-spacing: -0.5px;
    }
    p {
      color: var(--dim);
      font-size: 14px;
      margin: 8px 0 22px;
      line-height: 1.6;
    }
    strong {
      color: var(--text);
    }
    div {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
    }
    button {
      background: var(--surface-elevated);
      border: 1px solid var(--border);
      padding: 10px 15px;
      font-size: 13px;
      font-weight: 550;
      border-radius: 8px;
      cursor: pointer;
    }
    .danger {
      background: #33212b;
      color: #ffb2b5;
      border-color: #603340;
    }
    button:hover {
      border-color: var(--accent);
    }
    @media (max-width: 420px) {
      div {
        flex-direction: column-reverse;
      }
    }
  `,
})
export class DeleteReleaseDialog {
  readonly title = input.required<string>();
  readonly cancelled = output<void>();
  readonly confirmed = output<void>();
  private modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  constructor() {
    afterNextRender(() => this.modal().nativeElement.showModal());
  }
}
