DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE trends (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, channel TEXT NOT NULL DEFAULT '', views TEXT NOT NULL DEFAULT '', published_at TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', thumbnail_key TEXT, score INTEGER NOT NULL DEFAULT 0, why TEXT NOT NULL DEFAULT '', adapted_idea TEXT NOT NULL DEFAULT '', keyword TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'nova', fetched_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE ideas (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'nova', source_url TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE lives (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, scheduled_at TEXT NOT NULL DEFAULT '', topics TEXT NOT NULL DEFAULT '', checklist TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'planejada', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE uploads (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '', privacy TEXT NOT NULL DEFAULT 'privado', scheduled_at TEXT NOT NULL DEFAULT '', file_note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'aguardando_confirmacao', result_url TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE engagement (id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL, video_title TEXT NOT NULL DEFAULT '', draft TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE requests (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'recebido', progress TEXT NOT NULL DEFAULT '', result TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE channel_state (id INTEGER PRIMARY KEY CHECK (id=1), metrics TEXT NOT NULL DEFAULT '', videos TEXT NOT NULL DEFAULT '[]', updated_at INTEGER);
--> statement-breakpoint
CREATE TABLE seo_results (id INTEGER PRIMARY KEY AUTOINCREMENT, input_title TEXT NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL);
