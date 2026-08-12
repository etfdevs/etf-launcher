// src-tauri/src/maps.rs

use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;
use base64::{Engine as _, engine::general_purpose::STANDARD};
use zip::ZipArchive;
use image::ImageOutputFormat;
use serde::Serialize;
use std::collections::HashMap;
use regex::Regex;

#[tauri::command]
pub fn fetch_map_preview(install_dir: String, map_name: String) -> Result<Option<String>, String> {
    let mod_folders = ["etf", "etmain"];
    let extensions = ["jpg", "png", "tga"];
    let map_name_lower = map_name.to_lowercase();
    
    let target_files: Vec<String> = extensions.iter()
        .map(|ext| format!("levelshots/{}.{}", map_name_lower, ext))
        .collect();
        
    let fallback_file = "menu/art/unknownmap_sm.jpg".to_string();

    let find_image = |targets: &[String]| -> Option<String> {
        for folder in mod_folders.iter() {
            let path = Path::new(&install_dir).join(folder);
            if !path.exists() { continue; }
            
            if let Ok(entries) = std::fs::read_dir(path) {
                // 1. Collect all .pk3 files
                let mut pk3_files: Vec<_> = entries
                    .flatten()
                    .map(|e| e.path())
                    .filter(|p| p.extension().map_or(false, |ext| ext == "pk3"))
                    .collect();
                
                // 2. Sort alphabetically (pak0, pak1, pak2)
                pk3_files.sort();
                
                // 3. Reverse the list (pak2, pak1, pak0) so we search overrides first!
                pk3_files.reverse();

                // 4. Iterate through the correctly ordered files
                for file_path in pk3_files {
                    if let Ok(file) = File::open(&file_path) {
                        if let Ok(mut archive) = ZipArchive::new(file) {
                            for target_name in targets {
                                if let Ok(mut zipped_file) = archive.by_name(target_name) {
                                    let mut buffer = Vec::new();
                                    
                                    if zipped_file.read_to_end(&mut buffer).is_ok() {
                                        if target_name.ends_with(".tga") {
                                            if let Ok(img) = image::load_from_memory_with_format(&buffer, image::ImageFormat::Tga) {
                                                let mut png_buffer = Cursor::new(Vec::new());
                                                if img.write_to(&mut png_buffer, ImageOutputFormat::Png).is_ok() {
                                                    let b64 = STANDARD.encode(png_buffer.into_inner());
                                                    return Some(format!("data:image/png;base64,{}", b64));
                                                }
                                            }
                                        } else {
                                            let mime_type = if target_name.ends_with(".jpg") { "image/jpeg" } else { "image/png" };
                                            let b64 = STANDARD.encode(&buffer);
                                            return Some(format!("data:{};base64,{}", mime_type, b64));
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        None
    };

    if let Some(b64) = find_image(&target_files) { return Ok(Some(b64)); }
    if let Some(b64) = find_image(&[fallback_file]) { return Ok(Some(b64)); }

    Ok(None)
}

#[derive(Serialize, Clone)]
pub struct MapMetadata {
    pub default_name: String,
    pub modes: HashMap<String, String>, // Maps the gameindex (e.g., "1") to its specific longname
}

#[tauri::command]
pub fn build_map_index(install_dir: String) -> Result<HashMap<String, MapMetadata>, String> {
    let mut map_index: HashMap<String, MapMetadata> = HashMap::new();
    let mod_folders = ["etmain", "etf"];
    
    // Regex to clean color tags like ^1 or ^3
    let color_tag_regex = Regex::new(r"\^[0-9a-zA-Z]").unwrap();

    for folder in mod_folders.iter() {
        let path = Path::new(&install_dir).join(folder);
        if !path.exists() { continue; }
        
        if let Ok(entries) = std::fs::read_dir(path) {
            // 1. Collect all .pk3 paths into a vector
            let mut pk3_files: Vec<_> = entries
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.extension().map_or(false, |ext| ext == "pk3"))
                .collect();
            
            // 2. Sort them alphabetically so pak5 is processed after pak0
            pk3_files.sort();

            // 3. Iterate through the sorted files
            for file_path in pk3_files {
                if let Ok(file) = File::open(&file_path) {
                    if let Ok(mut archive) = ZipArchive::new(file) {
                        
                        for i in 0..archive.len() {
                            if let Ok(mut zipped_file) = archive.by_index(i) {
                                let file_name = zipped_file.name().to_string();
                                
                                if file_name.ends_with(".mapinfo") {
                                    let mut content = String::new();
                                    if zipped_file.read_to_string(&mut content).is_ok() {
                                        
                                        let clean_content = color_tag_regex.replace_all(&content, "");
                                        let map_id = Path::new(&file_name).file_stem().unwrap_or_default().to_string_lossy().to_lowercase();
                                        
                                        let mut metadata = MapMetadata {
                                            default_name: map_id.clone(),
                                            modes: HashMap::new(),
                                        };

                                        let mut depth = 0;
                                        let mut current_mode_index = String::new();

                                        for line in clean_content.lines() {
                                            // Strip out comments and whitespace
                                            let mut clean_line = line.split("//").next().unwrap_or("").trim();
                                            if clean_line.is_empty() { continue; }

                                            // Clean quotes and semicolons for value extraction
                                            let extract_val = |s: &str| -> String {
                                                let parts: Vec<&str> = s.split_whitespace().collect();
                                                if parts.len() > 1 {
                                                    parts[1..].join(" ").replace(['"', ';'], "")
                                                } else {
                                                    String::new()
                                                }
                                            };

                                            // Evaluate the line BEFORE changing depth
                                            if depth == 1 {
                                                // We are at the root level (e.g., longname "Sample")
                                                if clean_line.starts_with("longname") {
                                                    metadata.default_name = extract_val(clean_line);
                                                } 
                                                // Detect a new gameindex block (e.g., gameindexDef 1 {)
                                                else if clean_line.starts_with("gameindexDef") {
                                                    let parts: Vec<&str> = clean_line.split_whitespace().collect();
                                                    if parts.len() >= 2 {
                                                        current_mode_index = parts[1].to_string();
                                                    }
                                                }
                                            } else if depth == 2 && !current_mode_index.is_empty() {
                                                // We are inside a gameindexDef block
                                                if clean_line.starts_with("longname") {
                                                    let mode_name = extract_val(clean_line);
                                                    metadata.modes.insert(current_mode_index.clone(), mode_name);
                                                }
                                            }

                                            // Adjust depth at the END of the loop iteration
                                            if clean_line.contains('{') { 
                                                depth += 1; 
                                            }
                                            if clean_line.contains('}') {
                                                depth -= 1;
                                                if depth == 1 { current_mode_index.clear(); } // Clear the tracker when exiting the mode block
                                            }
                                        }
                                        
                                        map_index.insert(map_id, metadata);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    
    Ok(map_index)
}
