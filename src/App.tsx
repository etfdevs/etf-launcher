import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath } from '@tauri-apps/plugin-opener';
import { getCurrentWindow } from '@tauri-apps/api/window';
import './App.css';
import etfLogo from './assets/etf.svg';

// --- Types & Interfaces ---
type ActiveTab = 'HOME' | 'SERVERS' | 'SETTINGS';
type LauncherState = 'LOADING' | 'MISSING_BASE' | 'MISSING_ENGINE' | 'UPDATE_ENGINE' | 'READY';
type ServerCategory = 'INTERNET' | 'FAVORITES' | 'LAN';

// Add these below your existing types:
interface GameServer {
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

interface PlayerInfo {
  score: number;
  ping: number;
  name: string;
}

interface ServerStatusData {
  cvars: Record<string, string>;
  players: PlayerInfo[];
}

interface ProgressPayload {
  file_name: string;
  downloaded: number;
  total: number;
}

interface NewsItem {
  id: string;
  date: string;
  title: string;
  body: string;
}
  
type FilterMode = 'ALL' | 'HIDE' | 'SHOW';

interface ServerFilters {
  empty: FilterMode;
  full: FilterMode;
  password: FilterMode;
  pure: FilterMode;
  bots: FilterMode;
}

interface LaunchSettings {
  resolution: string;
  fullscreen: boolean;
  hunkMegs: number;
  devMode: boolean;
  renderer: string;
}

// NEW: Dedicated interface for launcher/browser behavior
interface BrowserSettings {
  autoRefreshDetails: boolean;
}

// --- Helper ---
function formatReleaseDate(isoDateString: string): string {
    if (isoDateString === "unknown" || !isoDateString) return "Unknown Build";
    try {
        const date = new Date(isoDateString);
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
        return isoDateString; 
    }
}

export default function App() {
  // --- Navigation & Core State ---
  const [activeTab, setActiveTab] = useState<ActiveTab>('HOME');
  const [launcherState, setLauncherState] = useState<LauncherState>('LOADING');
  const [installDir, setInstallDir] = useState<string>(() => {
    return localStorage.getItem("etf_install_dir") || ""; 
  });
  
  // --- UI Status States ---
  const [gameStatus, setGameStatus] = useState<string>("Checking files...");
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [currentFile, setCurrentFile] = useState<string>("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // --- Version States ---
  const [launcherVersion] = useState<string>("v0.3.0");
  const [displayEteVersion, setDisplayEteVersion] = useState<string>("Checking...");
  const [displayEtfVersion] = useState<string>("v2.0.0 Early Access");
  const [eteRemoteVersion, setEteRemoteVersion] = useState<string>("latest");

  // --- Launch Settings State (NEW) ---
  const [launchSettings, setLaunchSettings] = useState<LaunchSettings>(() => {
    try {
      const saved = localStorage.getItem("etf_launch_settings");
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return { resolution: "Native", fullscreen: true, hunkMegs: 256, devMode: false, renderer: "opengl" };
  });

  const updateSetting = <K extends keyof LaunchSettings>(key: K, value: LaunchSettings[K]) => {
    const updated = { ...launchSettings, [key]: value };
    setLaunchSettings(updated);
    localStorage.setItem("etf_launch_settings", JSON.stringify(updated));
  };

// --- Browser Settings State ---
  const [browserSettings, setBrowserSettings] = useState<BrowserSettings>(() => {
    try {
      const saved = localStorage.getItem("etf_browser_settings");
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return { autoRefreshDetails: false };
  });

  const updateBrowserSetting = <K extends keyof BrowserSettings>(key: K, value: BrowserSettings[K]) => {
    const updated = { ...browserSettings, [key]: value };
    setBrowserSettings(updated);
    localStorage.setItem("etf_browser_settings", JSON.stringify(updated));
  };

  // --- Server Browser State ---
  const [serverCategory, setServerCategory] = useState<ServerCategory>('INTERNET');
  const [servers, setServers] = useState<GameServer[]>([]);
  const [isFetchingServers, setIsFetchingServers] = useState<boolean>(false);
  const [selectedServer, setSelectedServer] = useState<GameServer | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; server: GameServer } | null>(null);
  const [hoveredContextIdx, setHoveredContextIdx] = useState<number | null>(null);
  type PasswordIntent = { server: GameServer; action: 'join' | 'save' };
  const [passwordTarget, setPasswordTarget] = useState<PasswordIntent | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  
  // Timestamps
  const [lastListRefresh, setLastListRefresh] = useState<Record<ServerCategory, Date | null>>({ INTERNET: null, FAVORITES: null, LAN: null });
  const [lastDetailsRefresh, setLastDetailsRefresh] = useState<Date | null>(null);

  // Server Details Modal
  const [detailsServer, setDetailsServer] = useState<GameServer | null>(null);
  const [serverStatusData, setServerStatusData] = useState<ServerStatusData | null>(null);
  const [isFetchingDetails, setIsFetchingDetails] = useState<boolean>(false);

  // Sorting State
  type SortKey = 'isPassworded' | 'isPure' | 'name' | 'players' | 'map' | 'gameIndex' | 'ping';
  type SortDirection = 'asc' | 'desc';
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection } | null>(null);

  // Tri-State Filter State
  const [filters, setFilters] = useState<ServerFilters>({ empty: 'ALL', full: 'ALL', password: 'ALL', pure: 'ALL', bots: 'ALL' });
  const updateFilter = (key: keyof ServerFilters, value: FilterMode) => setFilters(prev => ({ ...prev, [key]: value }));

  // Memory states (Passwords & Favorites)
  const [savedPasswords, setSavedPasswords] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem("etf_server_passwords") || "{}"); } catch { return {}; }
  });
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("etf_favorite_servers") || "[]"); } catch { return []; }
  });

  // --- Dashboard News State ---
  const [newsItems, setNewsItems] = useState<NewsItem[]>([]);
  const [isFetchingNews, setIsFetchingNews] = useState<boolean>(true);

  // ==========================================
  // EFFECTS
  // ==========================================

  // Fetch Dashboard News
  useEffect(() => {
    async function fetchNews() {
      if (activeTab !== 'HOME') return;
      setIsFetchingNews(true);
      try {
        const response = await fetch("https://etfdevs.github.io/etfnews/news.json");
        if (!response.ok) throw new Error("Failed to fetch news");
        setNewsItems(await response.json());
      } catch (error) {
        setNewsItems([{ id: "fallback-1", date: "August 7, 2026", title: "Dashboard Update Live", body: "Welcome to the streamlined ETF Launcher. Settings and configuration are now safely tucked away in the sidebar, putting the game front and center." }]);
      } finally {
        setIsFetchingNews(false);
      }
    }
    fetchNews();
  }, [activeTab]);

  // Fetch Live Servers
  useEffect(() => {
    async function getLiveServers() {
      if (activeTab !== 'SERVERS') return; 
      setIsFetchingServers(true);
      try {
        const liveServers: GameServer[] = await invoke("fetch_servers", { 
          mode: serverCategory, 
          favoriteIps: serverCategory === 'FAVORITES' ? favorites : null 
        });
        const sortedServers = liveServers.sort((a, b) => b.players - a.players);
        setServers(sortedServers);
        setLastListRefresh(prev => ({ ...prev, [serverCategory]: new Date() }));
      } catch (error) {
        console.error("Failed to fetch server list:", error);
      } finally {
        setIsFetchingServers(false);
      }
    }
    getLiveServers();
  }, [activeTab, serverCategory, refreshTrigger]);

  // Close Context Menu on Global Click
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  // Download Event Listener
  useEffect(() => {
    let unlisten: UnlistenFn;
    async function setupListener() {
      unlisten = await listen<ProgressPayload>("download-progress", (event) => {
        const { file_name, downloaded, total } = event.payload;
        setCurrentFile(file_name);
        if (total > 0) setProgressPercent(Math.floor((downloaded / total) * 100));
      });
    }
    setupListener();
    return () => { if (unlisten) unlisten(); };
  }, []);

  // Background Boot Sequence
  useEffect(() => {
    async function runBootSequence() {
      if (isProcessing) return;
      setIsProcessing(true);
      setGameStatus("Locating game files...");

      try {
        let currentDir = installDir;
        if (!currentDir) {
          const foundPath: string | null = await invoke("find_default_install");
          currentDir = foundPath || "C:\\Games\\ETF"; 
          setInstallDir(currentDir);
          localStorage.setItem("etf_install_dir", currentDir);
        }

        const baseValid: boolean = await invoke("verify_et_folder", { path: currentDir });
        if (!baseValid) {
          setLauncherState('MISSING_BASE');
          setGameStatus("Base game missing.");
          setDisplayEteVersion("N/A");
          setIsProcessing(false);
          return;
        }

        const engineExists: boolean = await invoke("check_ete_exists", { installDir });
        if (!engineExists) {
          setLauncherState('MISSING_ENGINE');
          setGameStatus("ETe Engine required.");
          setDisplayEteVersion("Not Installed");
          setIsProcessing(false);
          return;
        }

        const versionData: any = await invoke("check_engine_update", { installDir, engineExists });
        setDisplayEteVersion(versionData.is_custom_build ? "Custom Local Build" : formatReleaseDate(versionData.local_version));

        if (versionData.has_update && !versionData.is_custom_build) {
          setLauncherState('UPDATE_ENGINE');
          setGameStatus("Engine update available.");
          setEteRemoteVersion(versionData.remote_version);
          setIsProcessing(false);
          return;
        }

        setLauncherState('READY');
        setGameStatus("Ready to Play");
      } catch (error) {
        setGameStatus("Error checking files.");
      } finally {
        setIsProcessing(false);
      }
    }
    runBootSequence();
  }, [installDir]);

  // --- Live Polling Effect for Server Details ---
  useEffect(() => {
    let interval: number;
    
    // Check browserSettings
    if (detailsServer && browserSettings.autoRefreshDetails) {
      interval = window.setInterval(() => {
        fetchServerDetailsData(detailsServer);
      }, 10000); 
    }
    
    return () => {
      if (interval) window.clearInterval(interval);
    };
  }, [detailsServer, browserSettings.autoRefreshDetails]);

  // ==========================================
  // HANDLERS
  // ==========================================

  const toggleFavorite = (ip: string) => {
    const newFavs = favorites.includes(ip) ? favorites.filter(favIp => favIp !== ip) : [...favorites, ip];
    setFavorites(newFavs);
    localStorage.setItem("etf_favorite_servers", JSON.stringify(newFavs));
  };

  const handleContextMenu = (e: React.MouseEvent, server: GameServer) => {
    e.preventDefault();
    setContextMenu({ x: e.pageX, y: e.pageY, server });
  };

  const handleCopyIp = (ip: string) => {
    navigator.clipboard.writeText(ip);
    setToastMsg(`Copied ${ip} to clipboard!`);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleSort = (key: SortKey) => {
    let direction: SortDirection = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  async function handleChangeLocation() {
    try {
      const selectedPath = await open({
        directory: true, multiple: false, title: "Select your existing Wolfenstein: Enemy Territory folder", defaultPath: installDir
      });
      if (selectedPath && typeof selectedPath === 'string') {
        setInstallDir(selectedPath);
        localStorage.setItem("etf_install_dir", selectedPath);
        setActiveTab('HOME'); 
      }
    } catch (err) { console.error("Failed to change location", err); }
  }

  async function openFolder(path: string) {
    try {
      await openPath(path);
    } catch (error) {
      console.error("Failed to open folder:", error);
      setToastMsg(`Failed to open folder. Make sure the path exists!`);
      setTimeout(() => setToastMsg(null), 3000);
    }
  }

  async function handleDownloadBaseGame() {
    setIsProcessing(true);
    try {
      const baseInstallerPath = `${installDir}/temp/WolfET.exe`;
      const patchInstallerPath = `${installDir}/temp/ET_Patch_2_60.exe`;
      const tempExtractDir = `${installDir}/temp/et_extracted`;
      const targetEtmain = `${installDir}/etmain`;

      setGameStatus("Downloading Base Game (pak0)...");
      setProgressPercent(0);
      await invoke("download_and_verify", { url: "https://mirror.etlegacy.com/WolfET.exe", path: baseInstallerPath, fileName: "WolfET.exe", expectedHash: null });

      setGameStatus("Downloading 2.60 Patch (pak1 & pak2)...");
      setCurrentFile(""); 
      setProgressPercent(0);
      await invoke("download_and_verify", { url: "https://mirror.etlegacy.com/ET_Patch_2_60.exe", path: patchInstallerPath, fileName: "ET_Patch_2_60.exe", expectedHash: null });

      setGameStatus("Extracting base assets...");
      setCurrentFile("WolfET.exe");
      await invoke("extract_exe", { exePath: baseInstallerPath, destDir: tempExtractDir });

      setGameStatus("Extracting patch assets...");
      setCurrentFile("ET_Patch_2_60.exe");
      await invoke("extract_exe", { exePath: patchInstallerPath, destDir: tempExtractDir });

      setGameStatus("Copying core pak files...");
      setCurrentFile("Moving to etmain...");
      await invoke("copy_paks", { sourceDir: tempExtractDir, destDir: targetEtmain });

      setGameStatus("Base game installed!");
      setInstallDir(installDir + ""); 
    } catch (error) {
      setGameStatus(`Base download failed: ${error}`);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleInstallETe() {
    setIsProcessing(true);
    try {
      setGameStatus("Downloading ETe Engine...");
      setProgressPercent(0);
      const zipPath = `${installDir}/temp/ete_engine.zip`;
      
      await invoke("download_and_verify", { url: "https://github.com/etfdevs/ETe/releases/latest/download/ete-windows-x86_64.zip", path: zipPath, fileName: "ete_engine.zip", expectedHash: null });

      setGameStatus("Extracting engine...");
      setCurrentFile("");
      await invoke("extract_zip", { zipPath: zipPath, destDir: installDir });
      await invoke("write_engine_version", { installDir, version: eteRemoteVersion });

      setInstallDir(installDir + ""); 
    } catch (error) {
      setGameStatus(`ETe Install failed: ${error}`);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handlePlay() {
    try {
      setGameStatus("Game is running...");
      setIsPlaying(true);
      await getCurrentWindow().minimize();

      await invoke("launch_game", { 
        installDir, 
        connectIp: null, 
        password: null,
        resolution: launchSettings.resolution,
        fullscreen: launchSettings.fullscreen,
        hunkMegs: launchSettings.hunkMegs,
        devMode: launchSettings.devMode,
        renderer: launchSettings.renderer
      });
      
      setGameStatus("Ready to Play");
      await getCurrentWindow().unminimize();
      await getCurrentWindow().setFocus();
    } catch (error) {
      setGameStatus(`Launch Error: ${error}`);
    } finally {
      setIsPlaying(false);
    }
  }

async function handleJoinServer(server: GameServer, providedPassword?: string) {
    let joinPw = providedPassword || "";
    
    if (server.isPassworded && !joinPw) {
      if (savedPasswords[server.ip]) {
        // Auto-fill from saved passwords if available
        joinPw = savedPasswords[server.ip];
      } else {
        // Trigger the unified password modal with the 'join' intent
        setPasswordTarget({ server: server, action: 'join' });
        return; // Halt the join process until the modal submits
      }
    }

    try {
      setGameStatus("Game is running...");
      setIsPlaying(true);
      await getCurrentWindow().minimize();
      
      await invoke("launch_game", { 
        installDir, 
        connectIp: server.ip, 
        password: joinPw,
        resolution: launchSettings.resolution,
        fullscreen: launchSettings.fullscreen,
        hunkMegs: launchSettings.hunkMegs,
        devMode: launchSettings.devMode,
        renderer: launchSettings.renderer
      });

      setGameStatus("Ready to Play");
      await getCurrentWindow().unminimize();
      await getCurrentWindow().setFocus();
    } catch (error) {
      setGameStatus(`Connection Error: ${error}`);
    } finally {
      setIsPlaying(false);
    }
  };

const handlePasswordSubmit = (passwordInput: string) => {
    if (!passwordTarget) return;

    const { server, action } = passwordTarget;

    // 1. Save to state and localStorage globally
    const newPasswords = { ...savedPasswords, [server.ip]: passwordInput };
    setSavedPasswords(newPasswords);
    localStorage.setItem("etf_server_passwords", JSON.stringify(newPasswords));

    // 2. Execute based on intent
    if (action === 'join') {
      handleJoinServer(server, passwordInput);
    } else if (action === 'save') {
      setToastMsg(`Password saved for ${server.name || server.ip}`);
      setTimeout(() => setToastMsg(null), 3000);
    }

    // 3. Close modal and clear target
    setPasswordTarget(null);
    setShowPassword(false);
  };

  async function fetchServerDetailsData(server: GameServer) {
    setIsFetchingDetails(true);
    try {
      const data: ServerStatusData = await invoke("fetch_server_status", { ip: server.ip });
      data.players.sort((a, b) => b.score - a.score);
      setServerStatusData(data);
      setLastDetailsRefresh(new Date()); 
    } catch (error) {
      console.error("Failed to poll server status:", error);
    } finally {
      setIsFetchingDetails(false);
    }
  }

  async function handleOpenServerDetails(server: GameServer) {
    setDetailsServer(server);
    setServerStatusData(null);
    setLastDetailsRefresh(null);
    await fetchServerDetailsData(server);
  }

  // ==========================================
  // RENDER HELPERS
  // ==========================================

  function renderActionPanel() {
    let buttonText = "LOADING...";
    let buttonAction = () => {};
    let statusColor = "#f38ba8"; 
    
    if (launcherState === 'MISSING_BASE') {
      buttonText = "DOWNLOAD BASE GAME";
      buttonAction = handleDownloadBaseGame;
      statusColor = "#f9e2af"; 
    } else if (launcherState === 'MISSING_ENGINE') {
      buttonText = "INSTALL ENGINE";
      buttonAction = handleInstallETe;
      statusColor = "#f9e2af"; 
    } else if (launcherState === 'UPDATE_ENGINE') {
      buttonText = "UPDATE ENGINE";
      buttonAction = handleInstallETe;
      statusColor = "#f9e2af"; 
    } else if (launcherState === 'READY') {
      buttonText = isPlaying ? "PLAYING..." : "PLAY";
      buttonAction = handlePlay;
      statusColor = isPlaying ? "#f9e2af" : "#a6e3a1"; 
    }

    return (
      <div style={styles.actionCard}>
        <div style={styles.statusIndicator}>
          <div style={{...styles.statusDot, backgroundColor: statusColor, boxShadow: `0 0 8px ${statusColor}`}}></div>
          <span style={{...styles.statusText, color: statusColor}}>{gameStatus}</span>
        </div>

        {isProcessing && (
          <div style={styles.progressContainer}>
            <div style={styles.fileText}>{currentFile || "Processing..."}</div>
            <div style={styles.progressBarBackground}>
              <div style={{ ...styles.progressBarFill, width: `${progressPercent}%` }} />
            </div>
          </div>
        )}

        <button 
          style={{
            ...styles.playButton, 
            ...(isProcessing || isPlaying ? { opacity: 0.5, cursor: "not-allowed" } : {}),
            ...(launcherState === 'READY' ? { backgroundColor: "#89b4fa", color: "#11111b" } : { backgroundColor: "#313244", color: "#cdd6f4" })
          }}
          disabled={isProcessing || isPlaying}
          onClick={buttonAction}
        >
          {buttonText}
        </button>

        {launcherState === 'MISSING_BASE' && !isProcessing && (
          <button style={styles.secondaryActionButton} onClick={() => setActiveTab('SETTINGS')}>
            Or locate existing installation →
          </button>
        )}

        <p style={styles.actionSubtext}>
          {launcherState === 'READY' ? "All systems operational." : "Action required to play."}
        </p>
      </div>
    );
  }

  const renderTriStateFilter = (label: string, filterKey: keyof ServerFilters) => {
    const currentValue = filters[filterKey];
    return (
      <div style={styles.filterGroup}>
        <div style={styles.filterLabel}>{label}</div>
        <div style={styles.segmentedControl}>
          <button 
            style={{...styles.segmentBtn, ...(currentValue === 'HIDE' ? styles.segmentBtnActiveHide : {})}}
            onClick={() => updateFilter(filterKey, 'HIDE')}
          >HIDE</button>
          <button 
            style={{...styles.segmentBtn, ...(currentValue === 'ALL' ? styles.segmentBtnActiveAll : {})}}
            onClick={() => updateFilter(filterKey, 'ALL')}
          >ALL</button>
          <button 
            style={{...styles.segmentBtn, ...(currentValue === 'SHOW' ? styles.segmentBtnActiveShow : {})}}
            onClick={() => updateFilter(filterKey, 'SHOW')}
          >SHOW</button>
        </div>
      </div>
    );
  };

  function renderServersTab() {
    let loadingText = "Querying master servers...";
    if (serverCategory === 'LAN') loadingText = "Scanning local network...";
    if (serverCategory === 'FAVORITES') loadingText = "Pinging favorite servers...";

    // Check if any filter is actively hiding or showing something
    const hasActiveFilters = Object.values(filters).some(val => val !== 'ALL');

    // Apply Tri-State Filters
    let filteredServers = servers;
    if (filters.empty === 'HIDE') filteredServers = filteredServers.filter(s => s.players > 0);
    if (filters.empty === 'SHOW') filteredServers = filteredServers.filter(s => s.players === 0);
    
    if (filters.full === 'HIDE') filteredServers = filteredServers.filter(s => s.players < s.maxPlayers);
    if (filters.full === 'SHOW') filteredServers = filteredServers.filter(s => s.players >= s.maxPlayers && s.maxPlayers > 0);
    
    if (filters.password === 'HIDE') filteredServers = filteredServers.filter(s => !s.isPassworded);
    if (filters.password === 'SHOW') filteredServers = filteredServers.filter(s => s.isPassworded);

    if (filters.pure === 'HIDE') filteredServers = filteredServers.filter(s => !s.isPure);
    if (filters.pure === 'SHOW') filteredServers = filteredServers.filter(s => s.isPure);
    
    if (filters.bots === 'HIDE') filteredServers = filteredServers.filter(s => !s.hasBots);
    if (filters.bots === 'SHOW') filteredServers = filteredServers.filter(s => s.hasBots);

    // Apply Sorting safely
    if (sortConfig !== null) {
      filteredServers = [...filteredServers].sort((a, b) => {
        let aValue: any = a[sortConfig.key];
        let bValue: any = b[sortConfig.key];
        if (typeof aValue === 'string') aValue = aValue.toLowerCase();
        if (typeof bValue === 'string') bValue = bValue.toLowerCase();
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return (
      <div style={styles.browserContainer}>
        <div style={styles.browserHeader}>
          <h2 style={styles.sectionTitle}>Server Browser</h2>
          <div style={styles.headerRight}>
            {lastListRefresh[serverCategory] && (
              <span style={styles.timestampText}>
                Updated: {lastListRefresh[serverCategory]?.toLocaleTimeString()}
              </span>
            )}
            <div style={styles.categoryTabs}>
              {(['INTERNET', 'FAVORITES', 'LAN'] as ServerCategory[]).map(cat => (
                <button 
                  key={cat}
                  style={serverCategory === cat ? styles.catButtonActive : styles.catButton}
                  onClick={() => setServerCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button 
              style={{...styles.refreshButton, ...(isFetchingServers ? { opacity: 0.6, cursor: "wait", color: "#f9e2af" } : {})}}
              onClick={() => setRefreshTrigger(prev => prev + 1)}
              disabled={isFetchingServers}
            >
              {isFetchingServers ? "↻ REFRESHING..." : "↻ REFRESH"}
            </button>
          </div>
        </div>

        {/* TRI-STATE FILTER SECTION */}
        <div style={styles.filterSection}>
          <div style={styles.filterSectionHeader}>
            <h3 style={styles.filterSectionTitle}>Server Filters</h3>
            {hasActiveFilters && (
              <button 
                style={styles.resetFiltersBtn}
                onClick={() => setFilters({ empty: 'ALL', full: 'ALL', password: 'ALL', pure: 'ALL', bots: 'ALL' })}
              >
                ✕ RESET FILTERS
              </button>
            )}
          </div>
          <div style={styles.filterBarContainer}>
            {renderTriStateFilter("Empty", "empty")}
            {renderTriStateFilter("Full", "full")}
            {renderTriStateFilter("Password", "password")}
            {renderTriStateFilter("Pure", "pure")}
            {renderTriStateFilter("Bots", "bots")}
          </div>
        </div>

        {isFetchingServers && (
          <div style={{ color: "#a6adc8", textAlign: "center", padding: "0.5rem", fontStyle: "italic" }}>
            {loadingText}
          </div>
        )}

        <div style={styles.tableContainer} onClick={() => setSelectedServer(null)}>
          <table style={styles.serverTable}>
            <thead onClick={(e) => e.stopPropagation()}>
              <tr>
                <th style={styles.th}>Fav</th>
                <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('isPassworded')}>
                  🔒 {sortConfig?.key === 'isPassworded' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('isPure')}>
                  🛡️ {sortConfig?.key === 'isPure' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th style={{...styles.th, width: "40%", cursor: "pointer"}} onClick={() => handleSort('name')}>
                  Server Name {sortConfig?.key === 'name' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('players')}>
                  Players {sortConfig?.key === 'players' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('map')}>
                  Map {sortConfig?.key === 'map' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('gameIndex')}>
                  Game Index {sortConfig?.key === 'gameIndex' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
                <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('ping')}>
                  Ping {sortConfig?.key === 'ping' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredServers.map(server => (
                <tr 
                  key={server.ip} 
                  style={selectedServer?.ip === server.ip ? styles.trActive : styles.tr}
                  onClick={(e) => { e.stopPropagation(); setSelectedServer(server); }}
                  onDoubleClick={(e) => { e.stopPropagation(); handleJoinServer(server); }}
                  onContextMenu={(e) => handleContextMenu(e, server)}
                >
                  <td style={{...styles.td, cursor: "pointer"}} onClick={(e) => { e.stopPropagation(); toggleFavorite(server.ip); }}>
                    {favorites.includes(server.ip) ? "★" : "☆"}
                  </td>
                  <td style={styles.td}>{server.isPassworded ? "🔒" : ""}</td>
                  <td style={styles.td}>{server.isPure ? "🟢" : "🔴"}</td>
                  <td style={styles.td}>{server.name} {server.hasBots && <span style={styles.botTag}>BOTS</span>}</td>
                  <td style={styles.td}>{server.players}/{server.maxPlayers}</td>
                  <td style={styles.td}>{server.map}</td>
                  <td style={styles.td}>{server.gameIndex}</td>
                  <td style={styles.td}><span style={{color: server.ping < 50 ? '#a6e3a1' : server.ping < 100 ? '#f9e2af' : '#f38ba8'}}>{server.ping}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredServers.length === 0 && <div style={styles.noServers}>No servers found matching filters.</div>}
        </div>

        <div style={styles.browserFooter}>
          <div style={styles.selectedInfo}>
            {selectedServer ? `Selected: ${selectedServer.name} (${selectedServer.ip})` : "Select a server to join"}
          </div>
          <div style={styles.footerActions}>
            <button 
              style={{...styles.infoButton, ...(!selectedServer ? {opacity: 0.5, cursor: "not-allowed"} : {})}}
              disabled={!selectedServer}
              onClick={() => selectedServer && handleOpenServerDetails(selectedServer)}
            >SERVER INFO</button>
            <button 
              style={{...styles.joinButton, ...(!selectedServer ? {opacity: 0.5, cursor: "not-allowed"} : {})}}
              disabled={!selectedServer}
              onClick={() => selectedServer && handleJoinServer(selectedServer)}
            >CONNECT TO SERVER</button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN RENDER
  // ==========================================

  return (
    <main style={styles.appContainer}>
      <nav style={styles.sidebar}>
        <div style={styles.logoArea}>
          <img src={etfLogo} alt="ETF Logo" style={styles.logo} />
          <h1 style={styles.appTitle}>ETF</h1>
        </div>
        <div style={styles.navMenu}>
          <button style={activeTab === 'HOME' ? styles.navButtonActive : styles.navButton} onClick={() => setActiveTab('HOME')}>🏠 Dashboard</button>
          <button style={activeTab === 'SERVERS' ? styles.navButtonActive : styles.navButton} onClick={() => setActiveTab('SERVERS')}>🌐 Server Browser</button>
          <button style={activeTab === 'SETTINGS' ? styles.navButtonActive : styles.navButton} onClick={() => setActiveTab('SETTINGS')}>⚙️ Settings</button>
        </div>
      </nav>

      <section style={styles.mainContent}>
        {activeTab === 'HOME' && (
          <div style={styles.dashboardGrid}>
            <div style={styles.newsSection}>
              <h2 style={styles.sectionTitle}>LATEST UPDATES</h2>
              {isFetchingNews ? (
                <div style={{ color: "#a6adc8", fontStyle: "italic" }}>Checking for updates...</div>
              ) : (
                <div style={styles.newsCardsContainer}>
                  {newsItems.map(item => (
                    <div key={item.id} style={styles.newsCard}>
                      <div style={styles.newsDate}>{item.date}</div>
                      <h3 style={styles.newsTitle}>{item.title}</h3>
                      <p style={styles.newsBody}>{item.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {renderActionPanel()}
          </div>
        )}

        {activeTab === 'SERVERS' && renderServersTab()}
        
        {activeTab === 'SETTINGS' && (
          <div style={styles.settingsContainer}>
            <h2 style={styles.sectionTitle}>Game Configuration</h2>
            
            <div style={styles.settingsGrid}>
              {/* Display & Resolution */}
              <div style={styles.settingsGroup}>
                <h3 style={styles.settingsGroupTitle}>Display Options</h3>
                <div style={styles.settingRow}>
                  <label style={styles.settingLabel}>Graphics API (cl_renderer):</label>
                  <select 
                    style={styles.settingSelect}
                    value={launchSettings.renderer}
                    onChange={(e) => updateSetting("renderer", e.target.value)}
                  >
                    <option value="opengl">OpenGL (Legacy / Highly Compatible)</option>
                    <option value="vulkan">Vulkan (Modern / Better Performance)</option>
                  </select>
                </div>
                <div style={styles.settingRow}>
                  <label style={styles.settingLabel}>Resolution:</label>
                  <select style={styles.settingSelect} value={launchSettings.resolution} onChange={(e) => updateSetting("resolution", e.target.value)}>
                    <option value="Native">Native (Desktop Resolution)</option>
                    <option value="Default">Engine Default</option>
                    <option value="1280x720">1280 x 720</option>
                    <option value="1920x1080">1920 x 1080 (1080p)</option>
                    <option value="2560x1440">2560 x 1440 (1440p)</option>
                    <option value="3840x2160">3840 x 2160 (4K)</option>
                  </select>
                </div>
                <div style={styles.settingRow}>
                  <label style={styles.settingLabel}>Window Mode:</label>
                  <div style={styles.checkboxWrapper}>
                    <input type="checkbox" id="fsToggle" checked={launchSettings.fullscreen} onChange={(e) => updateSetting("fullscreen", e.target.checked)} style={styles.checkbox} />
                    <label htmlFor="fsToggle" style={styles.checkboxLabel}>Enable Fullscreen</label>
                  </div>
                </div>
              </div>

              {/* Advanced Engine Limits */}
              <div style={styles.settingsGroup}>
                <h3 style={styles.settingsGroupTitle}>Advanced Engine Limits</h3>
                <div style={styles.settingRow}>
                  <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
                    <label style={styles.settingLabel}>Memory Allocation (com_hunkmegs):</label>
                    <span style={styles.settingValueAccent}>{launchSettings.hunkMegs} MB</span>
                  </div>
                  <input type="range" min="128" max="1024" step="64" value={launchSettings.hunkMegs} onChange={(e) => updateSetting("hunkMegs", parseInt(e.target.value))} style={styles.slider} />
                  <div style={styles.settingDescription}>Increases the memory available for custom textures and large maps. 256-512MB is recommended for ETF.</div>
                </div>
                <div style={styles.settingRow}>
                  <label style={styles.settingLabel}>Developer Console:</label>
                  <div style={styles.checkboxWrapper}>
                    <input type="checkbox" id="devToggle" checked={launchSettings.devMode} onChange={(e) => updateSetting("devMode", e.target.checked)} style={styles.checkbox} />
                    <label htmlFor="devToggle" style={styles.checkboxLabel}>Enable Developer Mode (+set developer 1)</label>
                  </div>
                  <div style={styles.settingDescription}>Prints verbose engine logs to the console and writes to qconsole.log.</div>
                </div>
              </div>
            </div>

<h2 style={{...styles.sectionTitle, marginTop: "2rem"}}>Server Browser Configuration</h2>
            
            <div style={styles.settingsGrid}>
              
              {/* EXISTING: Live Polling Settings Group */}
              <div style={styles.settingsGroup}>
                <h3 style={styles.settingsGroupTitle}>Server Info</h3>
                <p style={styles.settingsDesc}>Customize how the launcher interacts with master servers and game servers.</p>
                
                <div style={styles.settingRow}>
                  <label style={styles.settingLabel}>Live Polling:</label>
                  <div style={styles.checkboxWrapper}>
                    <input 
                      type="checkbox" 
                      id="autoRefreshToggle"
                      checked={browserSettings.autoRefreshDetails}
                      onChange={(e) => updateBrowserSetting("autoRefreshDetails", e.target.checked)}
                      style={styles.checkbox}
                    />
                    <label htmlFor="autoRefreshToggle" style={styles.checkboxLabel}>
                      Auto-Refresh Server Details (10s interval)
                    </label>
                  </div>
                  <div style={styles.settingDescription}>
                    Automatically queries the live scoreboard and rules every 10 seconds while the server info window is open.
                  </div>
                </div>
              </div>

              {/* NEW: Manage Favorites Group */}
              <div style={styles.settingsGroup}>
                <h3 style={styles.settingsGroupTitle}>Manage Favorites</h3>
                <p style={styles.settingsDesc}>Saved servers that appear in your Favorites tab.</p>
                
                {favorites.length === 0 ? (
                  <div style={{ color: "#6c7086", fontStyle: "italic", fontSize: "0.9rem" }}>
                    No favorite servers saved. Click the star icon next to a server in the browser to add one.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {favorites.map((ip) => (
                      <div key={ip} style={{ 
                        display: "flex", 
                        justifyContent: "space-between", 
                        alignItems: "center", 
                        backgroundColor: "#11111b", 
                        padding: "0.75rem 1rem", 
                        borderRadius: "6px", 
                        border: "1px solid #313244" 
                      }}>
                        <span style={{ color: "#cdd6f4", fontFamily: "monospace", fontSize: "0.95rem" }}>{ip}</span>
                        <button 
                          style={{ 
                            backgroundColor: "transparent", 
                            border: "none", 
                            color: "#f38ba8", 
                            cursor: "pointer", 
                            fontWeight: "bold",
                            fontSize: "0.8rem",
                            transition: "opacity 0.2s"
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.opacity = "0.7"}
                          onMouseLeave={(e) => e.currentTarget.style.opacity = "1"}
                          onClick={() => toggleFavorite(ip)}
                        >
                          ✕ REMOVE
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

{/* NEW: Manage Saved Passwords Group */}
              <div style={styles.settingsGroup}>
                <h3 style={styles.settingsGroupTitle}>Saved Server Passwords</h3>
                <p style={styles.settingsDesc}>Stored passwords for private or locked servers.</p>
                
                {Object.keys(savedPasswords).length === 0 ? (
                  <div style={{ color: "#6c7086", fontStyle: "italic", fontSize: "0.9rem" }}>
                    No saved server passwords. Passwords are saved automatically when joining locked servers.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {Object.entries(savedPasswords).map(([ip, pwd]) => (
                      <div key={ip} style={{ 
                        display: "flex", 
                        justifyContent: "space-between", 
                        alignItems: "center", 
                        backgroundColor: "#11111b", 
                        padding: "0.75rem 1rem", 
                        borderRadius: "6px", 
                        border: "1px solid #313244" 
                      }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                          <span style={{ color: "#cdd6f4", fontFamily: "monospace", fontSize: "0.95rem" }}>{ip}</span>
                          <span style={{ color: "#6c7086", fontSize: "0.8rem" }}>Password: {"•".repeat(pwd.length)}</span>
                        </div>
                        
                        {/* Action Buttons Container */}
                        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                          <button 
                            style={{ 
                              backgroundColor: "transparent", 
                              border: "none", 
                              color: "#89b4fa", // A nice blue for the edit action
                              cursor: "pointer", 
                              fontWeight: "bold",
                              fontSize: "0.8rem",
                            }}
                            onClick={() => {
                              // We mock a Server object here since the modal only needs the IP to save!
                              setPasswordTarget({ 
                                server: { ip, name: ip } as any, 
                                action: 'save' 
                              });
                            }}
                          >
                            ✏️ EDIT
                          </button>

                          <button 
                            style={{ 
                              backgroundColor: "transparent", 
                              border: "none", 
                              color: "#f38ba8", 
                              cursor: "pointer", 
                              fontWeight: "bold",
                              fontSize: "0.8rem",
                            }}
                            onClick={() => {
                              const updated = { ...savedPasswords };
                              delete updated[ip];
                              setSavedPasswords(updated);
                              localStorage.setItem("etf_server_passwords", JSON.stringify(updated));
                            }}
                          >
                            ✕ FORGET
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
            </div>

            <h2 style={{...styles.sectionTitle, marginTop: "2rem"}}>Launcher Installation</h2>

            <div style={styles.settingsCard}>
              <h3 style={styles.settingsHeading}>Installation Target</h3>
              <p style={styles.settingsDesc}>The folder containing your base game and ETF mod files.</p>
              
              <div style={styles.pathRow}>
                <div style={styles.pathBox}>{installDir}</div>
                <button style={styles.pathButton} onClick={handleChangeLocation} disabled={isProcessing}>
                  CHANGE
                </button>
              </div>

              {/* Action Toolbar (Folder Buttons + Re-verify grouped cleanly) */}
              <div style={styles.installationActionsRow}>
                <div style={styles.directoryQuickAccess}>
                  <button 
                    style={styles.directoryBtn} 
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = "#cdd6f4";
                      e.currentTarget.style.borderColor = "#45475a";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = "#a6adc8";
                      e.currentTarget.style.borderColor = "#313244";
                    }}
                    onClick={() => openFolder(installDir)}
                  >
                    📁 Open Root Folder
                  </button>
                  <button 
                    style={styles.directoryBtn} 
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = "#cdd6f4";
                      e.currentTarget.style.borderColor = "#45475a";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = "#a6adc8";
                      e.currentTarget.style.borderColor = "#313244";
                    }}
                    onClick={() => openFolder(`${installDir}/etf`)}
                  >
                    📂 Open ETF Mod Folder
                  </button>
                </div>

                <button 
                  style={styles.verifyButton} 
                  onClick={() => setInstallDir(installDir + "")} 
                  disabled={isProcessing}
                >
                  Force Re-verify Files
                </button>
              </div>
            </div>

            <div style={styles.settingsCard}>
              <h3 style={styles.settingsHeading}>Component Status</h3>
              <p style={styles.settingsDesc}>Detailed diagnostic information for your local environment.</p>
              <div style={styles.statusGrid}>
                <div style={styles.statusRow}>
                  <span style={styles.statusLabel}>Base Game Assets (pak0.pk3, pak1.pk3, pak2.pk3)</span>
                  <span style={launcherState === 'MISSING_BASE' ? styles.statusError : styles.statusOk}>{launcherState === 'MISSING_BASE' ? 'Missing / Not Found' : 'Verified'}</span>
                </div>
                <div style={styles.statusRow}>
                  <span style={styles.statusLabel}>ETe Engine Executable</span>
                  <span style={launcherState === 'MISSING_ENGINE' ? styles.statusError : styles.statusOk}>{displayEteVersion}</span>
                </div>
                <div style={{ ...styles.statusRow, borderBottom: "none" }}>
                  <span style={styles.statusLabel}>ETF Mod Assets</span>
                  <span style={styles.statusOk}>{displayEtfVersion}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <footer style={styles.statusBar}>
        <div>Launcher {launcherVersion}</div>
        <div style={styles.statusRight}>
          <span>ETe: {displayEteVersion}</span>
          <span style={styles.statusDivider}>|</span>
          <span>ETF: {displayEtfVersion}</span>
        </div>
      </footer>

      {/* CONTEXT MENU */}
      {contextMenu && (
        <div style={{ ...styles.contextMenu, top: contextMenu.y, left: contextMenu.x }} onClick={(e) => e.stopPropagation()} onMouseLeave={() => setHoveredContextIdx(null)}>
          <div style={styles.contextHeader}>{contextMenu.server.name}</div>
          
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 0 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(0)} onClick={() => { handleJoinServer(contextMenu.server); setContextMenu(null); }}>▶ Connect to Server</button>
          
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 1 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(1)} onClick={() => { console.log("Join Spectator"); setContextMenu(null); }}>👁 Join as Spectator</button>
          
          <div style={styles.contextDivider}></div>
          
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 2 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(2)} onClick={() => { toggleFavorite(contextMenu.server.ip); setContextMenu(null); }}>{favorites.includes(contextMenu.server.ip) ? "❌ Remove from Favorites" : "⭐ Add to Favorites"}</button>
          
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 3 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(3)} onClick={() => { handleCopyIp(contextMenu.server.ip); setContextMenu(null); }}>📋 Copy IP Address</button>
          
          <div style={styles.contextDivider}></div>
          
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 4 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(4)} onClick={() => { handleOpenServerDetails(contextMenu.server); setContextMenu(null); }}>ℹ️ Server Details</button>

         {/* Inside your Context Menu JSX */}
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 5 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(5)} onClick={() => { 
            setPasswordTarget({ server: contextMenu.server, action: 'save' });
            setContextMenu(null); 
          }}>
            🔑 {savedPasswords[contextMenu.server.ip] ? "Change Server Password" : "Set Server Password"}
          </button>

          {/* NEW: Clear Password Option (Only shows if a password is saved) */}
          {savedPasswords[contextMenu.server.ip] && (
            <button style={{...styles.contextBtn, color: "#f38ba8", ...(hoveredContextIdx === 6 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(6)} onClick={() => { 
              const updated = { ...savedPasswords };
              delete updated[contextMenu.server.ip];
              setSavedPasswords(updated);
              localStorage.setItem("etf_server_passwords", JSON.stringify(updated));
              setContextMenu(null);
              setToastMsg(`Cleared saved password for server`);
              setTimeout(() => setToastMsg(null), 3000);
            }}>
              ✕ Clear Saved Password
            </button>
          )}
        </div>
      )}

      {/* GLOBAL TOAST */}
      {toastMsg && <div style={styles.toastNotification}>{toastMsg}</div>}

      {/* SERVER DETAILS MODAL */}
      {detailsServer && (() => {
        const hiddenCvars = [
          'sv_hostname', 'mapname', 'g_gameindex', 'g_antilag', 'g_needpass', 
          'g_gametype', 'sv_pure', 'score_red', 'score_blue', 'score_yellow', 
          'score_green', 'timelimit', 'capturelimit'
        ];
        let filteredCvars: [string, string][] = [];
        let pureState = "❓";
        let displayTimeLimit = "❓";
        let displayScoreLimit = "❓";
        let teamScores: { red?: string, blue?: string, yellow?: string, green?: string } = {};

        if (serverStatusData) {
          pureState = serverStatusData.cvars['sv_pure'] === "1" ? "🟢" : "🔴";
          const tl = parseInt(serverStatusData.cvars['timelimit'] || '0', 10);
          displayTimeLimit = (isNaN(tl) || tl <= 0) ? "∞" : tl.toString();
          const cl = parseInt(serverStatusData.cvars['capturelimit'] || '0', 10);
          displayScoreLimit = (isNaN(cl) || cl <= 0) ? "∞" : cl.toString();

          teamScores = {
            red: serverStatusData.cvars['score_red'],
            blue: serverStatusData.cvars['score_blue'],
            yellow: serverStatusData.cvars['score_yellow'],
            green: serverStatusData.cvars['score_green'],
          };
          filteredCvars = Object.entries(serverStatusData.cvars).filter(([key]) => !hiddenCvars.includes(key.toLowerCase())).sort((a, b) => a[0].localeCompare(b[0]));
        }

        return (
          <div style={styles.modalOverlay} onClick={() => setDetailsServer(null)}>
            <div style={styles.detailsCardExpanded} onClick={(e) => e.stopPropagation()}>
              <div style={styles.detailsHeader}>
                <div style={styles.detailsHeaderLeft}>
                  <h3 style={styles.detailsTitle}>{detailsServer.name}</h3>
                  <div style={styles.serverIpSubtitle}>{detailsServer.ip}</div>
                </div>
                <div style={styles.detailsHeaderRight}>
                  {lastDetailsRefresh && <div style={styles.timestampText}>Updated: {lastDetailsRefresh.toLocaleTimeString()}</div>}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginRight: "0.5rem" }}>
                    <input 
                      type="checkbox" 
                      id="modalAutoRefresh"
                      checked={browserSettings.autoRefreshDetails}
                      onChange={(e) => updateBrowserSetting("autoRefreshDetails", e.target.checked)}
                      style={styles.checkbox}
                    />
                    <label htmlFor="modalAutoRefresh" style={{ color: "#a6adc8", fontSize: "0.85rem", cursor: "pointer" }}>
                      Auto-Refresh
                    </label>
                  </div>
                  <button style={styles.iconBtn} onClick={() => handleCopyIp(detailsServer.ip)} title="Copy IP Address">📋</button>
                  <button style={{...styles.iconBtn, ...(isFetchingDetails ? { opacity: 0.6, cursor: "wait", color: "#f9e2af" } : {})}} onClick={() => fetchServerDetailsData(detailsServer)} disabled={isFetchingDetails} title="Refresh Server Info">↻</button>
                  <button style={styles.iconBtn} onClick={() => setDetailsServer(null)} title="Close">✕</button>
                </div>
              </div>
              
              <div style={styles.quickStatsRow}>
                <div style={styles.statBadge}>🌍 Map: <span style={styles.statBadgeValue}>{detailsServer.map}</span></div>
                <div style={styles.statBadge}>🎮 Game Type: <span style={styles.statBadgeValue}>{detailsServer.gameIndex}</span></div>
                <div style={styles.statBadge}>⏱️ Time Limit: <span style={{...styles.statBadgeValue, fontSize: displayTimeLimit === '∞' ? '1.2rem' : 'inherit', lineHeight: 1}}>{displayTimeLimit}</span></div>
                <div style={styles.statBadge}>🏆 Score Limit: <span style={{...styles.statBadgeValue, fontSize: displayScoreLimit === '∞' ? '1.2rem' : 'inherit', lineHeight: 1}}>{displayScoreLimit}</span></div>
                <div style={styles.statBadge}>{detailsServer.isPassworded ? "🔒 Private" : "🔓 Public"}</div>
                <div style={styles.statBadge}>🛡️ Pure: <span style={styles.statBadgeValue}>{pureState}</span></div>
              </div>
              
              <div style={styles.detailsSplitView}>
                <div style={styles.detailsLeftCol}>
                  <h4 style={styles.panelSubtitle}>Server Rules (CVARs)</h4>
                  <div style={styles.cvarList}>
                    {isFetchingDetails && !serverStatusData && <div style={styles.loadingPolling}>Polling server rules...</div>}
                    {serverStatusData && filteredCvars.map(([key, val]) => (
                      <div key={key} style={styles.cvarRow}><span style={styles.cvarKey}>{key}</span><span style={styles.cvarVal}>{val}</span></div>
                    ))}
                  </div>
                </div>
                <div style={styles.detailsRightCol}>
                  <h4 style={styles.panelSubtitle}>Live Players ({serverStatusData ? serverStatusData.players.length : detailsServer.players}/{detailsServer.maxPlayers})</h4>
                  {serverStatusData && (
                    <div style={styles.teamScoresRow}>
                      {teamScores.red !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#f38ba8"}}><span style={{color: "#f38ba8"}}>RED</span> {teamScores.red}</div>}
                      {teamScores.blue !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#89b4fa"}}><span style={{color: "#89b4fa"}}>BLU</span> {teamScores.blue}</div>}
                      {teamScores.yellow !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#f9e2af"}}><span style={{color: "#f9e2af"}}>YEL</span> {teamScores.yellow}</div>}
                      {teamScores.green !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#a6e3a1"}}><span style={{color: "#a6e3a1"}}>GRN</span> {teamScores.green}</div>}
                    </div>
                  )}
                  <div style={styles.playerTableContainer}>
                    {isFetchingDetails && !serverStatusData && <div style={styles.loadingPolling}>Querying scoreboard...</div>}
                    {serverStatusData && (
                      <table style={styles.playerTable}>
                        <thead>
                          <tr><th style={styles.playerTh}>Score</th><th style={styles.playerTh}>Ping</th><th style={{...styles.playerTh, width: "100%", textAlign: "left"}}>Name</th></tr>
                        </thead>
                        <tbody>
                          {serverStatusData.players.map((p, idx) => (
                            <tr key={idx} style={styles.playerTr}>
                              <td style={styles.playerTd}>{p.score}</td>
                              <td style={{...styles.playerTd, color: p.ping < 50 ? '#a6e3a1' : p.ping < 100 ? '#f9e2af' : '#f38ba8'}}>{p.ping}</td>
                              <td style={{...styles.playerTd, textAlign: "left"}}>{p.name}</td>
                            </tr>
                          ))}
                          {serverStatusData.players.length === 0 && <tr><td colSpan={3} style={styles.noPlayersText}>Server is currently empty.</td></tr>}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>

              <div style={styles.modalActions}>
                <button style={styles.cancelButton} onClick={() => setDetailsServer(null)}>CLOSE</button>
                <button style={styles.submitButton} onClick={() => { const srv = detailsServer; setDetailsServer(null); handleJoinServer(srv); }}>CONNECT</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* PASSWORD MODAL */}
      {passwordTarget && (
        <div style={styles.modalOverlay} onClick={() => {setPasswordTarget(null);setShowPassword(false);}}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 1rem 0" }}>
              {passwordTarget.action === 'join' ? "Server Password Required" : "Set Server Password"}
            </h3>
            
            <form onSubmit={(e) => {
              e.preventDefault();
              // Extract the value from the input via the form event, 
              // or use a local useState specifically for the input field.
              const inputElement = e.currentTarget.elements.namedItem('pwd') as HTMLInputElement;
              handlePasswordSubmit(inputElement.value);
            }}>
              {/* Replace your existing <input /> with this block */}
            <div style={{ position: "relative", width: "100%", marginBottom: "1rem" }}>
              <input 
                name="pwd"
                type={showPassword ? "text" : "password"} 
                autoFocus 
                defaultValue={savedPasswords[passwordTarget.server.ip] || ""} 
                placeholder="Enter password..." 
                style={{
                  ...styles.modalInput,
                  width: "100%", 
                  boxSizing: "border-box",
                  paddingRight: "2.5rem" // Prevents text from hiding behind the icon
                }} 
              />
              <button
                type="button" // Critical: prevents the form from submitting when clicking the eye!
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1} // Keeps it out of the keyboard tab flow so they can hit Enter easily
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "1.1rem",
                  color: "#a6adc8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "4px"
                }}
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
              <div style={{ display: "flex", gap: "1rem", marginTop: "1rem", justifyContent: "flex-end" }}>
                <button type="button" style={styles.modalCancelBtn} onClick={() => {setPasswordTarget(null);setShowPassword(false);}}>Cancel</button>
                <button type="submit" style={styles.modalSubmitBtn}>
                  {passwordTarget.action === 'join' ? "Connect" : "Save Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

// ==========================================
// STYLESHEET
// ==========================================
const styles: { [key: string]: React.CSSProperties } = {
  // --- 1. Global Layout ---
  appContainer: { display: "flex", width: "100vw", height: "100vh", backgroundColor: "#1e1e2e", color: "#cdd6f4", overflow: "hidden" },
  mainContent: { flex: 1, display: "flex", flexDirection: "column", padding: "2rem", paddingBottom: "50px", overflowY: "auto", scrollbarWidth: "thin", scrollbarColor: "#45475a #11111b", },
  sectionTitle: { marginTop: 0, color: "#bac2de", fontSize: "1.2rem", textTransform: "uppercase", letterSpacing: "1px" },
  
  // --- 2. Sidebar Navigation ---
  sidebar: { width: "240px", backgroundColor: "#11111b", display: "flex", flexDirection: "column", borderRight: "1px solid #181825" },
  logoArea: { padding: "2rem 1rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "1rem" },
  logo: { width: "48px", height: "48px", objectFit: "contain" },
  appTitle: { margin: 0, fontSize: "1.8rem", background: "linear-gradient(to bottom, #7f1518, #ec2226)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", fontWeight: 800, letterSpacing: "2px" },
  navMenu: { display: "flex", flexDirection: "column", gap: "0.25rem", padding: "0 1rem" },
  navButton: { background: "transparent", border: "none", color: "#a6adc8", textAlign: "left", padding: "0.75rem 1rem", borderRadius: "6px", cursor: "pointer", fontSize: "1rem", transition: "background 0.2s" },
  navButtonActive: { background: "#313244", border: "none", color: "#89b4fa", textAlign: "left", padding: "0.75rem 1rem", borderRadius: "6px", cursor: "pointer", fontSize: "1rem", fontWeight: "bold" },

  // --- 3. Global Status Bar (Footer) ---
  statusBar: { position: "absolute", bottom: 0, left: 0, right: 0, padding: "0.25rem 0.75rem", backgroundColor: "#11111b", color: "#6c7086", fontSize: "0.75rem", display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "monospace", borderTop: "1px solid #181825" },
  statusRight: { display: "flex", gap: "0.5rem", alignItems: "center" },
  statusDivider: { color: "#45475a" },

  // --- 4. Dashboard (Home Tab) ---
  dashboardGrid: { display: "flex", gap: "2rem", height: "100%" },
  newsSection: { flex: 2, display: "flex", flexDirection: "column", gap: "1rem" },
  newsCardsContainer: { display: "flex", flexDirection: "column", gap: "1.5rem" },
  newsCard: { backgroundColor: "#181825", padding: "1.5rem", borderRadius: "12px", border: "1px solid #313244" },
  newsDate: { fontSize: "0.8rem", color: "#f38ba8" },
  newsTitle: { margin: "0.5rem 0", fontSize: "1.3rem", color: "#cdd6f4" },
  newsBody: { margin: 0, color: "#a6adc8", lineHeight: 1.5, fontSize: "0.95rem" },

  // --- 5. Action Panel (Play Button) ---
  actionCard: { backgroundColor: "#181825", padding: "1.5rem", borderRadius: "12px", border: "1px solid #313244", display: "flex", flexDirection: "column", gap: "1rem", alignSelf: "flex-end", height: "fit-content" },
  statusIndicator: { display: "flex", alignItems: "center", gap: "0.5rem", justifyContent: "center" },
  statusDot: { width: "10px", height: "10px", borderRadius: "50%" },
  statusText: { fontSize: "1rem", fontWeight: "bold" },
  playButton: { padding: "1.2rem", border: "none", borderRadius: "8px", fontSize: "1.2rem", fontWeight: "900", letterSpacing: "2px", cursor: "pointer", transition: "transform 0.1s" },
  secondaryActionButton: { background: "transparent", border: "none", color: "#89b4fa", fontSize: "0.85rem", cursor: "pointer", textDecoration: "underline", padding: "0.25rem", marginTop: "-0.5rem" },
  actionSubtext: { margin: 0, textAlign: "center", fontSize: "0.85rem", color: "#6c7086" },
  progressContainer: { width: "100%", display: "flex", flexDirection: "column", gap: "0.3rem" },
  fileText: { fontSize: "0.8rem", color: "#a6adc8", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  progressBarBackground: { width: "100%", height: "8px", backgroundColor: "#313244", borderRadius: "4px", overflow: "hidden" },
  progressBarFill: { height: "100%", backgroundColor: "#89b4fa", transition: "width 0.1s linear" },

  // --- 6. Server Browser (Header & Categories) ---
  browserContainer: { display: "flex", flexDirection: "column", height: "100%", gap: "1rem" },
  browserHeader: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  headerRight: { display: "flex", gap: "1rem", alignItems: "center" },
  timestampText: { color: "#6c7086", fontSize: "0.85rem", fontStyle: "italic", marginRight: "1rem" },
  categoryTabs: { display: "flex", gap: "0.5rem", backgroundColor: "#11111b", padding: "0.25rem", borderRadius: "8px" },
  catButton: { background: "transparent", border: "none", color: "#a6adc8", padding: "0.5rem 1rem", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" },
  catButtonActive: { background: "#313244", border: "none", color: "#89b4fa", padding: "0.5rem 1rem", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" },
  refreshButton: { backgroundColor: "#313244", border: "1px solid #45475a", color: "#cdd6f4", padding: "0.5rem 1rem", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", transition: "background 0.2s" },

  // --- 7. Server Browser (Tri-State Filters) ---
  filterSection: { display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1rem" },
  filterSectionHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 0.25rem" },
  filterSectionTitle: { margin: 0, color: "#a6adc8", fontSize: "0.85rem", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1px" },
  resetFiltersBtn: { backgroundColor: "transparent", border: "1px solid #45475a", color: "#f38ba8", padding: "0.25rem 0.75rem", borderRadius: "4px", fontSize: "0.75rem", fontWeight: "bold", cursor: "pointer", transition: "background 0.2s" },
  filterBarContainer: { display: "flex", gap: "1.5rem", backgroundColor: "#11111b", padding: "0.75rem 1rem", borderRadius: "8px", border: "1px solid #313244", overflowX: "auto" },
  filterGroup: { display: "flex", flexDirection: "column", gap: "0.4rem" },
  filterLabel: { color: "#a6adc8", fontSize: "0.85rem", fontWeight: "bold", textTransform: "uppercase", textAlign: "center" },
  segmentedControl: { display: "flex", backgroundColor: "#181825", borderRadius: "6px", border: "1px solid #313244", overflow: "hidden" },
  segmentBtn: { backgroundColor: "transparent", border: "none", color: "#6c7086", padding: "0.4rem 0.75rem", fontSize: "0.8rem", fontWeight: "bold", cursor: "pointer", transition: "all 0.2s" },
  segmentBtnActiveHide: { backgroundColor: "#313244", color: "#f38ba8" },
  segmentBtnActiveAll: { backgroundColor: "#45475a", color: "#cdd6f4" },
  segmentBtnActiveShow: { backgroundColor: "#313244", color: "#a6e3a1" },

  // --- 8. Server Browser (Table & Footer) ---
  tableContainer: { flex: 1, backgroundColor: "#11111b", borderRadius: "8px", border: "1px solid #313244", overflow: "hidden", display: "flex", flexDirection: "column" },
  serverTable: { width: "100%", borderCollapse: "collapse", textAlign: "left" },
  th: { padding: "0.75rem 1rem", color: "#6c7086", fontSize: "0.85rem", textTransform: "uppercase", borderBottom: "1px solid #313244", backgroundColor: "#181825", userSelect: "none" },
  tr: { borderBottom: "1px solid #1e1e2e", cursor: "pointer", transition: "background 0.1s" },
  trActive: { borderBottom: "1px solid #1e1e2e", cursor: "pointer", backgroundColor: "#313244" },
  td: { padding: "0.75rem 1rem", color: "#cdd6f4", fontSize: "0.95rem" },
  botTag: { marginLeft: "0.5rem", fontSize: "0.7rem", backgroundColor: "#45475a", color: "#bac2de", padding: "0.1rem 0.4rem", borderRadius: "4px" },
  noServers: { padding: "2rem", textAlign: "center", color: "#6c7086" },
  browserFooter: { display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#181825", padding: "1rem", borderRadius: "8px", border: "1px solid #313244" },
  selectedInfo: { color: "#bac2de", fontFamily: "monospace", fontSize: "0.9rem" },
  footerActions: { display: "flex", gap: "1rem" },
  infoButton: { backgroundColor: "transparent", border: "1px solid #45475a", color: "#a6adc8", padding: "0.75rem 1.5rem", borderRadius: "6px", fontWeight: "bold", cursor: "pointer", transition: "background 0.2s" },
  joinButton: { backgroundColor: "#89b4fa", color: "#11111b", border: "none", padding: "0.75rem 2rem", borderRadius: "6px", fontWeight: "bold", fontSize: "1rem", cursor: "pointer", letterSpacing: "1px" },

  // --- 9. Context Menu ---
  contextMenu: { position: "absolute", backgroundColor: "#181825", border: "1px solid #45475a", borderRadius: "8px", padding: "0.5rem 0", minWidth: "220px", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", zIndex: 2000, display: "flex", flexDirection: "column" },
  contextHeader: { padding: "0.5rem 1rem", fontSize: "0.8rem", color: "#a6adc8", borderBottom: "1px solid #313244", marginBottom: "0.25rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  contextBtn: { backgroundColor: "transparent", border: "none", color: "#cdd6f4", padding: "0.6rem 1rem", textAlign: "left", cursor: "pointer", fontSize: "0.9rem", display: "flex", gap: "0.5rem", alignItems: "center" },
  contextBtnHover: { backgroundColor: "#313244", color: "#89b4fa" },
  contextDivider: { height: "1px", backgroundColor: "#313244", margin: "0.25rem 0" },

  // --- 10. Settings Tab (Game Config & Launcher) ---
  settingsContainer: { padding: "1rem", maxWidth: "800px" },
  settingsGrid: { display: "flex", flexDirection: "column", gap: "2rem", marginTop: "1rem" },
  settingsGroup: { backgroundColor: "#181825", padding: "1.5rem", borderRadius: "8px", border: "1px solid #313244" },
  settingsGroupTitle: { margin: "0 0 1.5rem 0", color: "#cdd6f4", fontSize: "1.1rem", borderBottom: "1px solid #313244", paddingBottom: "0.5rem" },
  settingRow: { display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1.25rem" },
  settingLabel: { color: "#a6adc8", fontWeight: "bold", fontSize: "0.95rem" },
  settingDescription: { color: "#6c7086", fontSize: "0.85rem", fontStyle: "italic", marginTop: "0.25rem" },
  settingValueAccent: { color: "#89b4fa", fontWeight: "bold", fontFamily: "monospace" },
  settingSelect: { backgroundColor: "#11111b", border: "1px solid #45475a", color: "#cdd6f4", padding: "0.5rem", borderRadius: "6px", outline: "none", fontSize: "0.95rem", width: "100%" },
  slider: { width: "100%", cursor: "pointer", accentColor: "#89b4fa" },
  checkboxWrapper: { display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" },
  checkbox: { width: "18px", height: "18px", accentColor: "#89b4fa", cursor: "pointer" },
  checkboxLabel: { color: "#cdd6f4", cursor: "pointer", fontSize: "0.95rem" },
  
  settingsSection: { maxWidth: "800px" },
  settingsCard: { backgroundColor: "#181825", padding: "1.5rem", borderRadius: "12px", border: "1px solid #313244", marginTop: "1rem" },
  settingsHeading: { margin: "0 0 0.25rem 0", color: "#cdd6f4" },
  settingsDesc: { margin: "0 0 1.5rem 0", color: "#a6adc8", fontSize: "0.9rem" },
  pathRow: { display: "flex", gap: "0.5rem", marginBottom: "1rem" },
  pathBox: { flex: 1, backgroundColor: "#11111b", padding: "0.75rem", borderRadius: "6px", fontFamily: "monospace", color: "#a6adc8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  pathButton: { padding: "0 1.5rem", backgroundColor: "#45475a", border: "none", borderRadius: "6px", color: "#cdd6f4", fontWeight: "bold", cursor: "pointer" },
  verifyButton: { padding: "0.75rem 1.5rem", backgroundColor: "transparent", border: "1px solid #f38ba8", borderRadius: "6px", color: "#f38ba8", cursor: "pointer" },
  statusGrid: { display: "flex", flexDirection: "column", backgroundColor: "#11111b", borderRadius: "6px", padding: "0 1rem" },
  statusRow: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 0", borderBottom: "1px solid #1e1e2e" },
  statusLabel: { color: "#bac2de", fontSize: "0.95rem" },
  statusOk: { color: "#a6e3a1", fontFamily: "monospace", fontWeight: "bold" },
  statusError: { color: "#f38ba8", fontFamily: "monospace", fontWeight: "bold" },

  // --- 11. Generic Modals (Passwords, Layout) ---
  modalOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(17, 17, 27, 0.85)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000, backdropFilter: "blur(4px)" },
  modalCard: { backgroundColor: "#181825", border: "1px solid #313244", borderRadius: "12px", padding: "2rem", width: "400px", boxShadow: "0 10px 30px rgba(0,0,0,0.5)", display: "flex", flexDirection: "column", gap: "1rem" },
  modalTitle: { margin: 0, color: "#cdd6f4", fontSize: "1.4rem" },
  modalText: { margin: 0, color: "#a6adc8", fontSize: "0.95rem", lineHeight: 1.4 },
  modalForm: { display: "flex", flexDirection: "column", gap: "1.5rem", marginTop: "0.5rem" },
  modalInput: { backgroundColor: "#11111b", border: "1px solid #45475a", color: "#cdd6f4", padding: "0.75rem 1rem", borderRadius: "6px", fontSize: "1rem", outline: "none", width: "100%", boxSizing: "border-box" },
  modalActions: { display: "flex", justifyContent: "flex-end", gap: "0.75rem" },
  cancelButton: { backgroundColor: "transparent", border: "1px solid #45475a", color: "#a6adc8", padding: "0.5rem 1.5rem", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" },
  submitButton: { backgroundColor: "#89b4fa", border: "none", color: "#11111b", padding: "0.5rem 1.5rem", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" },

  // --- 12. Server Details Modal (Expanded Split View) ---
  detailsCardExpanded: { backgroundColor: "#181825", border: "1px solid #313244", borderRadius: "12px", padding: "2rem", width: "850px", boxShadow: "0 10px 40px rgba(0,0,0,0.6)", display: "flex", flexDirection: "column", gap: "1.5rem" },
  detailsHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #313244", paddingBottom: "1rem", marginBottom: "0.5rem" },
  detailsHeaderLeft: { display: "flex", flexDirection: "column", gap: "0.25rem" },
  detailsHeaderRight: { display: "flex", gap: "0.75rem", alignItems: "center" },
  serverIpSubtitle: { color: "#89b4fa", fontFamily: "monospace", fontSize: "0.95rem" },
  iconBtn: { background: "#313244", border: "1px solid #45475a", color: "#cdd6f4", fontSize: "1.1rem", cursor: "pointer", borderRadius: "6px", width: "36px", height: "36px", display: "flex", justifyContent: "center", alignItems: "center", transition: "background 0.2s" },
  quickStatsRow: { display: "flex", gap: "1.5rem", backgroundColor: "#11111b", padding: "0.75rem 1rem", borderRadius: "8px", border: "1px solid #313244", flexWrap: "wrap", marginBottom: "0.5rem" },
  statBadge: { color: "#6c7086", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.4rem" },
  statBadgeValue: { color: "#cdd6f4", fontWeight: "bold" },
  detailsSplitView: { display: "flex", flexDirection: "row", gap: "1.5rem", height: "450px" }, 
  detailsLeftCol: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 },
  detailsRightCol: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 },
  panelSubtitle: { margin: "0.5rem 0", color: "#a6adc8", fontSize: "0.95rem", textTransform: "uppercase" },
  loadingPolling: { padding: "2rem", textAlign: "center", color: "#6c7086", fontStyle: "italic" },
  
  // Details Modal CVARs
  cvarList: { flex: 1, overflowY: "auto", backgroundColor: "#11111b", borderRadius: "8px", border: "1px solid #313244", padding: "0.5rem" },
  cvarRow: { display: "flex", justifyContent: "space-between", padding: "0.25rem 0.5rem", borderBottom: "1px solid #1e1e2e" },
  cvarKey: { color: "#89b4fa", fontSize: "0.85rem", fontFamily: "monospace" },
  cvarVal: { color: "#cdd6f4", fontSize: "0.85rem", wordBreak: "break-all", marginLeft: "1rem" },
  
  // Details Modal Players & Teams
  teamScoresRow: { display: "flex", gap: "0.5rem", marginBottom: "0.75rem", width: "100%" },
  teamBadge: { flex: 1, backgroundColor: "#11111b", border: "1px solid #313244", borderTopWidth: "3px", borderRadius: "6px", padding: "0.4rem 0.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#cdd6f4", fontWeight: "bold", fontSize: "0.95rem", fontFamily: "monospace" },
  playerTableContainer: { flex: 1, overflowY: "auto", backgroundColor: "#11111b", borderRadius: "8px", border: "1px solid #313244" },
  playerTable: { width: "100%", borderCollapse: "collapse" },
  playerTh: { padding: "0.5rem", color: "#6c7086", fontSize: "0.8rem", textTransform: "uppercase", borderBottom: "1px solid #313244", backgroundColor: "#181825", position: "sticky", top: 0 },
  playerTr: { borderBottom: "1px solid #1e1e2e" },
  playerTd: { padding: "0.5rem", color: "#cdd6f4", fontSize: "0.9rem", textAlign: "center" },
  noPlayersText: { padding: "1.5rem", textAlign: "center", color: "#6c7086", fontStyle: "italic", fontSize: "0.9rem" },

  // --- 13. Toasts ---
  toastNotification: { position: "fixed", bottom: "2rem", left: "50%", transform: "translateX(-50%)", backgroundColor: "#a6e3a1", color: "#11111b", padding: "0.75rem 1.5rem", borderRadius: "8px", fontWeight: "bold", boxShadow: "0 10px 30px rgba(0,0,0,0.5)", zIndex: 9999 },

  // --- Installation Actions Layout ---
  installationActionsRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "1.25rem",
    gap: "1rem",
    flexWrap: "wrap",
  },
  directoryQuickAccess: {
    display: "flex",
    gap: "0.75rem",
    flexWrap: "wrap"
  },
  directoryBtn: {
    backgroundColor: "transparent",
    border: "1px solid #313244",
    color: "#a6adc8",
    padding: "0.6rem 1rem",
    borderRadius: "6px",
    fontSize: "0.85rem",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
    transition: "all 0.2s",
  },
};