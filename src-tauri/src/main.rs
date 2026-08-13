#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod maps;

use std::fs::File;
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;

use futures_util::StreamExt;
use reqwest;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::Emitter; // Required for window.emit() in Tauri v2
use walkdir::WalkDir;
use zip::ZipArchive;

use std::collections::{HashMap, HashSet};
//use std::net::SocketAddr;
use std::time::Duration;
use tokio::net::UdpSocket;
use tokio::time::timeout;

// --- Structs ---

#[derive(Clone, Serialize)]
struct ProgressPayload {
    file_name: String,
    downloaded: u64,
    total: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ManifestFile {
    pub path: String,
    pub url: String,
    pub sha256: Option<String>,
    pub extract: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Manifest {
    pub version: String,
    pub engine_repo: String,
    pub files: Vec<ManifestFile>,
}

#[derive(Deserialize)]
struct GithubRelease {
    published_at: String,
}

#[derive(Serialize)]
struct VersionCheck {
    has_update: bool,
    is_custom_build: bool,
    local_version: String,
    remote_version: String,
}

#[derive(Serialize)]
pub struct GameServer {
    ip: String,
    name: String,
    players: u32,
    #[serde(rename = "maxPlayers")]
    max_players: u32,
    humans: u32,
    map: String,
    ping: u32,
    #[serde(rename = "gameIndex")]
    game_index: String, // Store as string so the frontend can display/map it
    #[serde(rename = "isPassworded")]
    is_passworded: bool,
    #[serde(rename = "isPure")]
    is_pure: bool,
    #[serde(rename = "hasBots")]
    has_bots: bool,
}

// --- Commands ---

#[tauri::command]
async fn fetch_servers(mode: String, favorite_ips: Option<Vec<String>>) -> Result<Vec<GameServer>, String> {
    let ping_socket = UdpSocket::bind("0.0.0.0:0").await.map_err(|e| e.to_string())?;
    let getinfo_packet = b"\xff\xff\xff\xffgetinfo";

    let mut send_times = HashMap::new();
    let batch_start = tokio::time::Instant::now(); // Fallback timestamp for LAN

    // --- PHASE 1: Send 'getinfo' packets based on the selected mode ---
    if mode == "LAN" {
        // Enable UDP Broadcasting for local network discovery
        ping_socket.set_broadcast(true).map_err(|e| e.to_string())?;
        
        // Broadcast to the standard ET port range
        for port in 27960..=27963 {
            let _ = ping_socket.send_to(getinfo_packet, format!("255.255.255.255:{}", port)).await;
        }
    } else {
        let mut target_ips = HashSet::new();

        if mode == "INTERNET" {
            let getservers_packet = b"\xff\xff\xff\xffgetservers 84 empty full";
            let master_socket = UdpSocket::bind("0.0.0.0:0").await.map_err(|e| e.to_string())?;
            let master_servers = ["etmaster.idsoftware.com:27950", "master.etlegacy.com:27950"];
            
            for master in master_servers {
                if let Ok(_) = master_socket.send_to(getservers_packet, master).await {
                    let mut buf = [0u8; 8192];
                    if let Ok(Ok((size, _))) = timeout(Duration::from_millis(1500), master_socket.recv_from(&mut buf)).await {
                        let response = &buf[..size];
                        if response.starts_with(b"\xff\xff\xff\xffgetserversResponse") {
                            let mut i = 22;
                            while i + 6 <= size {
                                if response[i] == b'\\' { i += 1; continue; }
                                if response[i] == b'E' && response[i+1] == b'O' && response[i+2] == b'F' { break; }
                                let ip = format!("{}.{}.{}.{}", response[i], response[i+1], response[i+2], response[i+3]);
                                let port = u16::from_be_bytes([response[i+4], response[i+5]]);
                                target_ips.insert(format!("{}:{}", ip, port));
                                i += 6;
                            }
                        }
                    }
                }
            }
        } else if mode == "FAVORITES" {
            // Only target the IPs passed from React localStorage
            if let Some(ips) = favorite_ips {
                for ip in ips {
                    target_ips.insert(ip);
                }
            }
        }

        // Blast the 'getinfo' packet to our collected targets and record the time
        for addr_str in target_ips {
            let sent_at = tokio::time::Instant::now();
            if let Ok(_) = ping_socket.send_to(getinfo_packet, &addr_str).await {
                // Only record the time if the socket successfully sent the packet
                send_times.insert(addr_str, sent_at);
            }
        }
    }

    // --- PHASE 2: Listen for responses (Same logic for all modes) ---
    let mut servers = Vec::new();
    let end_time = tokio::time::Instant::now() + Duration::from_secs(2);
    let mut buf = [0u8; 2048];

    while tokio::time::Instant::now() < end_time {
        let time_left = end_time - tokio::time::Instant::now();
        if let Ok(Ok((size, addr))) = timeout(time_left, ping_socket.recv_from(&mut buf)).await {
            let recv_time = tokio::time::Instant::now();
            let addr_str = addr.to_string();
            let response = &buf[..size];
            
            // NEW: Calculate ping. If it's a LAN broadcast reply, it won't be in send_times, 
            // so we calculate duration since the generic batch_start instead.
            let ping = if let Some(sent_at) = send_times.get(&addr_str) {
                recv_time.duration_since(*sent_at).as_millis() as u32
            } else {
                recv_time.duration_since(batch_start).as_millis() as u32
            };

            if response.starts_with(b"\xff\xff\xff\xffinfoResponse\n\\") {
                let info_str = String::from_utf8_lossy(&response[19..]).to_string();
                let parts: Vec<&str> = info_str.split('\\').collect();
                
                let mut kv = HashMap::new();
                for chunk in parts.chunks(2) {
                    if chunk.len() == 2 { kv.insert(chunk[0].to_lowercase(), chunk[1]); }
                }

                // Strict Game Filter
                if kv.get("game").unwrap_or(&"") != &"etf" { continue; }

                // Strict ETF version filter (does not pass 2.0 sniff test like sns)
                if kv.get("weaprestrict").unwrap_or(&"0").parse::<i32>().unwrap_or(0) < 20 { continue; }

                let raw_name = kv.get("hostname").unwrap_or(&"Unnamed Server").to_string();
                let clean_name = raw_name.replace(r"\^[0-9a-zA-Z]", ""); 

                let is_pw = kv.get("needpass").unwrap_or(&"0") == &"1";
                let is_puresv = kv.get("pure").unwrap_or(&"0") == &"1";
                let map = kv.get("mapname").unwrap_or(&"unknown").to_string();
                let players: u32 = kv.get("clients").unwrap_or(&"0").parse().unwrap_or(0);
                let max_players: u32 = kv.get("sv_maxclients").unwrap_or(&"0").parse().unwrap_or(0);
                let humans: u32 = kv.get("humans").unwrap_or(&"0").parse().unwrap_or(0);
                let game_index = kv.get("g_antilag").unwrap_or(&"0").to_string();
                let bot_count: u32 = kv.get("omnibot_playing").unwrap_or(&"0").parse().unwrap_or(0);

                servers.push(GameServer {
                    ip: addr.to_string(),
                    name: clean_name,
                    players,
                    max_players,
                    humans,
                    map,
                    ping,
                    game_index,
                    is_passworded: is_pw,
                    is_pure: is_puresv,
                    has_bots: bot_count > 0,
                });
            }
        } else {
            break; 
        }
    }

    Ok(servers)
}

#[derive(Serialize)]
pub struct Player {
    score: i32,
    ping: u32,
    name: String,
}

#[derive(Serialize)]
pub struct ServerStatus {
    cvars: std::collections::HashMap<String, String>,
    players: Vec<Player>,
}

// Helper to strip Quake 3 color codes (^1, ^2, etc.) from strings
fn strip_q3_colors(s: &str) -> String {
    let mut result = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '^' {
            if let Some(&next_c) = chars.peek() {
                // ET color codes are usually 0-9, a-z, A-Z
                if next_c.is_ascii_alphanumeric() {
                    chars.next(); // Skip the color char
                    continue;
                }
            }
        }
        result.push(c);
    }
    result
}

#[tauri::command]
async fn fetch_server_status(ip: String) -> Result<ServerStatus, String> {
    let socket = tokio::net::UdpSocket::bind("0.0.0.0:0").await.map_err(|e| e.to_string())?;
    let packet = b"\xff\xff\xff\xffgetstatus";
    
    socket.send_to(packet, &ip).await.map_err(|e| e.to_string())?;

    let mut buf = [0u8; 8192]; // getstatus can return a lot of data if the server is full
    if let Ok(Ok((size, _))) = tokio::time::timeout(std::time::Duration::from_secs(2), socket.recv_from(&mut buf)).await {
        let response = &buf[..size];
        
        if response.starts_with(b"\xff\xff\xff\xffstatusResponse\n") {
            let payload = String::from_utf8_lossy(&response[19..]).to_string();
            let mut lines = payload.split('\n');

            // 1. Parse CVARs (first line)
            let mut cvars = std::collections::HashMap::new();
            if let Some(cvar_line) = lines.next() {
                let cvar_str = cvar_line.trim_start_matches('\\');
                let parts: Vec<&str> = cvar_str.split('\\').collect();
                for chunk in parts.chunks(2) {
                    if chunk.len() == 2 {
                        cvars.insert(chunk[0].to_lowercase(), strip_q3_colors(chunk[1]));
                    }
                }
            }

            // 2. Parse Players (remaining lines)
            let mut players = Vec::new();
            for line in lines {
                let line = line.trim();
                if line.is_empty() { continue; }
                
                // Format: score ping "name"
                let parts: Vec<&str> = line.splitn(3, ' ').collect();
                if parts.len() == 3 {
                    let score: i32 = parts[0].parse().unwrap_or(0);
                    let ping: u32 = parts[1].parse().unwrap_or(999);
                    let raw_name = parts[2].trim_matches('"');
                    
                    players.push(Player {
                        score,
                        ping,
                        name: strip_q3_colors(raw_name),
                    });
                }
            }

            return Ok(ServerStatus { cvars, players });
        }
    }
    
    Err("Failed to get status response or timed out.".into())
}

#[tauri::command]
async fn download_and_verify(
    window: tauri::Window,
    url: String,
    path: String,
    file_name: String,
    expected_hash: Option<String>,
) -> Result<String, String> {
    if let Some(parent) = PathBuf::from(&path).parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let response = reqwest::get(&url).await.map_err(|e| e.to_string())?;
    let total_size = response.content_length().unwrap_or(0);

    let mut file = File::create(&path).map_err(|e| e.to_string())?;
    let mut downloaded: u64 = 0;
    let mut hasher = Sha256::new();
    let mut stream = response.bytes_stream();

    while let Some(chunk_result) = stream.next().await {
        let chunk = chunk_result.map_err(|e| e.to_string())?;

        file.write_all(&chunk).map_err(|e| e.to_string())?;
        hasher.update(&chunk);

        downloaded += chunk.len() as u64;

        window
            .emit(
                "download-progress",
                ProgressPayload {
                    file_name: file_name.clone(),
                    downloaded,
                    total: total_size,
                },
            )
            .map_err(|e| e.to_string())?;
    }

    if let Some(expected) = expected_hash {
        let hash = format!("{:x}", hasher.finalize());
        if hash != expected {
            return Err("Hash mismatch! File might be corrupted.".into());
        }
    }

    Ok("Success".into())
}

#[tauri::command]
fn find_default_install() -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::*;
        use winreg::RegKey;

        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);

        // 1. Steam Check (App ID 1873030)
        let steam_paths = [
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Steam App 1873030",
            "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Steam App 1873030",
        ];
        
        for path in steam_paths {
            if let Ok(subkey) = hklm.open_subkey_with_flags(path, KEY_READ) {
                if let Ok(install_loc) = subkey.get_value::<String, _>("InstallLocation") {
                    return Some(install_loc);
                }
            }
        }

        // 2. GOG Registry Check (Product ID 1126166849)
        let gog_paths = [
            "SOFTWARE\\GOG.com\\Games\\1126166849",
            "SOFTWARE\\WOW6432Node\\GOG.com\\Games\\1126166849",
        ];
        
        for path in gog_paths {
            if let Ok(subkey) = hklm.open_subkey_with_flags(path, KEY_READ) {
                // GOG stores the installation path in a value named "path"
                if let Ok(install_loc) = subkey.get_value::<String, _>("path") {
                    return Some(install_loc);
                }
            }
        }

        // 3. Legacy Activision Check
        let legacy_paths = [
            "SOFTWARE\\Activision\\Wolfenstein - Enemy Territory",
            "SOFTWARE\\WOW6432Node\\Activision\\Wolfenstein - Enemy Territory",
        ];
        
        for path in legacy_paths {
            if let Ok(subkey) = hklm.open_subkey_with_flags(path, KEY_READ) {
                // Legacy ET uses "InstallPath" instead of "InstallLocation"
                if let Ok(install_loc) = subkey.get_value::<String, _>("InstallPath") {
                    return Some(install_loc);
                }
            }
        }

        // 4. Absolute Fallbacks (if registry keys were deleted but files exist)
        let fallback_paths = [
            "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Wolfenstein Enemy Territory",
            "C:\\GOG Games\\Wolfenstein Enemy Territory",
            "C:\\Program Files (x86)\\Wolfenstein - Enemy Territory",
        ];
        
        for path in fallback_paths {
            if std::path::Path::new(path).exists() {
                return Some(path.to_string());
            }
        }
    }

    None
}

