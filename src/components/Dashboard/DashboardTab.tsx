import { styles } from "../../styles/theme";
import { NewsItem, LauncherState } from "../../types";

interface DashboardTabProps {
  newsItems: NewsItem[];
  isFetchingNews: boolean;
  launcherState: LauncherState;
  gameStatus: string;
  isProcessing: boolean;
  isPlaying: boolean;
  progressPercent: number;
  currentFile: string;
  onDownloadBaseGame: () => void;
  onInstallEngine: () => void;
  onPlay: () => void;
  onNavigateSettings: () => void;
}

export default function DashboardTab({
  newsItems,
  isFetchingNews,
  launcherState,
  gameStatus,
  isProcessing,
  isPlaying,
  progressPercent,
  currentFile,
  onDownloadBaseGame,
  onInstallEngine,
  onPlay,
  onNavigateSettings
}: DashboardTabProps) {

  // Moved from App.tsx - handles dynamic button states
  const renderActionPanel = () => {
    let buttonText = "LOADING...";
    let buttonAction = () => {};
    let statusColor = "#f38ba8"; 
    
    if (launcherState === 'MISSING_BASE') {
      buttonText = "DOWNLOAD BASE GAME";
      buttonAction = onDownloadBaseGame;
      statusColor = "#f9e2af"; 
    } else if (launcherState === 'MISSING_ENGINE') {
      buttonText = "INSTALL ENGINE";
      buttonAction = onInstallEngine;
      statusColor = "#f9e2af"; 
    } else if (launcherState === 'UPDATE_ENGINE') {
      buttonText = "UPDATE ENGINE";
      buttonAction = onInstallEngine;
      statusColor = "#f9e2af"; 
    } else if (launcherState === 'READY') {
      buttonText = isPlaying ? "PLAYING..." : "PLAY";
      buttonAction = onPlay;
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
          <button style={styles.secondaryActionButton} onClick={onNavigateSettings}>
            Or locate existing installation →
          </button>
        )}

        <p style={styles.actionSubtext}>
          {launcherState === 'READY' ? "All systems operational." : "Action required to play."}
        </p>
      </div>
    );
  };

  return (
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
      
      {/* Render the Action Panel on the right side */}
      {renderActionPanel()}
    </div>
  );
}