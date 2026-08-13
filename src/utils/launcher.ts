import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath } from '@tauri-apps/plugin-opener';
import { 
  GameServer, 
  LaunchSettings, 
  ServerCategory, 
  ServerStatusData, 
  ProgressPayload,
  MapMetadata
} from "../types";

// --- Server Browser API ---
export const fetchServers = async (mode: ServerCategory, favoriteIps: string[] | null): Promise<GameServer[]> => {
  return await invoke("fetch_servers", { mode, favoriteIps });
};

export const fetchServerStatus = async (ip: string): Promise<ServerStatusData> => {
  return await invoke("fetch_server_status", { ip });
};

// --- Boot & Verification API ---
export const findDefaultInstall = async (): Promise<string | null> => {
  return await invoke("find_default_install");
};

export const verifyEtFolder = async (path: string): Promise<boolean> => {
  return await invoke("verify_et_folder", { path });
};

export const checkEteExists = async (installDir: string): Promise<boolean> => {
  return await invoke("check_ete_exists", { installDir });
};

export const checkEngineUpdate = async (installDir: string, engineExists: boolean): Promise<any> => {
  return await invoke("check_engine_update", { installDir, engineExists });
};

// --- Installation & File Operations API ---
export const downloadAndVerify = async (url: string, path: string, fileName: string, expectedHash: string | null = null): Promise<void> => {
  return await invoke("download_and_verify", { url, path, fileName, expectedHash });
};

export const extractExe = async (exePath: string, destDir: string): Promise<void> => {
  return await invoke("extract_exe", { exePath, destDir });
};

export const copyPaks = async (sourceDir: string, destDir: string): Promise<void> => {
  return await invoke("copy_paks", { sourceDir, destDir });
};

export const extractZip = async (zipPath: string, destDir: string): Promise<void> => {
  return await invoke("extract_zip", { zipPath, destDir });
};

export const writeEngineVersion = async (installDir: string, version: string): Promise<void> => {
  return await invoke("write_engine_version", { installDir, version });
};

// --- Game Launching API ---
export const launchGameCommand = async (
  installDir: string, 
  connectIp: string | null, 
  password: string | null, 
  spectator: boolean | null, 
  settings: LaunchSettings
): Promise<void> => {
  return await invoke("launch_game", { 
    installDir, 
    connectIp, 
    password,
    spectator,
    resolution: settings.resolution,
    fullscreen: settings.fullscreen,
    hunkMegs: settings.hunkMegs,
    devMode: settings.devMode,
    renderer: settings.renderer
  });
};

export const getMapPreview = async (installDir: string, mapName: string): Promise<string | null> => {
  return await invoke("fetch_map_preview", { installDir, mapName });
};

// Add this function at the bottom of the file
export const buildMapIndex = async (installDir: string): Promise<Record<string, MapMetadata>> => {
  return await invoke("build_map_index", { installDir });
};

// --- OS Interactions (Dialogs & Opener) ---
export const selectInstallDirectory = async (defaultPath: string): Promise<string | null> => {
  const selectedPath = await open({
    directory: true, 
    multiple: false, 
    title: "Select your existing Wolfenstein: Enemy Territory folder", 
    defaultPath 
  });
  return typeof selectedPath === 'string' ? selectedPath : null;
};

export const openLocalFolder = async (path: string): Promise<void> => {
  return await openPath(path);
};

// --- Event Listeners ---
export const setupDownloadListener = async (callback: (payload: ProgressPayload) => void): Promise<UnlistenFn> => {
  return await listen<ProgressPayload>("download-progress", (event) => {
    callback(event.payload);
  });
};