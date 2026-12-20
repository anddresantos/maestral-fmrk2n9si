// maestral - app de desktop
// Esconde o terminal no Windows; no macOS nao tem efeito.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o maestral");
}
