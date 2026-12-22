import { githubDiffUrl, readDiff } from './github-import';

describe('GitHub import', () => {
  it('maps only supported public URLs to the GitHub API', () => {
    expect(githubDiffUrl('https://github.com/org/repo/pull/34')).toBe(
      'https://api.github.com/repos/org/repo/pulls/34',
    );
    expect(githubDiffUrl('https://github.com/org/repo/commit/abcdef0')).toBe(
      'https://api.github.com/repos/org/repo/commits/abcdef0',
    );
    for (const value of [
      'https://example.org/org/repo/pull/34',
      'https://github.com/../repo/pull/34',
      'https://github.com/org/repo/pull/abc',
    ])
      expect(githubDiffUrl(value)).toBeNull();
  });
  it('rejects unexpected and oversized responses', async () => {
    await expect(readDiff(new Response('diff --git a/file b/file'))).resolves.toContain('a/file');
    await expect(readDiff(new Response('HTML'))).rejects.toThrow();
    await expect(readDiff(new Response('diff --git ' + 'a'.repeat(250000)))).rejects.toThrow();
  });
});
