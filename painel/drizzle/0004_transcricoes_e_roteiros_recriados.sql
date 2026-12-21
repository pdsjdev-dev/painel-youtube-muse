CREATE TABLE transcriptions (
  id integer PRIMARY KEY AUTOINCREMENT,
  video_id text NOT NULL DEFAULT '',
  url text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  channel text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT '',
  transcript text NOT NULL DEFAULT '',
  analysis text NOT NULL DEFAULT '',
  recreated_script text NOT NULL DEFAULT '',
  script_title text NOT NULL DEFAULT '',
  idea_id integer,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
