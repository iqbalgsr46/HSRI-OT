use crate::models::{AppDatabase, DayEntry, Profile, Settings};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

/// Seeds the database with sample Desember 2026 attendance & overtime data
/// matching the PT HSRI Excel sheet layout ("Rekap Support").
pub fn create_default_db() -> AppDatabase {
    let mut entries = BTreeMap::new();

    // Exact 21 weekday shifts (x1) for Nov 26 - Dec 25, 2026:
    // 20 days x 4 jam OT Biasa (pulang 21:00), plus Dec 16 = 5 jam (pulang 22:00) -> 85 jam!
    let weekday_dates = [
        ("2026-11-26", 4.0, "21:00"),
        ("2026-11-27", 4.0, "21:00"),
        ("2026-11-30", 4.0, "21:00"),
        ("2026-12-01", 4.0, "21:00"),
        ("2026-12-02", 4.0, "21:00"),
        ("2026-12-03", 4.0, "21:00"),
        ("2026-12-04", 4.0, "21:00"),
        ("2026-12-07", 4.0, "21:00"),
        ("2026-12-08", 4.0, "21:00"),
        ("2026-12-09", 4.0, "21:00"),
        ("2026-12-10", 4.0, "21:00"),
        ("2026-12-11", 4.0, "21:00"),
        ("2026-12-14", 4.0, "21:00"),
        ("2026-12-15", 4.0, "21:00"),
        ("2026-12-16", 5.0, "22:00"),
        ("2026-12-17", 4.0, "21:00"),
        ("2026-12-18", 4.0, "21:00"),
        ("2026-12-21", 4.0, "21:00"),
        ("2026-12-22", 4.0, "21:00"),
        ("2026-12-23", 4.0, "21:00"),
        ("2026-12-24", 4.0, "21:00"),
    ];

    for (date, ot, pulang) in weekday_dates {
        entries.insert(
            date.to_string(),
            DayEntry {
                date: date.to_string(),
                shift_code: Some("x1".to_string()),
                sabtu_shift: None,
                jam_masuk: Some("07:30".to_string()),
                jam_pulang: Some(pulang.to_string()),
                ot_biasa: ot,
                ot_libur: 0.0,
                manual_override: false,
                note: String::new(),
            },
        );
    }

    // Saturday Dec 12, 2026 -> 10 jam OT Libur (07:30 - 18:30 minus 60 mnt istirahat = 10 jam)
    entries.insert(
        "2026-12-12".to_string(),
        DayEntry {
            date: "2026-12-12".to_string(),
            shift_code: None,
            sabtu_shift: None,
            jam_masuk: Some("07:30".to_string()),
            jam_pulang: Some("18:30".to_string()),
            ot_biasa: 0.0,
            ot_libur: 10.0,
            manual_override: false,
            note: "Lembur Sabtu (data awal Excel Des 2026)".to_string(),
        },
    );

    AppDatabase {
        version: 1,
        profile: Profile::default(),
        settings: Settings::default(),
        custom_holidays: Vec::new(),
        entries,
    }
}

pub fn db_file_path(data_dir: &Path) -> PathBuf {
    data_dir.join("absensi_hsri_db.json")
}

pub fn load_db(data_dir: &Path) -> AppDatabase {
    let path = db_file_path(data_dir);
    if path.exists() {
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(db) = serde_json::from_str::<AppDatabase>(&raw) {
                return db;
            }
        }
    }
    let seeded = create_default_db();
    let _ = save_db(data_dir, &seeded);
    seeded
}

/// Atomic pure-Rust JSON persistence (write temp file -> rename).
pub fn save_db(data_dir: &Path, db: &AppDatabase) -> Result<(), String> {
    fs::create_dir_all(data_dir).map_err(|e| format!("Gagal membuat folder data: {e}"))?;
    let target = db_file_path(data_dir);
    let tmp = data_dir.join("absensi_hsri_db.json.tmp");
    let content =
        serde_json::to_string_pretty(db).map_err(|e| format!("Gagal serialisasi data: {e}"))?;
    fs::write(&tmp, content).map_err(|e| format!("Gagal menulis file sementara: {e}"))?;
    if target.exists() {
        let _ = fs::remove_file(&target);
    }
    fs::rename(&tmp, &target).map_err(|e| format!("Gagal menyimpan database: {e}"))?;
    Ok(())
}
