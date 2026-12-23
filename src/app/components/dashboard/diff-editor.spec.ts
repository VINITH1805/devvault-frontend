import { TestBed } from '@angular/core/testing';
import { DiffEditor } from './diff-editor';

describe('DiffEditor', () => {
  it('keeps large diffs readable without a DOM node for every line', () => {
    const fixture = TestBed.createComponent(DiffEditor);
    const ref = fixture.componentRef;
    ref.setInput('audience', 'Technical');
    ref.setInput('busy', false);
    ref.setInput('rawGitDiff', '+new\n'.repeat(2001));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea.plain')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('.line').length).toBe(0);
    expect(fixture.componentInstance.diffStats()?.add).toBe(2001);
    ref.setInput('rawGitDiff', '--- a/file\r\n+++ b/file\r\n-old\r\n+new');
    fixture.detectChanges();
    expect(fixture.componentInstance.diffStats()).toEqual({ lines: 4, add: 1, del: 1 });
    expect(fixture.nativeElement.querySelectorAll('.line').length).toBe(4);
  });
});
