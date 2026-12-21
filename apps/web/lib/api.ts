export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000';

export type UserRole = 'fan' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface MatchItem {
  id: string;
  title: string;
  team1: string;
  team2: string;
  status: 'UPCOMING' | 'LIVE' | 'COMPLETED' | 'ABANDONED';
  currentInnings: number;
  createdAt: string;
  updatedAt: string;
}

export interface FieldValidationError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: FieldValidationError[];
  public readonly isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    details?: FieldValidationError[],
    isNetworkError = false
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the Krikbuzz Live API server. Please ensure the backend is running on port 4000.',
      0,
      'BACKEND_UNAVAILABLE',
      undefined,
      true
    );
  }

  let data: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errObj = (typeof data === 'object' && data !== null ? data : {}) as {
      error?: string;
      code?: string;
      details?: FieldValidationError[];
    };
    throw new ApiError(
      errObj.error || `Request failed with status ${response.status}`,
      response.status,
      errObj.code || 'API_ERROR',
      errObj.details,
      false
    );
  }

  return data as T;
}

export async function getHealthApi(): Promise<{ status: string }> {
  return request<{ status: string }>('/api/health');
}

export async function signupApi(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginApi(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getMeApi(token: string): Promise<{ user: AuthUser }> {
  return request<{ user: AuthUser }>('/api/auth/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function getMatchesApi(): Promise<{ matches: MatchItem[] }> {
  return request<{ matches: MatchItem[] }>('/api/matches', {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function createMatchApi(
  token: string,
  payload: {
    title: string;
    team1: string;
    team2: string;
    status?: MatchItem['status'];
  }
): Promise<{ match: MatchItem }> {
  return request<{ match: MatchItem }>('/api/matches', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}
