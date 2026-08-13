import { useState, useEffect } from "react";
import { styles } from "../../styles/theme";
import { 
  GameServer, 
  ServerCategory, 
  ServerFilters, 
  FilterMode, 
  SortKey, 
  SortDirection, 
  PasswordIntent,
  MapMetadata
} from "../../types";

interface ServerBrowserProps {
  servers: GameServer[];
  serverCategory: ServerCategory;
  setServerCategory: (cat: ServerCategory) => void;
  mapIndex: Record<string, MapMetadata>;
  isFetchingServers: boolean;
  lastListRefresh: Record<ServerCategory, Date | null>;
  serverFetchError: string | null;
  onRefresh: () => void;
  favorites: string[];
  toggleFavorite: (ip: string) => void;
  savedPasswords: Record<string, string>;
  onClearPassword: (ip: string) => void;
  setPasswordTarget: (target: PasswordIntent | null) => void;
  onJoinServer: (server: GameServer, password?: string, joinSpec?: boolean) => void;
  onOpenDetails: (server: GameServer) => void;
  onCopyIp: (ip: string) => void;
}

export default function ServerBrowser({
  servers, serverCategory, setServerCategory, mapIndex, isFetchingServers, lastListRefresh, serverFetchError, onRefresh,
  favorites, toggleFavorite, savedPasswords, onClearPassword, setPasswordTarget,
  onJoinServer, onOpenDetails, onCopyIp
}: ServerBrowserProps) {

  // --- Local UI States ---
  const [selectedServer, setSelectedServer] = useState<GameServer | null>(null);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection } | null>(null);
  const [filters, setFilters] = useState<ServerFilters>({ empty: 'ALL', full: 'ALL', password: 'ALL', pure: 'ALL', bots: 'ALL' });
  
  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; server: GameServer } | null>(null);
  const [hoveredContextIdx, setHoveredContextIdx] = useState<number | null>(null);

  // Close Context Menu on Global Click
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  // --- Handlers ---
  const updateFilter = (key: keyof ServerFilters, value: FilterMode) => setFilters(prev => ({ ...prev, [key]: value }));

  const handleSort = (key: SortKey) => {
    let direction: SortDirection = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const handleContextMenu = (e: React.MouseEvent, server: GameServer) => {
    e.preventDefault();
    setContextMenu({ x: e.pageX, y: e.pageY, server });
  };

  // --- Render Helpers ---
  const renderTriStateFilter = (label: string, filterKey: keyof ServerFilters) => {
    const currentValue = filters[filterKey];
    return (
      <div style={styles.filterGroup}>
        <div style={styles.filterLabel}>{label}</div>
        <div style={styles.segmentedControl}>
          <button style={{...styles.segmentBtn, ...(currentValue === 'HIDE' ? styles.segmentBtnActiveHide : {})}} onClick={() => updateFilter(filterKey, 'HIDE')}>HIDE</button>
          <button style={{...styles.segmentBtn, ...(currentValue === 'ALL' ? styles.segmentBtnActiveAll : {})}} onClick={() => updateFilter(filterKey, 'ALL')}>ALL</button>
          <button style={{...styles.segmentBtn, ...(currentValue === 'SHOW' ? styles.segmentBtnActiveShow : {})}} onClick={() => updateFilter(filterKey, 'SHOW')}>SHOW</button>
        </div>
      </div>
    );
  };

  // --- Filter & Sort Logic ---
  let loadingText = "Querying master servers...";
  if (serverCategory === 'LAN') loadingText = "Scanning local network...";
  if (serverCategory === 'FAVORITES') loadingText = "Pinging favorite servers...";

  const hasActiveFilters = Object.values(filters).some(val => val !== 'ALL');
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
      {/* Header */}
      <div style={styles.browserHeader}>
        <h2 style={styles.sectionTitle}>Server Browser</h2>
        <div style={styles.headerRight}>
          {lastListRefresh[serverCategory] && (
            <span style={styles.timestampText}>Updated: {lastListRefresh[serverCategory]?.toLocaleTimeString()}</span>
          )}
          <div style={styles.categoryTabs}>
            {(['INTERNET', 'FAVORITES', 'LAN'] as ServerCategory[]).map(cat => (
              <button 
                key={cat}
                style={serverCategory === cat ? styles.catButtonActive : styles.catButton}
                onClick={() => setServerCategory(cat)}
              >{cat}</button>
            ))}
          </div>
          <button 
            style={{...styles.refreshButton, ...(isFetchingServers ? { opacity: 0.6, cursor: "wait", color: "#f9e2af" } : {})}}
            onClick={onRefresh}
            disabled={isFetchingServers}
          >
            {isFetchingServers ? "↻ REFRESHING..." : "↻ REFRESH"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={styles.filterSection}>
        <div style={styles.filterSectionHeader}>
          <h3 style={styles.filterSectionTitle}>Server Filters</h3>
          {hasActiveFilters && (
            <button style={styles.resetFiltersBtn} onClick={() => setFilters({ empty: 'ALL', full: 'ALL', password: 'ALL', pure: 'ALL', bots: 'ALL' })}>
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

      {serverFetchError && (
        <div style={{ 
          backgroundColor: "rgba(243, 139, 168, 0.1)", 
          border: "1px solid #f38ba8", 
          color: "#f38ba8", 
          padding: "1rem", 
          borderRadius: "8px", 
          display: "flex", 
          justifyContent: "space-between", 
          alignItems: "center",
          marginBottom: "1rem"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1.2rem" }}>⚠️</span>
            <span style={{ fontWeight: "bold" }}>{serverFetchError}</span>
          </div>
          <button 
            style={{ 
              backgroundColor: "#f38ba8", 
              color: "#11111b", 
              border: "none", 
              padding: "0.5rem 1rem", 
              borderRadius: "4px", 
              fontWeight: "bold",
              cursor: "pointer"
            }} 
            onClick={onRefresh}
          >
            TRY AGAIN
          </button>
        </div>
      )}

      {/* Table */}
      <div style={styles.tableContainer} onClick={() => setSelectedServer(null)}>
        <table style={styles.serverTable}>
          <thead onClick={(e) => e.stopPropagation()}>
            <tr>
              <th style={styles.th}>Fav</th>
              <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('isPassworded')}>🔒 {sortConfig?.key === 'isPassworded' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}</th>
              <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('isPure')}>🛡️ {sortConfig?.key === 'isPure' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}</th>
              <th style={{...styles.th, width: "40%", cursor: "pointer"}} onClick={() => handleSort('name')}>Server Name {sortConfig?.key === 'name' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}</th>
              <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('players')}>Players {sortConfig?.key === 'players' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}</th>
              <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('map')}>Map {sortConfig?.key === 'map' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}</th>
              <th style={{...styles.th, cursor: "pointer"}} onClick={() => handleSort('ping')}>Ping {sortConfig?.key === 'ping' ? (sortConfig.direction === 'asc' ? '▲' : '▼') : ''}</th>
            </tr>
          </thead>
          <tbody>
            {filteredServers.map(server => {
              const mapData = mapIndex[server.map.toLowerCase()];
              const prettyName = mapData?.modes[server.gameIndex.toString()] 
                              || mapData?.default_name 
                              || server.map;
              const rawMapString = `${server.map} [${server.gameIndex}]`;

              return (
                <tr 
                  key={server.ip} 
                  style={selectedServer?.ip === server.ip ? styles.trActive : styles.tr}
                  onClick={(e) => { e.stopPropagation(); setSelectedServer(server); }}
                  onDoubleClick={(e) => { e.stopPropagation(); onJoinServer(server); }}
                  onContextMenu={(e) => handleContextMenu(e, server)}
                >
                  <td style={{...styles.td, cursor: "pointer"}} onClick={(e) => { e.stopPropagation(); toggleFavorite(server.ip); }}>
                    {favorites.includes(server.ip) ? "★" : "☆"}
                  </td>
                  <td style={styles.td}>{server.isPassworded ? "🔒" : ""}</td>
                  <td style={styles.td}>{server.isPure ? "🟢" : "🔴"}</td>
                  <td style={styles.td}>{server.name} {server.hasBots && <span style={styles.botTag}>BOTS</span>}</td>
                  <td style={styles.td}>{server.players}/{server.maxPlayers}</td>
                  <td style={styles.td}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontWeight: "bold", color: "#cdd6f4" }}>{prettyName}</span>
                      <span style={{ fontSize: "0.75rem", color: "#6c7086" }} title="Raw map and game index string">
                        {rawMapString}
                      </span>
                    </div>
                  </td>
                  <td style={styles.td}><span style={{color: server.ping < 50 ? '#a6e3a1' : server.ping < 100 ? '#f9e2af' : '#f38ba8'}}>{server.ping}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredServers.length === 0 && <div style={styles.noServers}>No servers found matching filters.</div>}
      </div>

      {/* Footer */}
      <div style={styles.browserFooter}>
        <div style={styles.selectedInfo}>
          {selectedServer ? `Selected: ${selectedServer.name} (${selectedServer.ip})` : "Select a server to join"}
        </div>
        <div style={styles.footerActions}>
          <button 
            style={{...styles.infoButton, ...(!selectedServer ? {opacity: 0.5, cursor: "not-allowed"} : {})}}
            disabled={!selectedServer}
            onClick={() => selectedServer && onOpenDetails(selectedServer)}
          >SERVER INFO</button>
          <button 
            style={{...styles.joinButton, ...(!selectedServer ? {opacity: 0.5, cursor: "not-allowed"} : {})}}
            disabled={!selectedServer}
            onClick={() => selectedServer && onJoinServer(selectedServer)}
          >CONNECT TO SERVER</button>
        </div>
      </div>

      {/* CONTEXT MENU */}
      {contextMenu && (
        <div style={{ ...styles.contextMenu, top: contextMenu.y, left: contextMenu.x }} onClick={(e) => e.stopPropagation()} onMouseLeave={() => setHoveredContextIdx(null)}>
          <div style={styles.contextHeader}>{contextMenu.server.name}</div>
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 0 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(0)} onClick={() => { onJoinServer(contextMenu.server); setContextMenu(null); }}>▶ Connect to Server</button>
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 1 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(1)} onClick={() => { onJoinServer(contextMenu.server, undefined, true); setContextMenu(null); }}>👁 Join as Spectator</button>
          <div style={styles.contextDivider}></div>
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 2 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(2)} onClick={() => { toggleFavorite(contextMenu.server.ip); setContextMenu(null); }}>{favorites.includes(contextMenu.server.ip) ? "❌ Remove from Favorites" : "⭐ Add to Favorites"}</button>
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 3 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(3)} onClick={() => { onCopyIp(contextMenu.server.ip); setContextMenu(null); }}>📋 Copy IP Address</button>
          <div style={styles.contextDivider}></div>
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 4 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(4)} onClick={() => { onOpenDetails(contextMenu.server); setContextMenu(null); }}>ℹ️ Server Details</button>
          <button style={{...styles.contextBtn, ...(hoveredContextIdx === 5 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(5)} onClick={() => { setPasswordTarget({ server: contextMenu.server, action: 'save' }); setContextMenu(null); }}>🔑 {savedPasswords[contextMenu.server.ip] ? "Change Server Password" : "Set Server Password"}</button>
          {savedPasswords[contextMenu.server.ip] && (
            <button style={{...styles.contextBtn, color: "#f38ba8", ...(hoveredContextIdx === 6 ? styles.contextBtnHover : {})}} onMouseEnter={() => setHoveredContextIdx(6)} onClick={() => { onClearPassword(contextMenu.server.ip); setContextMenu(null); }}>✕ Clear Saved Password</button>
          )}
        </div>
      )}
    </div>
  );
}