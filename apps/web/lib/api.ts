export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000';

export function getWsBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL?.trim().replace(/\/+$/, '');
  if (explicit) {
    return explicit;
  }
  if (API_BASE_URL.startsWith('https://')) {
    return API_BASE_URL.replace(/^https:\/\//, 'wss://');
  }
  return API_BASE_URL.replace(/^http:\/\//, 'ws://');
}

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
  currentCycle?: number;
  currentInnings: number;
  createdAt: string;
  updatedAt: string;
}

export interface BallScoreSnapshot {
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
}

export interface BallEvent {
  seq: number;
  innings: number;
  cycle: number;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extrasType: 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null;
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  createdAt: string;
  score: BallScoreSnapshot;
}

export interface InningsHistoryItem {
  id: string;
  cycle: number;
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  status: 'ACTIVE' | 'COMPLETED';
}

export interface ScorecardData {
  match: {
    id: string;
    title: string;
    team1: string;
    team2: string;
    status: MatchItem['status'];
    currentCycle: number;
    currentInnings: number;
  };
  currentCycle: number;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  striker: string;
  nonStriker: string;
  currentBowler: string;
  status: MatchItem['status'];
  inningsStatus: 'ACTIVE' | 'COMPLETED';
  latestSeq: number;
  currentOver: BallEvent[];
  recentBalls: BallEvent[];
  inningsHistory: InningsHistoryItem[];
}