#[tauri::command]
async fn extract_exe(exe_path: String, dest_dir: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        std::fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;

        let status = Command::new(&exe_path)
            .arg("/x")
            .arg(&dest_dir)
            .status()
            .map_err(|e| format!("Failed to run extractor: {}", e))?;

        if status.success() {
            Ok(format!("Extracted to {}", dest_dir))
        } else {
            Err("Extractor exited with an error code".into())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn copy_paks(source_dir: String, dest_dir: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        std::fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;

        let mut found_count = 0;
        let paks_needed = ["pak0.pk3", "pak1.pk3", "pak2.pk3"];

        for entry in WalkDir::new(&source_dir).into_iter().filter_map(|e| e.ok()) {
            let file_name = entry.file_name().to_string_lossy().to_lowercase();

            if paks_needed.contains(&file_name.as_str()) {
                let target_path = PathBuf::from(&dest_dir).join(&file_name);
                std::fs::copy(entry.path(), &target_path).map_err(|e| e.to_string())?;
                found_count += 1;
            }
        }

        if found_count > 0 {
            Ok(format!("Successfully copied {} pak files.", found_count))
        } else {
            Err("Could not find pak0.pk3, pak1.pk3, or pak2.pk3 in the source directory.".into())
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn extract_zip(zip_path: String, dest_dir: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let file = File::open(&zip_path).map_err(|e| format!("Failed to open zip: {}", e))?;
        let mut archive = ZipArchive::new(file).map_err(|e| format!("Failed to read zip: {}", e))?;

        let target = PathBuf::from(&dest_dir);
        archive.extract(&target).map_err(|e| format!("Extraction failed: {}", e))?;

        Ok(format!("Successfully extracted to {}", dest_dir))
    })
    .await
    .map_err(|e| format!("Task panicked: {}", e))?
}

#[tauri::command]
async fn fetch_manifest(url: String) -> Result<Manifest, String> {
    let manifest = reqwest::get(&url)
        .await
        .map_err(|e| format!("Failed to fetch manifest: {}", e))?
        .json::<Manifest>()
        .await
        .map_err(|e| format!("Failed to parse JSON: {}", e))?;
    Ok(manifest)
}

#[tauri::command]
fn verify_et_folder(path: String) -> bool {
    let dir = PathBuf::from(&path);
    dir.join("etmain").join("pak0.pk3").exists()
        && dir.join("etmain").join("pak1.pk3").exists()
        && dir.join("etmain").join("pak2.pk3").exists()
}
#[tauri::command]
fn check_ete_exists(install_dir: String) -> bool {
    let dir = PathBuf::from(&install_dir);
    dir.join("ete.x64.exe").exists()
        || dir.join("ete.exe").exists()
}

#[tauri::command]
async fn check_engine_update(install_dir: String, engine_exists: bool) -> Result<VersionCheck, String> {
    let client = reqwest::Client::builder()
        .user_agent("ETF-Launcher")
        .build()
        .map_err(|e| e.to_string())?;

    let url = "https://api.github.com/repos/etfdevs/ETe/releases/latest";
    let response = client.get(url).send().await.map_err(|e| format!("Network error: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("GitHub API returned: {}", response.status()));
    }

    let release: GithubRelease = response.json().await.map_err(|e| format!("JSON parse error: {}", e))?;
    let remote_date = release.published_at;

    let version_file = PathBuf::from(&install_dir).join(".ete_version");
    let local_date = std::fs::read_to_string(version_file).unwrap_or_else(|_| "unknown".to_string());

    let is_custom_build = engine_exists && local_date == "unknown";
    let has_update = !is_custom_build && local_date != remote_date;

    Ok(VersionCheck {
        has_update,
        is_custom_build,
        local_version: local_date,
        remote_version: remote_date,
    })
}

#[tauri::command]
fn write_engine_version(install_dir: String, version: String) -> Result<(), String> {
    let version_file = PathBuf::from(&install_dir).join(".ete_version");
    std::fs::write(version_file, version).map_err(|e| e.to_string())
}

#[tauri::command]
async fn launch_game(
    install_dir: String, 
    connect_ip: Option<String>, 
    password: Option<String>,
    spectator: Option<bool>,
    resolution: Option<String>,
    fullscreen: Option<bool>,
    hunk_megs: Option<u32>,
    dev_mode: Option<bool>,
    renderer: Option<String>
) -> Result<String, String> {
    let dir = PathBuf::from(&install_dir);

    let exe_path = if dir.join("ete.x64.exe").exists() {
        dir.join("ete.x64.exe")
    } else if dir.join("ete.exe").exists() {
        dir.join("ete.exe")
    } else {
        return Err("ETe executable not found. Please install the engine.".into());
    };

    let mut cmd = tokio::process::Command::new(exe_path);
    cmd.current_dir(&install_dir);
    
    // Base Mod Argument
    cmd.args(["+set", "fs_game", "etf"]);

    // --- NEW: Graphics API ---
    if let Some(rndr) = renderer {
        if !rndr.is_empty() {
            cmd.args(["+set", "cl_renderer", &rndr]);
        }
    }

    // --- NEW: Advanced Launch Arguments ---
    
    // Developer Mode
    if let Some(true) = dev_mode {
        cmd.args(["+set", "developer", "1", "+set", "logfile", "2"]);
    }

    // Memory Allocation (Default to 512MB if not specified, which prevents ETF texture crashes)
    let megs = hunk_megs.unwrap_or(512);
    cmd.args(["+set", "com_hunkmegs", &megs.to_string()]);

    // Fullscreen Toggle
    if let Some(fs) = fullscreen {
        cmd.args(["+set", "r_fullscreen", if fs { "1" } else { "0" }]);
    }

    // Resolution Settings
    if let Some(res) = resolution {
        if res == "Native" {
            // Modern Source Port Native Desktop Resolution
            cmd.args([
                "+set", "r_mode", "-2",
                "+set", "r_modeFullscreen", "-2"
            ]);
        } else if res != "Default" && res.contains('x') {
            // Specific Custom Resolution
            let parts: Vec<&str> = res.split('x').collect();
            if parts.len() == 2 {
                cmd.args([
                    "+set", "r_mode", "-1",
                    "+set", "r_modeFullscreen", "", // Blank this out so it falls back to r_mode -1
                    "+set", "r_customwidth", parts[0],
                    "+set", "r_customheight", parts[1]
                ]);
            }
        }
    }

    // Set Password if provided
    if let Some(pw) = password {
        if !pw.is_empty() {
            cmd.args(["+set", "password", &pw]);
        }
    }

    // Connect to Server if provided
    if let Some(ip) = connect_ip {
        if !ip.is_empty() {
            cmd.args(["+connect", &ip]);
        }
    }

     if let Some(true) = spectator {
        cmd.args(["+team", "s"]);
    }

    // Spawn the process and capture the child handle
    let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn process: {}", e))?;

    // Now we can properly .await the exit without freezing Tauri
    child.wait().await.map_err(|e| format!("Process crashed or lost: {}", e))?;

    Ok("Game Exited".into())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            fetch_servers,
            fetch_server_status,
            download_and_verify,
            find_default_install,
            extract_exe,
            copy_paks,
            extract_zip,
            fetch_manifest,
            verify_et_folder,
            check_ete_exists,
            check_engine_update,
            write_engine_version,
            launch_game,
            maps::fetch_map_preview,
            maps::build_map_index,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
