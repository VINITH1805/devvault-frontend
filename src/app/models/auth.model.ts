export type OAuthProvider = 'github' | 'google';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  email: string | null;
  avatarUrl: string;
  linkedProviders: OAuthProvider[];
}

export interface AuthTokenResponse {
  accessToken: string;
  expiresAt: string;
  user: AuthUser;
}

export interface AuthProvidersResponse {
  providers: OAuthProvider[];
}

export interface ActiveSession {
  id: string;
  provider: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}
