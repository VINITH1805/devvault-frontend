export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(',')
        .map((tag) => tag.trim().replace(/^#+/, '').trim())
        .filter(Boolean),
    ),
  ];
}

export function scopeFilters(scope: string) {
  if (scope === 'all') return undefined;
  return scope === 'general' ? { general: true } : { projectId: scope };
}

export function downloadMarkdown(markdown: string): void {
  downloadFile(new Blob([markdown], { type: 'text/markdown' }), 'release.md');
}

export function downloadFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
