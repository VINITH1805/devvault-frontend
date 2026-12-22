import { TestBed } from '@angular/core/testing';
import { ReleasePreview } from './release-preview';

describe('ReleasePreview', () => {
  it('renders basic Markdown without treating generated HTML as markup', () => {
    const fixture = TestBed.createComponent(ReleasePreview);
    const draft = '## Updates\n- <img src="example">\n```ts\n# literal\n```';
    const ref = fixture.componentRef;
    ref.setInput('generating', false);
    ref.setInput('ready', true);
    ref.setInput('hasInput', true);
    ref.setInput('content', draft);
    ref.setInput('format', 'markdown');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('h3')?.textContent).toBe('Updates');
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('.bullet')?.textContent).toBe('<img src="example">');
    expect(host.querySelector('.code')?.textContent).toBe('# literal');
    fixture.componentInstance.source.set(true);
    fixture.detectChanges();
    expect(host.querySelector('.draft-pre')?.textContent).toBe(draft);
    ref.setInput('generating', true);
    fixture.detectChanges();
    expect(host.querySelector('[role=status]')).toBeTruthy();
    expect(host.querySelector('.draft-pre')).toBeNull();
  });
});
