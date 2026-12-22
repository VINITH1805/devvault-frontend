export interface Project {
  id: string;
  name: string;
  techStack: string | null;
  color: string | null;
  createdAt: string;
}

export interface ProjectRequest {
  name: string;
  techStack?: string | null;
  color?: string | null;
}
