import { useState, useEffect } from "react";
import { getCurrentWindow } from '@tauri-apps/api/window';
import './App.css';
import etfLogo from './assets/etf.svg';

import { 
  GameServer, 
  LaunchSettings, 
  BrowserSettings,
  ServerCategory,
  ActiveTab,
  LauncherState,
  NewsItem,
  ServerStatusData,
  PasswordIntent,
  MapMetadata
} from "./types";

import { 
  fetchServers, fetchServerStatus, findDefaultInstall, verifyEtFolder, 
  checkEteExists, checkEngineUpdate, downloadAndVerify, extractExe, 
  copyPaks, extractZip, writeEngineVersion, launchGameCommand, 
  selectInstallDirectory, openLocalFolder, setupDownloadListener, 
  buildMapIndex
} from "./utils/launcher";

import DashboardTab from "./components/Dashboard/DashboardTab";
import SettingsTab from "./components/Settings/SettingsTab";
import ServerBrowser from "./components/ServerBrowser/ServerBrowser";
import ServerDetailsModal from "./components/modals/ServerDetailsModal";
import PasswordModal from "./components/modals/PasswordModal";

import { styles } from "./styles/theme";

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
  const [serverFetchError, setServerFetchError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [passwordTarget, setPasswordTarget] = useState<PasswordIntent | null>(null);
  
  // Timestamps
  const [lastListRefresh, setLastListRefresh] = useState<Record<ServerCategory, Date | null>>({ INTERNET: null, FAVORITES: null, LAN: null });
  const [lastDetailsRefresh, setLastDetailsRefresh] = useState<Date | null>(null);

  // Server Details Modal
  const [detailsServer, setDetailsServer] = useState<GameServer | null>(null);
  const [serverStatusData, setServerStatusData] = useState<ServerStatusData | null>(null);
  const [isFetchingDetails, setIsFetchingDetails] = useState<boolean>(false);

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

  // Map Index State
  const [mapIndex, setMapIndex] = useState<Record<string, MapMetadata>>({});
  const [isBuildingIndex, setIsBuildingIndex] = useState(false);

  const handleBuildMapIndex = async () => {
    if (!installDir) return;
    setIsBuildingIndex(true);
    try {
      const index = await buildMapIndex(installDir); 
      setMapIndex(index);
    } catch (err) {
      console.error("Failed to build map index:", err);
    } finally {
      setIsBuildingIndex(false);
    }
  };

  // ==========================================
  // EFFECTS
  // ==========================================

  // Build the index once when the launcher boots or install directory changes
  useEffect(() => {
    handleBuildMapIndex();
  }, [installDir]);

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
      setServerFetchError(null); // Clear previous errors on new attempt
      try {
        const liveServers = await fetchServers(
          serverCategory, 
          serverCategory === 'FAVORITES' ? favorites : null
        );
        const sortedServers = liveServers.sort((a, b) => b.players - a.players);
        setServers(sortedServers);
        setLastListRefresh(prev => ({ ...prev, [serverCategory]: new Date() }));
      } catch (error) {
        console.error("Failed to fetch server list:", error);
        // Fallback error message if the Rust backend just throws a generic exception
        setServerFetchError(
          typeof error === "string" ? error : "Could not reach the master server. It may be offline or you may have lost connection."
        );
      } finally {
        setIsFetchingServers(false);
      }
    }
    getLiveServers();
  }, [activeTab, serverCategory, refreshTrigger]);

  // Download Event Listener
  useEffect(() => {
    let unlisten: () => void;
    async function setupListener() {
      unlisten = await setupDownloadListener((payload) => {
        setCurrentFile(payload.file_name);
        if (payload.total > 0) setProgressPercent(Math.floor((payload.downloaded / payload.total) * 100));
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
          const foundPath = await findDefaultInstall();
          currentDir = foundPath || "C:\\Games\\ETF"; 
          setInstallDir(currentDir);
          localStorage.setItem("etf_install_dir", currentDir);
        }

        const baseValid = await verifyEtFolder(currentDir);
        if (!baseValid) {
          setLauncherState('MISSING_BASE');
          setGameStatus("Base game missing.");
          setDisplayEteVersion("N/A");
          setIsProcessing(false);
          return;
        }

        const engineExists = await checkEteExists(installDir);
        if (!engineExists) {
          setLauncherState('MISSING_ENGINE');
          setGameStatus("ETe Engine required.");
          setDisplayEteVersion("Not Installed");
          setIsProcessing(false);
          return;
        }

        const versionData = await checkEngineUpdate(installDir, engineExists);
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

  const handleCopyIp = (ip: string) => {
    navigator.clipboard.writeText(ip);
    setToastMsg(`Copied ${ip} to clipboard!`);
    setTimeout(() => setToastMsg(null), 3000);
  };

  async function handleChangeLocation() {
    try {
      const selectedPath = await selectInstallDirectory(installDir);
      if (selectedPath) {
        setInstallDir(selectedPath);
        localStorage.setItem("etf_install_dir", selectedPath);
        setActiveTab('HOME'); 
      }
    } catch (err) { console.error("Failed to change location", err); }
  }

  async function openFolder(path: string) {
    try {
      await openLocalFolder(path);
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
      await downloadAndVerify("https://mirror.etlegacy.com/WolfET.exe", baseInstallerPath, "WolfET.exe");

      setGameStatus("Downloading 2.60 Patch (pak1 & pak2)...");
      setCurrentFile(""); 
      setProgressPercent(0);
      await downloadAndVerify("https://mirror.etlegacy.com/ET_Patch_2_60.exe", patchInstallerPath, "ET_Patch_2_60.exe");

      setGameStatus("Extracting base assets...");
      setCurrentFile("WolfET.exe");
      await extractExe(baseInstallerPath, tempExtractDir);

      setGameStatus("Extracting patch assets...");
      setCurrentFile("ET_Patch_2_60.exe");
      await extractExe(patchInstallerPath, tempExtractDir);

      setGameStatus("Copying core pak files...");
      setCurrentFile("Moving to etmain...");
      await copyPaks(tempExtractDir, targetEtmain);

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
      
      await downloadAndVerify("https://github.com/etfdevs/ETe/releases/latest/download/ete-windows-x86_64.zip", zipPath, "ete_engine.zip");

      setGameStatus("Extracting engine...");
      setCurrentFile("");
      await extractZip(zipPath, installDir);
      await writeEngineVersion(installDir, eteRemoteVersion);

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

      await launchGameCommand(installDir, null, null, false, launchSettings);
      
      setGameStatus("Ready to Play");
      await getCurrentWindow().unminimize();
      await getCurrentWindow().setFocus();
    } catch (error) {
      setGameStatus(`Launch Error: ${error}`);
    } finally {
      setIsPlaying(false);
    }
  }

async function handleJoinServer(server: GameServer, providedPassword?: string, joinSpec?: boolean) {
    let joinPw = providedPassword || "";
    let doSpec = joinSpec || false;
    
    if (server.isPassworded && !joinPw) {
      if (savedPasswords[server.ip]) {
        // Auto-fill from saved passwords if available
        joinPw = savedPasswords[server.ip];
      } else {
        // Trigger the unified password modal with the 'join' intent
        setPasswordTarget({ server: server, action: doSpec ? 'join_spec' : 'join' });
        return; // Halt the join process until the modal submits
      }
    }

    try {
      setGameStatus("Game is running...");
      setIsPlaying(true);
      await getCurrentWindow().minimize();
      
      await launchGameCommand(installDir, server.ip, joinPw, doSpec, launchSettings);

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
    } else if (action === 'join_spec') {
      handleJoinServer(server, passwordInput, true);
    } else if (action === 'save') {
      setToastMsg(`Password saved for ${server.name || server.ip}`);
      setTimeout(() => setToastMsg(null), 3000);
    }

    // 3. Close modal and clear target
    setPasswordTarget(null);
  };

  async function fetchServerDetailsData(server: GameServer) {
    setIsFetchingDetails(true);
    try {
      const data = await fetchServerStatus(server.ip);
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
          <DashboardTab
            newsItems={newsItems}
            isFetchingNews={isFetchingNews}
            launcherState={launcherState}
            gameStatus={gameStatus}
            isProcessing={isProcessing}
            isPlaying={isPlaying}
            progressPercent={progressPercent}
            currentFile={currentFile}
            onDownloadBaseGame={handleDownloadBaseGame}
            onInstallEngine={handleInstallETe}
            onPlay={handlePlay}
            onNavigateSettings={() => setActiveTab('SETTINGS')}
          />
        )}

        {activeTab === 'SERVERS' && (
          <ServerBrowser 
            servers={servers}
            serverCategory={serverCategory}
            setServerCategory={setServerCategory}
            isFetchingServers={isFetchingServers}
            lastListRefresh={lastListRefresh}
            serverFetchError={serverFetchError}
            mapIndex={mapIndex}
            onRefresh={() => setRefreshTrigger(prev => prev + 1)}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            savedPasswords={savedPasswords}
            onClearPassword={(ip) => {
              const updated = { ...savedPasswords };
              delete updated[ip];
              setSavedPasswords(updated);
              localStorage.setItem("etf_server_passwords", JSON.stringify(updated));
              setToastMsg("Cleared saved password for server");
              setTimeout(() => setToastMsg(null), 3000);
            }}
            setPasswordTarget={setPasswordTarget}
            onJoinServer={handleJoinServer}
            onOpenDetails={handleOpenServerDetails}
            onCopyIp={handleCopyIp}
          />
        )}
        
        {activeTab === 'SETTINGS' && (
          <SettingsTab 
            launchSettings={launchSettings}
            updateSetting={updateSetting}
            browserSettings={browserSettings}
            updateBrowserSetting={updateBrowserSetting}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            savedPasswords={savedPasswords}
            setSavedPasswords={setSavedPasswords}
            setPasswordTarget={setPasswordTarget}
            installDir={installDir}
            setInstallDir={setInstallDir}
            handleChangeLocation={handleChangeLocation}
            openFolder={openFolder}
            isProcessing={isProcessing}
            launcherState={launcherState}
            displayEteVersion={displayEteVersion}
            displayEtfVersion={displayEtfVersion}
            isBuildingIndex={isBuildingIndex}
            onRescanMaps={handleBuildMapIndex}
          />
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

      {/* GLOBAL TOAST */}
      {toastMsg && <div style={styles.toastNotification}>{toastMsg}</div>}

      {/* SERVER DETAILS MODAL */}
      {detailsServer && (
        <ServerDetailsModal 
          server={detailsServer}
          statusData={serverStatusData}
          isFetching={isFetchingDetails}
          browserSettings={browserSettings}
          lastRefresh={lastDetailsRefresh}
          installDir={installDir}
          mapIndex={mapIndex}
          updateBrowserSetting={updateBrowserSetting}
          onClose={() => setDetailsServer(null)}
          onRefresh={fetchServerDetailsData}
          onCopyIp={handleCopyIp}
          onConnect={(server) => {
            setDetailsServer(null);
            handleJoinServer(server);
          }}
        />
      )}

      {/* PASSWORD MODAL */}
      {passwordTarget && (
        <PasswordModal 
          target={passwordTarget}
          defaultPassword={savedPasswords[passwordTarget.server.ip]}
          onClose={() => setPasswordTarget(null)}
          onSubmit={handlePasswordSubmit}
        />
      )}
    </main>
  );
}
