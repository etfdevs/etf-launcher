import { styles } from "../../styles/theme";
import { 
  LaunchSettings, 
  BrowserSettings, 
  PasswordIntent, 
  LauncherState 
} from "../../types";

interface SettingsTabProps {
  launchSettings: LaunchSettings;
  updateSetting: <K extends keyof LaunchSettings>(key: K, value: LaunchSettings[K]) => void;
  browserSettings: BrowserSettings;
  updateBrowserSetting: <K extends keyof BrowserSettings>(key: K, value: BrowserSettings[K]) => void;
  favorites: string[];
  toggleFavorite: (ip: string) => void;
  savedPasswords: Record<string, string>;
  setSavedPasswords: (pwds: Record<string, string>) => void;
  setPasswordTarget: (target: PasswordIntent | null) => void;
  installDir: string;
  setInstallDir: (dir: string) => void;
  handleChangeLocation: () => void;
  openFolder: (path: string) => void;
  isProcessing: boolean;
  launcherState: LauncherState;
  displayEteVersion: string;
  displayEtfVersion: string;
  isBuildingIndex: boolean;
  onRescanMaps: () => void;
}

export default function SettingsTab({
  launchSettings, updateSetting,
  browserSettings, updateBrowserSetting,
  favorites, toggleFavorite,
  savedPasswords, setSavedPasswords, setPasswordTarget,
  installDir, setInstallDir, handleChangeLocation, openFolder,
  isProcessing, launcherState, displayEteVersion, displayEtfVersion,
  isBuildingIndex, onRescanMaps
}: SettingsTabProps) {

  const handleForgetPassword = (ip: string) => {
    const updated = { ...savedPasswords };
    delete updated[ip];
    setSavedPasswords(updated);
    localStorage.setItem("etf_server_passwords", JSON.stringify(updated));
  };

  return (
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
            <div style={styles.settingDescription}>Prints verbose engine logs to the console and writes to etconsole.log.</div>
          </div>
        </div>
      </div>

      <h2 style={{...styles.sectionTitle, marginTop: "2rem"}}>Server Browser Configuration</h2>
      
      <div style={styles.settingsGrid}>
        
        {/* Live Polling Settings Group */}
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

        {/* Manage Favorites Group */}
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

        {/* Manage Saved Passwords Group */}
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
                        color: "#89b4fa", 
                        cursor: "pointer", 
                        fontWeight: "bold",
                        fontSize: "0.8rem",
                      }}
                      onClick={() => {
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
                      onClick={() => handleForgetPassword(ip)}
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
          {/*<div style={{ ...styles.statusRow, borderBottom: "none" }}>*/}
          <div style={{ ...styles.statusRow}}>
            <span style={styles.statusLabel}>ETF Mod Assets</span>
            <span style={styles.statusOk}>{displayEtfVersion}</span>
          </div>
          <div style={{ ...styles.statusRow, borderBottom: "none", flexDirection: "column", alignItems: "flex-start", gap: "0.5rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                <span style={styles.statusLabel}>Map Metadata Cache</span>
                <span style={styles.statusOk}>Loaded</span>
              </div>
              <div style={styles.settingDescription}>Extracts map names and game modes from downloaded .pk3 files for the server browser.</div>
              <button 
                style={{
                  ...styles.directoryBtn, 
                  marginTop: "0.5rem", 
                  width: "fit-content",
                  ...(isBuildingIndex ? { opacity: 0.6, cursor: "wait" } : {})
                }} 
                onClick={onRescanMaps}
                disabled={isBuildingIndex}
              >
                {isBuildingIndex ? "↻ Scanning Archives..." : "↻ Rescan Map Archives"}
              </button>
            </div>
        </div>
      </div>
    </div>
  );
}