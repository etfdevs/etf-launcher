import { useState, useEffect } from "react";
import { styles } from "../../styles/theme";
import { GameServer, ServerStatusData, BrowserSettings, MapMetadata } from "../../types";
import { getMapPreview } from "../../utils/launcher";
import { useFocusTrap } from "../../utils/useFocusTrap";

interface ServerDetailsModalProps {
  server: GameServer;
  mapIndex: Record<string, MapMetadata>;
  statusData: ServerStatusData | null;
  isFetching: boolean;
  browserSettings: BrowserSettings;
  lastRefresh: Date | null;
  installDir: string;
  updateBrowserSetting: <K extends keyof BrowserSettings>(key: K, value: BrowserSettings[K]) => void;
  onClose: () => void;
  onRefresh: (server: GameServer) => void;
  onCopyIp: (ip: string) => void;
  onConnect: (server: GameServer) => void;
}

export default function ServerDetailsModal({
  server,
  mapIndex,
  statusData,
  isFetching,
  browserSettings,
  lastRefresh,
  installDir,
  updateBrowserSetting,
  onClose,
  onRefresh,
  onCopyIp,
  onConnect,
}: ServerDetailsModalProps) {

  // Initialize the focus trap (always active when this component is mounted)
  const modalRef = useFocusTrap(true);
  
  // New state for the loaded image
  const [mapImage, setMapImage] = useState<string | null>(null);

  const mapData = mapIndex[server.map.toLowerCase()];
  const prettyName = mapData?.modes[server.gameIndex.toString()] 
                  || mapData?.default_name 
                  || server.map;
  const rawMapString = `${server.map} [${server.gameIndex}]`;

  // Fetch the image when the modal opens
  useEffect(() => {
    async function fetchImage() {
      try {
        const imgData = await getMapPreview(installDir, server.map);
        if (imgData) setMapImage(imgData);
      } catch (err) {
        console.error("Failed to load map preview:", err);
      }
    }
    if (installDir) fetchImage();
  }, [server.map, installDir]);

  // Data Parsing Logic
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

  if (statusData) {
    pureState = statusData.cvars['sv_pure'] === "1" ? "🟢" : "🔴";
    const tl = parseInt(statusData.cvars['timelimit'] || '0', 10);
    displayTimeLimit = (isNaN(tl) || tl <= 0) ? "∞" : tl.toString();
    const cl = parseInt(statusData.cvars['capturelimit'] || '0', 10);
    displayScoreLimit = (isNaN(cl) || cl <= 0) ? "∞" : cl.toString();

    teamScores = {
      red: statusData.cvars['score_red'],
      blue: statusData.cvars['score_blue'],
      yellow: statusData.cvars['score_yellow'],
      green: statusData.cvars['score_green'],
    };
    filteredCvars = Object.entries(statusData.cvars)
      .filter(([key]) => !hiddenCvars.includes(key.toLowerCase()))
      .sort((a, b) => a[0].localeCompare(b[0]));
  }

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <div ref={modalRef} style={styles.detailsCardExpanded} onClick={(e) => e.stopPropagation()}>
        
        {/* FIXED HEADER */}
        <div style={styles.detailsHeader}>
          <div style={styles.detailsHeaderLeft}>
            <h3 style={styles.detailsTitle}>{server.name}</h3>
            <div style={styles.serverIpSubtitle}>{server.ip}</div>
          </div>
          <div style={styles.detailsHeaderRight}>
            {lastRefresh && <div style={styles.timestampText}>Updated: {lastRefresh.toLocaleTimeString()}</div>}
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
            <button style={styles.iconBtn} onClick={() => onCopyIp(server.ip)} title="Copy IP Address">📋</button>
            <button 
              style={{...styles.iconBtn, ...(isFetching ? { opacity: 0.6, cursor: "wait", color: "#f9e2af" } : {})}} 
              onClick={() => onRefresh(server)} 
              disabled={isFetching} 
              title="Refresh Server Info"
            >↻</button>
            <button style={styles.iconBtn} onClick={onClose} title="Close">✕</button>
          </div>
        </div>

        {/* SCROLLABLE MIDDLE SECTION */}
        <div style={styles.detailsScrollableBody}>
          
          {/* Map Preview Banner */}
          <div style={{...styles.mapBannerContainer}}>
            {mapImage ? (
              <img src={mapImage} alt={`${server.map} preview`} style={styles.mapBannerImage} />
            ) : (
              <span style={{ color: "#6c7086", fontStyle: "italic" }}>Loading preview...</span>
            )}
          </div>
          
          {/* Quick Stats */}
          <div style={styles.quickStatsRow}>
            <div style={styles.statBadge}>🌍 Map: 
                <span style={styles.statBadgeValue} title={rawMapString}>{prettyName}</span>
            </div>
            <div style={styles.statBadge}>⏱️ Time Limit: <span style={{...styles.statBadgeValue, fontSize: displayTimeLimit === '∞' ? '1.2rem' : 'inherit', lineHeight: 1}}>{displayTimeLimit}</span></div>
            <div style={styles.statBadge}>🏆 Score Limit: <span style={{...styles.statBadgeValue, fontSize: displayScoreLimit === '∞' ? '1.2rem' : 'inherit', lineHeight: 1}}>{displayScoreLimit}</span></div>
            <div style={styles.statBadge}>{server.isPassworded ? "🔒 Private" : "🔓 Public"}</div>
            <div style={styles.statBadge}>🛡️ Pure: <span style={styles.statBadgeValue}>{pureState}</span></div>
          </div>
          
          {/* Split View (CVARs & Players) */}
          <div style={styles.detailsSplitView}>
            <div style={styles.detailsLeftCol}>
              <h4 style={styles.panelSubtitle}>Server Rules (CVARs)</h4>
              <div style={styles.cvarList}>
                {isFetching && !statusData && <div style={styles.loadingPolling}>Polling server rules...</div>}
                {statusData && filteredCvars.map(([key, val]) => (
                  <div key={key} style={styles.cvarRow}><span style={styles.cvarKey}>{key}</span><span style={styles.cvarVal}>{val}</span></div>
                ))}
              </div>
            </div>
            
            <div style={styles.detailsRightCol}>
              <h4 style={styles.panelSubtitle}>Live Players ({statusData ? statusData.players.length : server.players}/{server.maxPlayers})</h4>
              {statusData && (
                <div style={styles.teamScoresRow}>
                  {teamScores.red !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#f38ba8"}}><span style={{color: "#f38ba8"}}>RED</span> {teamScores.red}</div>}
                  {teamScores.blue !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#89b4fa"}}><span style={{color: "#89b4fa"}}>BLU</span> {teamScores.blue}</div>}
                  {teamScores.yellow !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#f9e2af"}}><span style={{color: "#f9e2af"}}>YLW</span> {teamScores.yellow}</div>}
                  {teamScores.green !== undefined && <div style={{...styles.teamBadge, borderTopColor: "#a6e3a1"}}><span style={{color: "#a6e3a1"}}>GRN</span> {teamScores.green}</div>}
                </div>
              )}
              <div style={styles.playerTableContainer}>
                {isFetching && !statusData && <div style={styles.loadingPolling}>Querying scoreboard...</div>}
                {statusData && (
                  <table style={styles.playerTable}>
                    <thead>
                      <tr><th style={styles.playerTh}>Score</th><th style={styles.playerTh}>Ping</th><th style={{...styles.playerTh, width: "100%", textAlign: "left"}}>Name</th></tr>
                    </thead>
                    <tbody>
                      {statusData.players.map((p, idx) => (
                        <tr key={idx} style={styles.playerTr}>
                          <td style={styles.playerTd}>{p.score}</td>
                          <td style={{...styles.playerTd, color: p.ping < 50 ? '#a6e3a1' : p.ping < 100 ? '#f9e2af' : '#f38ba8'}}>{p.ping}</td>
                          <td style={{...styles.playerTd, textAlign: "left"}}>{p.name}</td>
                        </tr>
                      ))}
                      {statusData.players.length === 0 && <tr><td colSpan={3} style={styles.noPlayersText}>Server is currently empty.</td></tr>}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div> {/* END SCROLLABLE SECTION */}

        {/* FIXED FOOTER */}
        <div style={styles.modalActions}>
          <button style={styles.cancelButton} onClick={onClose}>CLOSE</button>
          <button style={styles.submitButton} onClick={() => onConnect(server)}>CONNECT</button>
        </div>
      </div>
    </div>
  );
}