export interface CommentaryItem {
  id: string;
  matchId: string;
  ballId: string;
  seq: number;
  text: string;
  source: string;
  createdAt: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionItem {
  id: string;
  matchId: string;
  userId: string;
  cycle: number;
  inningsNumber: number;
  over: number;
  bucket: PredictionBucket;
  pointsAwarded: number | null;
  isCorrect: boolean | null;
  scoredAt: string | null;
  createdAt: string;
}

export interface LeaderboardRow {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  predictionsMade: number;
}

export interface ChatMessageItem {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface InningsSummaryItem {
  id: string;
  cycle?: number;
  inningsNumber?: number;
  battingTeam: string;
  bowlingTeam: string;
  summaryText: string;
  battingHighlights: string[];
  bowlingHighlights: string[];
  keyOvers: Array<{ over: number; runs: number; wickets: number }>;
  source: string;
  createdAt: string;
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
      'Unable to reach the Krikbuzz Live API server.',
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

export async function googleLoginApi(idToken: string): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export async function getMeApi(token: string): Promise<{ user: AuthUser }> {
  return request<{ user: AuthUser }>('/api/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getMatchesApi(): Promise<{ matches: MatchItem[] }> {
  return request<{ matches: MatchItem[] }>('/api/matches', {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function getMatchScorecardApi(
  matchId: string,
  signal?: AbortSignal
): Promise<ScorecardData> {
  return request<ScorecardData>(`/api/matches/${encodeURIComponent(matchId)}/scorecard`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
}

export async function getMatchBallsApi(
  matchId: string,
  since: number,
  signal?: AbortSignal
): Promise<{ balls: BallEvent[] }> {
  return request<{ balls: BallEvent[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    { method: 'GET', cache: 'no-store', signal }
  );
}

export async function getMatchCommentaryApi(
  matchId: string,
  since = 0,
  signal?: AbortSignal
): Promise<{ commentary: CommentaryItem[] }> {
  return request<{ commentary: CommentaryItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/commentary?since=${since}`,
    { method: 'GET', cache: 'no-store', signal }
  );
}

export async function getMatchSummariesApi(
  matchId: string
): Promise<{ summaries: InningsSummaryItem[] }> {
  return request<{ summaries: InningsSummaryItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/summaries`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function submitPredictionApi(
  token: string,
  matchId: string,
  payload: { innings: number; over: number; bucket: PredictionBucket }
): Promise<{ prediction: PredictionItem }> {
  return request<{ prediction: PredictionItem }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }
  );
}

export async function getMyPredictionsApi(
  token: string,
  matchId: string
): Promise<{ predictions: PredictionItem[] }> {
  return request<{ predictions: PredictionItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }
  );
}

export async function getLeaderboardApi(
  matchId: string
): Promise<{ leaderboard: LeaderboardRow[] }> {
  return request<{ leaderboard: LeaderboardRow[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function getChatMessagesApi(
  matchId: string
): Promise<{ messages: ChatMessageItem[] }> {
  return request<{ messages: ChatMessageItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function postChatMessageApi(
  token: string,
  matchId: string,
  text: string
): Promise<{ message: ChatMessageItem }> {
  return request<{ message: ChatMessageItem }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text }),
    }
  );
}

export async function askMatchApi(
  matchId: string,
  question: string
): Promise<{ answer: string; intent?: string }> {
  return request<{ answer: string; intent?: string }>(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    {
      method: 'POST',
      body: JSON.stringify({ question }),
    }
  );
}

export async function simulateDeliveryApi(
  token: string,
  matchId: string
): Promise<{ ball: BallEvent; scorecard: ScorecardData }> {
  return request<{ ball: BallEvent; scorecard: ScorecardData }>(
    `/api/matches/${encodeURIComponent(matchId)}/simulate`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    }
  );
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
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}

export interface MatchAnalyticsData {
  matchId: string;
  cycle: number;
  currentInnings: number;
  manhattan: Array<{
    inningsNumber: number;
    battingTeam: string;
    over: number;
    overLabel: number;
    runs: number;
    extras: number;
    wickets: number;
  }>;
  worm: Array<{
    inningsNumber: number;
    battingTeam: string;
    legalBall: number;
    overs: string;
    cumulativeRuns: number;
    wickets: number;
  }>;
  runRateProgression: Array<{
    inningsNumber: number;
    over: number;
    overLabel: number;
    overRunRate: number;
    cumulativeRunRate: number;
    requiredRunRate: number | null;
  }>;
  wicketsTimeline: Array<{
    seq: number;
    inningsNumber: number;
    over: number;
    ball: number;
    overs: string;
    batter: string;
    bowler: string;
    wicketType: string | null;
    scoreRuns: number;
    scoreWickets: number;
  }>;
  boundaries: {
    fours: number;
    sixes: number;
    boundaryRuns: number;
    totalRuns: number;
    totalLegalBalls: number;
    dotBalls: number;
    dotBallPercentage: number;
  };
}

export interface MatchPlayersData {
  matchId: string;
  cycle: number;
  innings: Array<{
    inningsNumber: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    batters: Array<{
      name: string;
      runs: number;
      ballsFaced: number;
      fours: number;
      sixes: number;
      strikeRate: number;
      isOut: boolean;
      dismissalText: string;
    }>;
    bowlers: Array<{
      name: string;
      legalBalls: number;
      overs: string;
      runsConceded: number;
      wickets: number;
      economyRate: number;
      wides: number;
      noBalls: number;
    }>;
  }>;
}

export interface MatchHistoryData {
  matchId: string;
  currentCycle: number;
  innings: Array<{
    id: string;
    cycle: number;
    inningsNumber: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    status: 'ACTIVE' | 'COMPLETED';
    createdAt: string;
    summary: {
      summaryText: string;
      battingHighlights: string[];
      bowlingHighlights: string[];
      source: string;
    } | null;
  }>;
}

export interface TacticalInsightsData {
  matchId: string;
  cycle: number;
  inningsNumber: number;
  overs: string;
  momentum: 'BATTING' | 'BOWLING' | 'BALANCED';
  insights: string[];
  narrative: string;
  source: string;
  calculatedAt: string;
}

export interface AdminDiagnosticsData {
  status: string;
  uptimeSeconds: number;
  database: { connected: boolean };
  redis: { connected: boolean };
  websocket: { activeClients: number };
  simulator: { running: boolean; matchId: string; intervalMs: number };
  ai: {
    configuredMode: string;
    activeProvider: string;
    geminiConfigured: boolean;
    groqConfigured: boolean;
    model: string;
    failureCount: number;
    lastFailureAt: string | null;
  };
  latestDemoSeq: number;
  latestBallAt: string | null;
  latestCommentary: {
    seq: number;
    source: string;
    provider: string | null;
    createdAt: string;
  } | null;
}

export interface ProfileStatsData {
  totalPoints: number;
  predictionsMade: number;
  scoredPredictions: number;
  correctPredictions: number;
  accuracy: number;
  matchesParticipated: number;
  recentPredictions: Array<{
    id: string;
    matchId: string;
    matchTitle: string;
    cycle: number;
    inningsNumber: number;
    over: number;
    bucket: string;
    pointsAwarded: number | null;
    isCorrect: boolean | null;
    createdAt: string;
  }>;
}

export async function getMatchAnalyticsApi(
  matchId: string
): Promise<MatchAnalyticsData> {
  return request<MatchAnalyticsData>(
    `/api/matches/${encodeURIComponent(matchId)}/analytics`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function getMatchPlayersApi(
  matchId: string
): Promise<MatchPlayersData> {
  return request<MatchPlayersData>(
    `/api/matches/${encodeURIComponent(matchId)}/players`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function getMatchHistoryApi(
  matchId: string
): Promise<MatchHistoryData> {
  return request<MatchHistoryData>(
    `/api/matches/${encodeURIComponent(matchId)}/history`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function getMatchInsightsApi(
  matchId: string
): Promise<TacticalInsightsData> {
  return request<TacticalInsightsData>(
    `/api/matches/${encodeURIComponent(matchId)}/insights`,
    { method: 'GET', cache: 'no-store' }
  );
}

export async function getAdminDiagnosticsApi(
  token: string
): Promise<AdminDiagnosticsData> {
  return request<AdminDiagnosticsData>('/api/admin/diagnostics', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

export async function getMyProfileStatsApi(
  token: string
): Promise<ProfileStatsData> {
  return request<ProfileStatsData>('/api/auth/me/stats', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}
