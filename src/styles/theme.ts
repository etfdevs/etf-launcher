import { CSSProperties } from "react";

// Helper type to strongly type your stylesheet
type StylesDictionary = { [key: string]: CSSProperties };

export const styles: StylesDictionary = {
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
  detailsCardExpanded: { backgroundColor: "#181825", border: "1px solid #313244", borderRadius: "12px", padding: "2rem", width: "850px", boxShadow: "0 10px 40px rgba(0,0,0,0.6)", display: "flex", flexDirection: "column", gap: "1.5rem", maxHeight: "90vh" },
  detailsScrollableBody: { flex: 1, overflowY: "auto", overflowX: "hidden", paddingRight: "0.5rem", marginTop: "1rem", marginBottom: "1rem", display: "flex", flexDirection: "column", gap: "1rem" },
  detailsHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #313244", paddingBottom: "1rem", marginBottom: "0.5rem" },
  detailsHeaderLeft: { display: "flex", flexDirection: "column", gap: "0.25rem" },
  detailsHeaderRight: { display: "flex", gap: "0.75rem", alignItems: "center" },
  mapBannerContainer: { width: "50%", margin: "0 auto", aspectRatio: "4 / 1", backgroundColor: "#11111b", borderRadius: "8px", border: "1px solid #313244", overflow: "hidden", marginBottom: "1rem", display: "flex", justifyContent: "center", alignItems: "center", flexShrink: 0, minHeight: 0 },
  mapBannerImage: { width: "100%", height: "100%", objectFit: "cover" },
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