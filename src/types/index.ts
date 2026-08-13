// --- Navigation & Core State ---
export type ActiveTab = 'HOME' | 'SERVERS' | 'SETTINGS';
export type LauncherState = 'LOADING' | 'MISSING_BASE' | 'MISSING_ENGINE' | 'UPDATE_ENGINE' | 'READY';
export type ServerCategory = 'INTERNET' | 'FAVORITES' | 'LAN';

// --- Server Browser & Players ---
export interface GameServer {
  ip: string;
  name: string;
  players: number;
  maxPlayers: number;
  humans: number;
  map: string;
  ping: number;
  gameIndex: string;
  isPassworded: boolean;
  isPure: boolean;
  hasBots: boolean;
}

export interface PlayerInfo {
  score: number;
  ping: number;
  name: string;
}

export interface ServerStatusData {
  cvars: Record<string, string>;
  players: PlayerInfo[];
}

// --- Modals & Interactions ---
export type PasswordIntent = { 
  server: GameServer; 
  action: 'join' | 'join_spec' | 'save';
};

// --- Sorting & Filtering ---
export type SortKey = 'isPassworded' | 'isPure' | 'name' | 'players' | 'map' | 'gameIndex' | 'ping';
export type SortDirection = 'asc' | 'desc';
export type FilterMode = 'ALL' | 'HIDE' | 'SHOW';

export interface ServerFilters {
  empty: FilterMode;
  full: FilterMode;
  password: FilterMode;
  pure: FilterMode;
  bots: FilterMode;
}

// --- Configuration & Settings ---
export interface LaunchSettings {
  resolution: string;
  fullscreen: boolean;
  hunkMegs: number;
  devMode: boolean;
  renderer: string;
}

export interface BrowserSettings {
  autoRefreshDetails: boolean;
}

// --- Utilities ---
export interface ProgressPayload {
  file_name: string;
  downloaded: number;
  total: number;
}

export interface NewsItem {
  id: string;
  date: string;
  title: string;
  body: string;
}

export interface MapMetadata {
  default_name: string;
  modes: Record<string, string>;
}
