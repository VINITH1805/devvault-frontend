import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SavedRelease } from '../../models/vault.model';
import { Project } from '../../models/project.model';

@Component({
  selector: 'app-release-list',
  imports: [DatePipe],
  templateUrl: './release-list.html',
  styleUrl: './release-list.scss',
})
export class ReleaseList {
  readonly records = input.required<SavedRelease[]>();
  readonly projects = input.required<Project[]>();
  readonly current = input.required<string>();
  readonly select = output<SavedRelease>();
  readonly filterTag = output<string>();
  readonly names = computed(() => new Map(this.projects().map((p) => [p.id, p.name])));
}
