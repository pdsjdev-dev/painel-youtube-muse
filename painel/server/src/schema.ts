import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
const ts = (n: string) => integer(n, { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());
export const settings = sqliteTable("settings", { key: text("key").primaryKey(), value: text("value").notNull() });
export const trends = sqliteTable("trends", {
  id: integer("id").primaryKey({ autoIncrement: true }), title: text("title").notNull(),
  channel: text("channel").notNull().default(""), views: text("views").notNull().default(""),
  publishedAt: text("published_at").notNull().default(""), url: text("url").notNull().default(""),
  thumbnailKey: text("thumbnail_key"), score: integer("score").notNull().default(0),
  why: text("why").notNull().default(""), adaptedIdea: text("adapted_idea").notNull().default(""),
  keyword: text("keyword").notNull().default(""), source: text("source").notNull().default(""),
  state: text("state").notNull().default("nova"), fetchedAt: ts("fetched_at"),
});
export const ideas = sqliteTable("ideas", {
  id: integer("id").primaryKey({ autoIncrement: true }), title: text("title").notNull(),
  notes: text("notes").notNull().default(""), status: text("status").notNull().default("nova"),
  sourceUrl: text("source_url").notNull().default(""), createdAt: ts("created_at"),
});
export const lives = sqliteTable("lives", {
  id: integer("id").primaryKey({ autoIncrement: true }), title: text("title").notNull(),
  scheduledAt: text("scheduled_at").notNull().default(""), topics: text("topics").notNull().default(""),
  checklist: text("checklist").notNull().default("[]"), status: text("status").notNull().default("planejada"),
  createdAt: ts("created_at"),
});
export const uploads = sqliteTable("uploads", {
  id: integer("id").primaryKey({ autoIncrement: true }), title: text("title").notNull(),
  description: text("description").notNull().default(""), tags: text("tags").notNull().default(""),
  privacy: text("privacy").notNull().default("privado"), scheduledAt: text("scheduled_at").notNull().default(""),
  fileNote: text("file_note").notNull().default(""), status: text("status").notNull().default("aguardando_confirmacao"),
  resultUrl: text("result_url").notNull().default(""), createdAt: ts("created_at"),
});
export const engagement = sqliteTable("engagement", {
  id: integer("id").primaryKey({ autoIncrement: true }), author: text("author").notNull().default(""),
  comment: text("comment").notNull(), videoTitle: text("video_title").notNull().default(""),
  draft: text("draft").notNull().default(""), status: text("status").notNull().default("pendente"),
  // ID do comentário de topo no YouTube: é ele que garante que a resposta
  // aprovada vai ao comentário certo. Vazio = adicionado manualmente.
  youtubeCommentId: text("youtube_comment_id").notNull().default(""),
  createdAt: ts("created_at"),
});
export const requests = sqliteTable("requests", {
  id: integer("id").primaryKey({ autoIncrement: true }), type: text("type").notNull(),
  payload: text("payload").notNull().default(""), status: text("status").notNull().default("recebido"),
  progress: text("progress").notNull().default(""), result: text("result").notNull().default(""),
  createdAt: ts("created_at"), updatedAt: ts("updated_at"),
});
export const channelState = sqliteTable("channel_state", {
  id: integer("id").primaryKey(), metrics: text("metrics").notNull().default(""),
  videos: text("videos").notNull().default("[]"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});
export const seoResults = sqliteTable("seo_results", {
  id: integer("id").primaryKey({ autoIncrement: true }), inputTitle: text("input_title").notNull(),
  result: text("result").notNull(), createdAt: ts("created_at"),
});
/**
 * Transcrição de vídeo de terceiro (legenda via yt-dlp ou whisper local)
 * + análise de estrutura + roteiro recriado e adaptado ao canal.
 * A transcrição completa fica aqui; o getState manda só preview/roteiro
 * para o polling não carregar texto gigante a cada poucos segundos.
 */
export const transcriptions = sqliteTable("transcriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  videoId: text("video_id").notNull().default(""),
  url: text("url").notNull().default(""),
  title: text("title").notNull().default(""),
  channel: text("channel").notNull().default(""),
  source: text("source").notNull().default(""),
  transcript: text("transcript").notNull().default(""),
  analysis: text("analysis").notNull().default(""),
  recreatedScript: text("recreated_script").notNull().default(""),
  scriptTitle: text("script_title").notNull().default(""),
  ideaId: integer("idea_id"),
  createdAt: ts("created_at"), updatedAt: ts("updated_at"),
});
/** Biblioteca de SEOs testadas e guardadas pelo usuário para copiar na publicação. */
export const seoSaved = sqliteTable("seo_saved", {
  id: integer("id").primaryKey({ autoIncrement: true }), keyword: text("keyword").notNull().default(""),
  title: text("title").notNull(), description: text("description").notNull().default(""),
  tags: text("tags").notNull().default(""), score: integer("score").notNull().default(0),
  createdAt: ts("created_at"), updatedAt: ts("updated_at"),
});
