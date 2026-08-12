// src-tauri/src/maps.rs

use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;
use base64::{Engine as _, engine::general_purpose::STANDARD};
use zip::ZipArchive;
use image::ImageOutputFormat;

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
                for entry in entries.flatten() {
                    if entry.path().extension().map_or(false, |e| e == "pk3") {
                        if let Ok(file) = File::open(entry.path()) {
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
        }
        None
    };

    if let Some(b64) = find_image(&target_files) { return Ok(Some(b64)); }
    if let Some(b64) = find_image(&[fallback_file]) { return Ok(Some(b64)); }

    Ok(None)
}
