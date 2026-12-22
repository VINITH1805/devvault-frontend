import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SavedRelease } from '../../models/vault.model';
import { Project } from '../../models/project.model';
@Component({
  selector: 'app-recent-releases',
  imports: [DatePipe, RouterLink],
  templateUrl: './recent-releases.html',
  styleUrl: './recent-releases.scss',
})
export class RecentReleases {
  readonly recentReleases = input.required<SavedRelease[]>();
  readonly projects = input.required<Project[]>();
  readonly loadingRecent = input.required<boolean>();
  readonly busy = input.required<boolean>();
  readonly selected = output<SavedRelease>();
  projectNameFor(projectId?: string | null): string {
    if (!projectId) return 'General';
    return this.projects().find((p) => p.id === projectId)?.name ?? 'Project';
  }
}
