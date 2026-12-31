pub mod ai;
pub mod commands;
pub mod excel;
pub mod models;
pub mod period;
pub mod store;

use commands::AppState;
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."));
            let export_dir = data_dir.join("exports");
            let db = store::load_db(&data_dir);

            // Ensure current and seeded December 2026 Excel files are always ready right away
            let today = chrono::Local::now().date_naive();
            let (cy, cm) = period::period_for_date(today, db.settings.cutoff_day);
            let _ = excel::generate_excel_to_dir(&db, cy, cm, &export_dir, true);
            if (cy, cm) != (2026, 12) {
                let _ = excel::generate_excel_to_dir(&db, 2026, 12, &export_dir, true);
            }

            app.manage(AppState {
                db: Mutex::new(db),
                data_dir,
                export_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_period_view,
            commands::preview_ot_from_checkout,
            commands::save_day_entry,
            commands::delete_day_entry,
            commands::quick_fill_missing_workdays,
            commands::update_profile_and_settings,
            commands::export_excel_now,
            commands::get_excel_base64,
            commands::reset_to_seed_data,
            commands::ai_chat,
            commands::ai_daily_insight,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
