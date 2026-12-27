CREATE TABLE thumb_poses (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  blob_key text NOT NULL,
  content_type text NOT NULL DEFAULT 'image/jpeg',
  label text NOT NULL DEFAULT '',
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE idea_thumb_poses (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  idea_id integer NOT NULL,
  pose_id integer NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX idea_thumb_poses_unique ON idea_thumb_poses (idea_id, pose_id);
--> statement-breakpoint
CREATE TABLE thumbnails (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  idea_id integer NOT NULL,
  slot integer NOT NULL,
  version integer NOT NULL DEFAULT 1,
  blob_key text NOT NULL,
  content_type text NOT NULL DEFAULT 'image/jpeg',
  title_used text NOT NULL DEFAULT '',
  thumb_text text NOT NULL DEFAULT '',
  accent text NOT NULL DEFAULT '',
  feedback text NOT NULL DEFAULT '',
  favorite integer NOT NULL DEFAULT 0,
  request_id integer,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX thumbnails_idea_slot ON thumbnails (idea_id, slot, version);
--> statement-breakpoint
CREATE TABLE thumb_references (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  idea_id integer NOT NULL,
  blob_key text NOT NULL,
  content_type text NOT NULL DEFAULT 'image/jpeg',
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX thumb_references_idea ON thumb_references (idea_id);
