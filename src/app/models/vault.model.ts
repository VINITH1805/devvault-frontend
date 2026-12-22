export type ReleaseAudience = 'Technical' | 'Executive' | 'Social';

export interface GenerateReleaseRequest {
  rawGitDiff: string;
  audience?: ReleaseAudience;
}

export interface GenerationMetadata {
  modelUsed: string;
  fallbackUsed: boolean;
  durationMs: number;
}

export interface GenerateReleaseResponse {
  audience?: ReleaseAudience;
  primaryContent?: string;
  semanticVersion: string;
  markdownNotes: string;
  executiveSummary?: string | null;
  socialPost: string;
  generationMetadata?: GenerationMetadata;
}

export interface SaveReleaseRequest {
  projectId?: string | null;
  title: string;
  rawInput: string;
  markdownNotes: string;
  executiveSummary?: string | null;
  socialPost: string;
  semanticVersion: string;
  tags?: string[];
}

export interface UpdateReleaseRequest {
  title?: string;
  tags?: string[];
}

export interface SavedRelease {
  id: string;
  userId: string;
  projectId?: string | null;
  title: string;
  rawInput: string;
  markdownNotes: string;
  executiveSummary?: string | null;
  socialPost: string;
  semanticVersion: string;
  tags?: string[];
  createdAt: string;
}

export interface VaultHistoryFilters {
  projectId?: string | null;
  general?: boolean;
  search?: string;
  tag?: string;
}

export interface CareerImpactRequest {
  projectId?: string | null;
  months?: number;
  role?: string;
  focus?: string;
}

export interface CareerStory {
  situation: string;
  task: string;
  action: string;
  result: string;
}

export interface CareerDraft {
  appraisalSummary: string;
  resumeBullets: string[];
  starStories: CareerStory[];
}

export interface CareerSource {
  releaseCount: number;
  from: string | null;
  to: string | null;
}

export interface CareerImpactResponse {
  projectId: string | null;
  months: number;
  source: CareerSource;
  draft: CareerDraft;
}
