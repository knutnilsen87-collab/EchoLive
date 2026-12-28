export interface Migration {
  version: number;
  name: string;
  sql: string;
}

// Each migration runs exactly once inside a transaction. Never edit a shipped migration;
// add a new one instead.
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial library, sets, sessions',
    sql: `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE watched_folders (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  watch INTEGER NOT NULL DEFAULT 0,
  added_at TEXT NOT NULL,
  last_scan_at TEXT
);

CREATE TABLE productions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE tracks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL DEFAULT '',
  bpm REAL,
  bpm_source TEXT NOT NULL DEFAULT 'unknown',
  bpm_confidence REAL,
  musical_key TEXT,
  key_source TEXT NOT NULL DEFAULT 'unknown',
  key_confidence REAL,
  duration_sec REAL NOT NULL DEFAULT 0,
  energy REAL,
  energy_source TEXT NOT NULL DEFAULT 'unknown',
  rating INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  dj_ready INTEGER NOT NULL DEFAULT 0,
  is_own_production INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  production_id TEXT REFERENCES productions(id) ON DELETE SET NULL,
  version_label TEXT,
  version_role TEXT NOT NULL DEFAULT 'none',
  heard INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  last_played_at TEXT,
  date_added TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  analysis_state TEXT NOT NULL DEFAULT 'pending',
  analysis_error TEXT,
  peak_db REAL,
  rms_db REAL,
  audio_start_sec REAL,
  audio_end_sec REAL,
  first_beat_sec REAL,
  manual_fields TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX idx_tracks_production ON tracks(production_id);
CREATE INDEX idx_tracks_demo ON tracks(is_demo);

CREATE TABLE audio_files (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL UNIQUE REFERENCES tracks(id) ON DELETE CASCADE,
  path TEXT NOT NULL UNIQUE,
  root_id TEXT REFERENCES watched_folders(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  format TEXT NOT NULL,
  codec TEXT,
  size_bytes INTEGER NOT NULL,
  mtime_ms REAL NOT NULL,
  sample_rate INTEGER,
  bit_depth INTEGER,
  channels INTEGER,
  bitrate REAL,
  hash TEXT,
  has_artwork INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  playable INTEGER NOT NULL DEFAULT 1,
  last_seen_at TEXT
);
CREATE INDEX idx_files_hash ON audio_files(hash);
CREATE INDEX idx_files_root ON audio_files(root_id);

CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
CREATE TABLE track_tags (
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (track_id, tag_id)
);

CREATE TABLE analysis_results (
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  value_json TEXT NOT NULL,
  source TEXT NOT NULL,
  method TEXT NOT NULL,
  analysis_version TEXT NOT NULL,
  confidence REAL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (track_id, field)
);

CREATE TABLE waveforms (
  track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
  points_per_second REAL NOT NULL,
  duration_sec REAL NOT NULL,
  peaks BLOB NOT NULL,
  rms BLOB NOT NULL,
  lows BLOB NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE beatgrids (
  track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
  first_beat_sec REAL NOT NULL,
  bpm REAL NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE cue_points (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  slot INTEGER,
  position_sec REAL NOT NULL,
  length_sec REAL,
  label TEXT NOT NULL DEFAULT '',
  color TEXT,
  source TEXT NOT NULL DEFAULT 'manual'
);
CREATE INDEX idx_cues_track ON cue_points(track_id);

CREATE TABLE playlists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES playlists(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  rules_json TEXT,
  sort_index INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE playlist_tracks (
  playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (playlist_id, position)
);
CREATE INDEX idx_playlist_tracks_track ON playlist_tracks(track_id);

CREATE TABLE sets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  current_version_id TEXT
);

CREATE TABLE set_versions (
  id TEXT PRIMARY KEY,
  set_id TEXT NOT NULL REFERENCES sets(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  params_json TEXT,
  estimated_sec REAL NOT NULL DEFAULT 0,
  UNIQUE (set_id, version_no)
);

-- Set items reference a specific track (= specific audio file version). Approved sets keep
-- their selected version even when a new master appears.
CREATE TABLE set_items (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES set_versions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE RESTRICT,
  locked INTEGER NOT NULL DEFAULT 0,
  mandatory INTEGER NOT NULL DEFAULT 0,
  role TEXT,
  start_sec REAL NOT NULL DEFAULT 0,
  end_sec REAL,
  explanation TEXT NOT NULL DEFAULT '',
  transition_json TEXT
);
CREATE INDEX idx_set_items_version ON set_items(version_id);
CREATE INDEX idx_set_items_track ON set_items(track_id);

CREATE TABLE approved_connections (
  from_track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  to_track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  transition_json TEXT NOT NULL,
  approved_at TEXT NOT NULL,
  PRIMARY KEY (from_track_id, to_track_id)
);

CREATE TABLE live_sessions (
  id TEXT PRIMARY KEY,
  set_version_id TEXT REFERENCES set_versions(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  mode TEXT NOT NULL DEFAULT 'manual'
);

CREATE TABLE session_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  t TEXT NOT NULL,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE user_preferences (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);

CREATE TABLE export_history (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  report_json TEXT NOT NULL
);

CREATE TABLE import_errors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`
  },
  {
    version: 2,
    name: 'genre guessed from sound',
    // genre_checked holds the model version that last listened to the track, also when it recognised nothing.
    sql: `
ALTER TABLE tracks ADD COLUMN genre_source TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE tracks ADD COLUMN genre_confidence REAL;
ALTER TABLE tracks ADD COLUMN genre_alternative TEXT;
ALTER TABLE tracks ADD COLUMN genre_checked TEXT;
UPDATE tracks SET genre_source = CASE WHEN manual_fields LIKE '%"genre"%' THEN 'manual' ELSE 'imported' END WHERE trim(genre) != '';
`
  }
];
