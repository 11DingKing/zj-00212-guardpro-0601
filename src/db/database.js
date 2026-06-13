const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dbDir = path.join(__dirname, "..", "..", "data");
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, "guardpro.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

function initDatabase() {
  const createTables = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS specialists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        gender TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        id_card TEXT NOT NULL UNIQUE,
        address TEXT,
        employee_no TEXT UNIQUE,
        hire_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        training_certified INTEGER NOT NULL DEFAULT 0,
        first_aid_certified INTEGER NOT NULL DEFAULT 0,
        training_expiry_date TEXT,
        first_aid_expiry_date TEXT,
        photo_url TEXT,
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE IF NOT EXISTS certifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        specialist_id INTEGER NOT NULL,
        cert_type TEXT NOT NULL,
        cert_no TEXT,
        issue_date TEXT NOT NULL,
        expiry_date TEXT,
        issuer TEXT,
        file_url TEXT,
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (specialist_id) REFERENCES specialists(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS routes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        route_name TEXT NOT NULL,
        route_code TEXT NOT NULL UNIQUE,
        start_point TEXT NOT NULL,
        end_point TEXT NOT NULL,
        estimated_minutes INTEGER,
        status TEXT NOT NULL DEFAULT 'active',
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE IF NOT EXISTS stops (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        route_id INTEGER NOT NULL,
        stop_name TEXT NOT NULL,
        stop_order INTEGER NOT NULL,
        address TEXT,
        morning_arrival_time TEXT,
        evening_arrival_time TEXT,
        student_count INTEGER DEFAULT 0,
        FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        schedule_date TEXT NOT NULL,
        shift_type TEXT NOT NULL,
        route_id INTEGER NOT NULL,
        specialist_id INTEGER NOT NULL,
        vehicle_no TEXT,
        driver_name TEXT,
        driver_phone TEXT,
        status TEXT NOT NULL DEFAULT 'scheduled',
        actual_start_time TEXT,
        actual_end_time TEXT,
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (route_id) REFERENCES routes(id),
        FOREIGN KEY (specialist_id) REFERENCES specialists(id)
      );

      CREATE TABLE IF NOT EXISTS trip_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        schedule_id INTEGER NOT NULL,
        stop_id INTEGER,
        stop_name TEXT NOT NULL,
        stop_order INTEGER,
        trip_direction TEXT NOT NULL,
        record_time TEXT NOT NULL,
        boarded_count INTEGER DEFAULT 0 CHECK (boarded_count >= 0),
        alighted_count INTEGER DEFAULT 0 CHECK (alighted_count >= 0),
        on_board_count INTEGER DEFAULT 0 CHECK (on_board_count >= 0),
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
        FOREIGN KEY (stop_id) REFERENCES stops(id)
      );

      CREATE TABLE IF NOT EXISTS incidents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        schedule_id INTEGER NOT NULL,
        specialist_id INTEGER NOT NULL,
        incident_type TEXT NOT NULL,
        incident_level TEXT NOT NULL DEFAULT 'normal',
        incident_time TEXT NOT NULL,
        location TEXT,
        student_name TEXT,
        description TEXT NOT NULL,
        handling_measures TEXT,
        status TEXT NOT NULL DEFAULT 'reported',
        photos TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (schedule_id) REFERENCES schedules(id),
        FOREIGN KEY (specialist_id) REFERENCES specialists(id)
      );

      CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        gender TEXT,
        school TEXT NOT NULL,
        grade TEXT,
        class TEXT,
        student_no TEXT UNIQUE,
        route_id INTEGER NOT NULL,
        morning_pickup_stop_id INTEGER NOT NULL,
        evening_dropoff_stop_id INTEGER NOT NULL,
        parent_name TEXT NOT NULL,
        parent_phone TEXT NOT NULL,
        emergency_contact TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (route_id) REFERENCES routes(id),
        FOREIGN KEY (morning_pickup_stop_id) REFERENCES stops(id),
        FOREIGN KEY (evening_dropoff_stop_id) REFERENCES stops(id)
      );

      CREATE TABLE IF NOT EXISTS attendance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        schedule_id INTEGER NOT NULL,
        student_id INTEGER NOT NULL,
        trip_direction TEXT NOT NULL,
        stop_id INTEGER,
        status TEXT NOT NULL DEFAULT 'pending',
        record_time TEXT,
        remark TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (stop_id) REFERENCES stops(id),
        UNIQUE(schedule_id, student_id, trip_direction)
      );
    `);

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_schedules_date ON schedules(schedule_date);
      CREATE INDEX IF NOT EXISTS idx_schedules_specialist ON schedules(specialist_id, schedule_date);
      CREATE INDEX IF NOT EXISTS idx_certifications_specialist ON certifications(specialist_id);
      CREATE INDEX IF NOT EXISTS idx_incidents_specialist ON incidents(specialist_id);
      CREATE INDEX IF NOT EXISTS idx_incidents_time ON incidents(incident_time);
      CREATE INDEX IF NOT EXISTS idx_trip_records_schedule ON trip_records(schedule_id);
      CREATE INDEX IF NOT EXISTS idx_students_route ON students(route_id);
      CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);
      CREATE INDEX IF NOT EXISTS idx_attendance_schedule ON attendance_records(schedule_id);
      CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_records(student_id);
      CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance_records(student_id, created_at);
    `);
  });

  createTables();
  console.log("数据库初始化完成");
}

initDatabase();

module.exports = db;
