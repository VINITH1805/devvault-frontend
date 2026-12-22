import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { delay, of, throwError } from 'rxjs';
import { Project } from '../models/project.model';
import {
  CareerImpactRequest,
  CareerImpactResponse,
  GenerateReleaseRequest,
  GenerateReleaseResponse,
  SavedRelease,
} from '../models/vault.model';
import { environment } from '../../environments/environment';

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

function generate({ rawGitDiff, audience }: GenerateReleaseRequest): GenerateReleaseResponse {
  const lines = rawGitDiff.trim().split(/\r?\n/);
  const added = lines.filter((l) => /^\+(?!\+\+)/.test(l)).length;
  const removed = lines.filter((l) => /^-(?!--)/.test(l)).length;
  const file = lines.find((l) => l.startsWith('diff --git '))?.split(' b/')[1];
  const summary = lines
    .find((l) => /^(feat|fix|docs|perf|refactor)(\(.+?\))?!?:/i.test(l))
    ?.replace(/^[^:]+:\s*/, '');
  const session =
    rawGitDiff.includes('issueOneTimeCode(session)') &&
    rawGitDiff.includes('storeRefreshToken(session)');
  const title = session ? 'New sign-in flow' : (summary || file || lines[0]).slice(0, 100);
  const detail =
    added + removed
      ? `${added} additions and ${removed} deletions`
      : `${lines.length} lines of release notes`;
  const notes = session
    ? 'Create a session and store its refresh token before returning a one-time code.'
    : 'Review the changes and verify the affected workflows before shipping.';
  return {
    audience,
    semanticVersion: /^fix[:(]/im.test(rawGitDiff) ? 'Patch' : 'Minor',
    markdownNotes: `## ${title}\n- ${notes}\n- ${detail}`,
    executiveSummary: session
      ? 'The new sign-in flow gives each device its own session. Users can manage access across devices.'
      : `The team prepared “${title}” for review. The update includes ${detail}.`,
    socialPost: session
      ? 'Sign in on your laptop, manage access from your phone. Device sessions are here!'
      : `New in this release: ${title}. Take a look and tell us what you think!`,
  };
}

@Injectable({ providedIn: 'root' })
export class DemoStore {
  private projects: Project[] = [
    { id: 'atlas', name: 'Atlas API', techStack: '.NET', color: '#fd9868', createdAt: daysAgo(20) },
  ];
  private releases: SavedRelease[] = [
    {
      title: 'Filter releases by tag',
      projectId: null,
      tags: ['vault', 'search'],
      rawInput: 'feat: Filter releases by tag',
      markdownNotes:
        '## Release search\n- Filter the vault by tag.\n- Keep the active project selected.',
      executiveSummary: 'Teams can now find related releases across projects.',
      socialPost: 'Find every release with a single tag.',
    },
    {
      title: 'Export a Markdown changelog',
      projectId: null,
      tags: ['export'],
      rawInput: 'feat: Export a Markdown changelog',
      markdownNotes: '## Changelog export\n- Download the current project history as Markdown.',
      executiveSummary: 'Teams can reuse release history in their documentation.',
      socialPost: 'Your project history is ready to download.',
    },
    {
      title: 'Retry interrupted uploads',
      projectId: 'atlas',
      tags: ['api'],
      rawInput: 'fix: Retry interrupted uploads',
      markdownNotes: '## Upload recovery\n- Retry interrupted uploads automatically.',
      executiveSummary: 'Interrupted uploads can recover without manual intervention.',
      socialPost: 'A dropped connection no longer means starting over.',
    },
  ].map((r, i) => ({
    ...r,
    id: String(i),
    userId: 'demo',
    createdAt: daysAgo(2 + i * 4),
    semanticVersion: i === 2 ? 'Patch' : 'Minor',
  }));

  private impact({
    projectId = null,
    months = 6,
    role,
    focus,
  }: CareerImpactRequest): CareerImpactResponse {
    const start = new Date();
    start.setUTCMonth(start.getUTCMonth() - months);
    const list = this.releases.filter(
      (r) => (!projectId || r.projectId === projectId) && r.createdAt >= start.toISOString(),
    );
    const first = list[0];
    if (!first) throw new HttpErrorResponse({ status: 404 });
    return {
      projectId,
      months,
      source: {
        releaseCount: list.length,
        from: list[list.length - 1].createdAt,
        to: first.createdAt,
      },
      draft: {
        appraisalSummary: `As a ${role || 'developer'}, I contributed to ${list.length} releases focused on ${focus || 'product improvements'}, including “${first.title}”.`,
        resumeBullets: list
          .slice(0, 5)
          .map((r) => `Delivered “${r.title}”. ${r.executiveSummary || ''}`),
        starStories: [
          {
            situation: 'The team needed a clearer release process.',
            task: `Ship “${first.title}” and communicate the change.`,
            action: 'I documented the technical changes and prepared a stakeholder summary.',
            result: first.executiveSummary || 'The team received a release brief.',
          },
        ],
      },
    };
  }

  handle(req: HttpRequest<unknown>): unknown {
    const url = new URL(req.url, document.baseURI);
    const path = url.pathname;
    if (url.origin !== new URL(environment.apiUrl).origin)
      throw new HttpErrorResponse({ status: 403 });
    const method = req.method;
    const body = req.body as Record<string, unknown>;
    const id = path.split('/').pop();
    if (path === '/api/projects') {
      if (method === 'GET') return this.projects;
      if (method === 'POST') {
        const project = { ...body, id: crypto.randomUUID(), createdAt: daysAgo(0) };
        this.projects.push(project as Project);
        return project;
      }
    }
    if (/^\/api\/projects\/[^/]+$/.test(path)) {
      const p = this.projects.find((p) => p.id === id);
      if (p && method === 'PUT') return Object.assign(p, body);
      if (p && method === 'DELETE') {
        this.projects = this.projects.filter((x) => x !== p);
        for (const r of this.releases) if (r.projectId === id) r.projectId = null;
        return null;
      }
    }
    if (method === 'POST' && path === '/api/generate')
      return generate(body as unknown as GenerateReleaseRequest);
    if (method === 'POST' && path === '/api/career/impact')
      return this.impact(body as CareerImpactRequest);
    if (method === 'POST' && path === '/api/vault') {
      const saved = { ...body, id: crypto.randomUUID(), createdAt: daysAgo(0), userId: 'demo' };
      this.releases.unshift(saved as SavedRelease);
      return saved;
    }
    if (method === 'GET' && (path === '/api/vault/history' || path === '/api/vault/changelog')) {
      const q = req.params;
      const list = this.releases.filter(
        (r) =>
          (!q.has('projectId') || r.projectId === q.get('projectId')) &&
          (!q.has('general') || !r.projectId) &&
          (!q.has('tag') || r.tags?.includes(q.get('tag')!)) &&
          (!q.has('search') ||
            [r.title, r.markdownNotes, r.tags]
              .join(' ')
              .toLowerCase()
              .includes(q.get('search')!.toLowerCase())),
      );
      if (path.endsWith('/changelog'))
        return new Blob([list.map((r) => '# ' + r.title + '\n\n' + r.markdownNotes).join('\n\n')], {
          type: 'text/markdown',
        });
      return list;
    }
    if (/^\/api\/vault\/[^/]+$/.test(path)) {
      const item = this.releases.find((r) => r.id === id);
      if (item && method === 'GET') return item;
      if (item && method === 'PATCH') return Object.assign(item, body);
      if (item && method === 'DELETE') {
        this.releases = this.releases.filter((r) => r !== item);
        return null;
      }
    }
    throw new HttpErrorResponse({ status: 404 });
  }
}

// Never forward unmatched requests to the network, even if a real account is open in another tab.
export const demoInterceptor: HttpInterceptorFn = (req) => {
  try {
    const body = structuredClone(inject(DemoStore).handle(req));
    return of(new HttpResponse({ body })).pipe(delay(req.url.endsWith('/generate') ? 600 : 0));
  } catch (error) {
    return throwError(() => error);
  }
};
