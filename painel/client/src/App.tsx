import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import {
Flame, LayoutGrid, Radio, BarChart3, Upload, SearchCheck, MessagesSquare, PlugZap,
Play, Eye, Bookmark, X, Rocket, Sparkles, RefreshCw, Trash2, Plus, Check, Clock,
ExternalLink, ShieldCheck, CircleAlert, LoaderCircle, Copy, BookmarkPlus, FolderOpen,
History, ChevronDown, PanelRightClose, PanelRightOpen, FileText,
ImagePlus, Star, Download, Maximize2, ThumbsUp, MessageCircle, Share2, UserPlus, Percent,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Trend = State["trends"][number];

/**
 * Estado local que sobrevive a qualquer atualização de dados em segundo
 * plano — e até a um recarregamento da página pelo app: o valor fica no
 * sessionStorage e é restaurado na abertura. Um refresh de dados nunca
 * sobrescreve o que o usuário está digitando ou editou e ainda não salvou.
 */
const DRAFT_PREFIX = "yt-painel:";
function hasDraft(key: string): boolean {
  try { return sessionStorage.getItem(DRAFT_PREFIX + key) != null; } catch { return false; }
}
function useDraftState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_PREFIX + key);
      if (raw != null) return JSON.parse(raw) as T;
    } catch { /* sem storage: segue só em memória */ }
    return initial;
  });
  const set = useCallback((v: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      try { sessionStorage.setItem(DRAFT_PREFIX + key, JSON.stringify(next)); } catch { /* idem */ }
      return next;
    });
  }, [key]);
  const clear = useCallback(() => {
    try { sessionStorage.removeItem(DRAFT_PREFIX + key); } catch { /* idem */ }
  }, [key]);
  return [value, set, clear] as const;
}

/** Preferência de layout lembrada entre aberturas (localStorage). */
function useLocalState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(DRAFT_PREFIX + key);
      if (raw != null) return JSON.parse(raw) as T;
    } catch { /* sem storage: segue só em memória */ }
    return initial;
  });
  const set = useCallback((v: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(DRAFT_PREFIX + key, JSON.stringify(next)); } catch { /* idem */ }
      return next;
    });
  }, [key]);
  return [value, set] as const;
}

type Toast = { id: number; text: string; kind: "info" | "done" | "error"; leaving?: boolean };

function isEditable(el: EventTarget | null): el is HTMLElement {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
    || (el instanceof HTMLElement && el.isContentEditable);
}
/** Usuário digitando agora num campo com texto: a atualização espera uma pausa. */
function isActivelyTyping(lastKeystroke: number): boolean {
  if (Date.now() - lastKeystroke > 2500) return false;
  const el = document.activeElement;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value.length > 0;
  if (el instanceof HTMLElement && el.isContentEditable) return (el.textContent ?? "").length > 0;
  return false;
}

function loadScrollMap(): Record<string, number> {
  try {
    const raw = sessionStorage.getItem(DRAFT_PREFIX + "scroll");
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch { /* idem */ }
  return {};
}
function persistScrollMap(map: Record<string, number>) {
  try { sessionStorage.setItem(DRAFT_PREFIX + "scroll", JSON.stringify(map)); } catch { /* idem */ }
}

const TABS = [
  { id: "ideias", label: "Ideias", shortLabel: "Ideias", icon: Flame },
  { id: "quadro", label: "Quadro", shortLabel: "Quadro", icon: LayoutGrid },
  { id: "lives", label: "Lives", shortLabel: "Lives", icon: Radio },
  { id: "painel", label: "Painel", shortLabel: "Painel", icon: BarChart3 },
  { id: "upload", label: "Upload", shortLabel: "Upload", icon: Upload },
  { id: "seo", label: "SEO", shortLabel: "SEO", icon: SearchCheck },
  { id: "engajamento", label: "Engajamento", shortLabel: "Engajar", icon: MessagesSquare },
  { id: "conexoes", label: "Conexões", shortLabel: "Conexão", icon: PlugZap },
] as const;
type TabId = (typeof TABS)[number]["id"];

// V2.0 (linguagem da Central de conteúdo): containers brancos sólidos,
// cantos bem arredondados, sombra leve, ação principal preta em pílula e
// secundárias brancas/cinza claro. Sem glass/blur: além do visual calmo,
// dezenas de superfícies com blur repintando juntas eram parte da
// piscação a cada execução em segundo plano.
const inputCls = "w-full rounded-2xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-[15px] font-medium text-[var(--text)] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[var(--dim)] focus:border-[#110E11] focus:ring-4 focus:ring-black/10";
const btnCls = "inline-flex items-center gap-1.5 rounded-full bg-[#110E11] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-[background-color,opacity] duration-200 hover:bg-zinc-800 disabled:opacity-50";
const ghostCls = "inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3.5 py-2 text-sm font-semibold text-[#3D3742] transition-[background-color,opacity] duration-200 hover:bg-[#F7F8F7] disabled:opacity-50";
const chipBtnCls = "inline-flex items-center gap-1.5 rounded-full bg-[#F0F3F2] px-3 py-1.5 text-xs font-semibold text-[#3D3742] transition-[background-color,opacity] duration-200 hover:bg-[#E3E6E5] disabled:opacity-50";
const cardCls = "[contain:layout_style] rounded-3xl bg-white p-4 text-[var(--text)] shadow-sm";

function fmtDate(s: string) {
  if (!s) return "";
  // Data só-dia (YYYY-MM-DD) é o dia gravado, sem conversão de fuso —
  // new Date("2026-12-19") é meia-noite UTC e voltaria um dia no Brasil.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? new Date(`${s.trim()}T00:00:00`) : new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtDateTime(s: string) {
  if (!s) return "";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Extrai o ID do vídeo de URLs watch?v=, shorts/, live/, embed/ e youtu.be/. */
function youtubeId(url: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
  return m?.[1] ?? null;
}

/**
 * Shorts fora das sugestões: só vídeos longos no grid "Novas para
 * avaliar". Critério (mesmo do servidor): URL /shorts/ ou duração
 * conhecida de até 180s (Shorts vão até 3 min). A linha continua no
 * banco — Short salvo pode ficar no accordion "Salvas / histórico",
 * mas nunca volta ao grid nem entra no contador de novas.
 */
function isShortTrend(t: Trend): boolean {
  if (/youtube(?:-nocookie)?\.com\/shorts\//i.test(t.url)) return true;
  return t.durationSeconds != null && t.durationSeconds > 0 && t.durationSeconds <= 180;
}

/** Duração do vídeo para o card: 14:22 ou 2:33:49. */
function fmtVideoDuration(seconds: number | null): string {
  if (seconds == null || seconds <= 0) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Merge silencioso do estado novo no atual: linha que só mudou de URL de
 * imagem (thumbnailUrl/imageUrl) mantém o objeto anterior — mesma
 * referência, mesma URL exibida, nenhum card re-renderiza nem imagem
 * recarrega por causa de um polling. O structural sharing do React Query
 * já reaproveita o que é idêntico; isto cobre a troca de URL, que
 * quebrava a identidade de tendências/poses/thumbs de uma vez.
 * Se nada mudou de verdade, devolve o próprio estado anterior e o
 * polling vira um no-op visual completo.
 */
function rowEqualExceptImageUrl<T extends Record<string, unknown>>(a: T, b: T): boolean {
  const keys = Object.keys(b);
  if (keys.length !== Object.keys(a).length) return false;
  for (const k of keys) {
    if (k === "thumbnailUrl" || k === "imageUrl") continue;
    if (a[k] !== b[k]) return false;
  }
  return true;
}
function mergeRows<T extends { id: number }>(prev: T[], next: T[]): T[] {
  if (prev.length !== next.length) {
    // Tamanho mudou: ainda reaproveita as linhas iguais por id.
    const byId = new Map(prev.map((r) => [r.id, r]));
    let changed = true;
    const merged = next.map((row) => {
      const old = byId.get(row.id);
      return old && rowEqualExceptImageUrl(old as Record<string, unknown>, row as Record<string, unknown>) ? old : row;
    });
    changed = merged.some((r, i) => r !== next[i]);
    return changed ? merged : next;
  }
  let allSame = true;
  const merged = next.map((row, i) => {
    const old = prev[i];
    if (old && old.id === row.id && rowEqualExceptImageUrl(old as Record<string, unknown>, row as Record<string, unknown>)) return old;
    allSame = false;
    return row;
  });
  return allSame ? prev : merged;
}
function mergeState(prev: State | undefined, next: State): State {
  if (!prev) return next;
  const trends = mergeRows(prev.trends, next.trends);
  const thumbPoses = mergeRows(prev.thumbPoses, next.thumbPoses);
  const thumbnails = mergeRows(prev.thumbnails, next.thumbnails);
  const thumbReferences = mergeRows(prev.thumbReferences, next.thumbReferences);
  // Vídeos do canal: JSON com thumbnailUrl dentro — se só a URL mudou,
  // mantém a string anterior (identidade da fatia do Painel preservada).
  let channel = next.channel;
  if (prev.channel.metrics === next.channel.metrics && prev.channel.updatedAt === next.channel.updatedAt
    && prev.channel.videos !== next.channel.videos) {
    try {
      const a = JSON.parse(prev.channel.videos) as Record<string, unknown>[];
      const b = JSON.parse(next.channel.videos) as Record<string, unknown>[];
      if (Array.isArray(a) && Array.isArray(b) && a.length === b.length
        && a.every((v, i) => { const w = b[i]; return !!w && rowEqualExceptImageUrl(v, w); })) {
        channel = prev.channel;
      }
    } catch { /* JSON inesperado: usa o novo */ }
  }
  // Com as linhas reaproveitadas, se o resto também não mudou o resultado
  // fica deep-equal ao anterior e o structural sharing do React Query
  // devolve a referência antiga: polling sem mudança = zero re-render.
  return { ...next, trends, thumbPoses, thumbnails, thumbReferences, channel };
}

/** Busca manual de tendências acompanhada pelo overlay (só a manual). */
type ManualTrendSearch = {
  requestId: number | null;
  startedAt: number;
  phase: "enviando" | "buscando" | "concluido" | "erro";
  error: string;
  minimized: boolean;
  leaving: boolean;
};

/**
 * Área 16:9 do vídeo: só a thumbnail guardada no painel, sem player
 * embutido (o vídeo não roda dentro do ambiente — decisão do usuário em
 * 2026-12-21). Clicar na thumbnail abre o vídeo no YouTube em nova aba.
 * A primeira thumbnail exibida fica: se um refresh devolver outra URL para
 * o mesmo vídeo, a imagem não troca nem recarrega — só muda se a atual
 * falhar ou se o vídeo do card mudar.
 */
const VideoThumb = memo(function VideoThumb({ title, url, thumbnailUrl, badge }: { title: string; url: string; thumbnailUrl?: string | null; badge?: ReactNode }) {
  const [failedThumbs, setFailedThumbs] = useState<string[]>([]);
  const id = youtubeId(url);
  const derivedThumb = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  const stableThumbRef = useRef<{ id: string | null; src: string | null }>({ id: null, src: null });
  if (stableThumbRef.current.id !== id) stableThumbRef.current = { id, src: null };
  const candidate = [thumbnailUrl, derivedThumb].find((x): x is string => !!x && !failedThumbs.includes(x)) ?? null;
  if (!stableThumbRef.current.src || failedThumbs.includes(stableThumbRef.current.src)) {
    stableThumbRef.current.src = candidate;
  }
  const thumb = stableThumbRef.current.src;
  const inner = (
    <>
      {thumb
        ? <img src={thumb} alt={`Thumbnail de ${title}`} className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" draggable={false} onError={() => setFailedThumbs((f) => [...f, thumb])} />
        : <div className="absolute inset-0 flex items-center justify-center text-[var(--dim)]"><Play size={40} /></div>}
      {url && (
        <>
          <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/15" />
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
            <Play size={12} fill="currentColor" /> Assistir no YouTube <ExternalLink size={12} />
          </span>
        </>
      )}
      {badge}
    </>
  );
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-[var(--surface2)]">
      {url
        ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Assistir ${title} no YouTube`} className="group absolute inset-0 block">{inner}</a>
        : inner}
    </div>
  );
});

/**
 * Imagem cuja URL não troca no meio da sessão: se um refresh devolver outra
 * URL para a mesma imagem (link novo), a exibida continua — sem recarregar
 * nem piscar. Só troca se a atual falhar (aí cai para a mais recente) ou se
 * a identidade da imagem mudar (outra pose/thumb no mesmo lugar).
 */
const StableImg = memo(function StableImg({ src, alt, className }: {
  src: string; alt: string; className: string;
}) {
  // Quem chama passa key=<identidade da imagem>: identidade nova remonta
  // com a URL nova; mesma identidade mantém a primeira URL da sessão.
  const [shown, setShown] = useState(src);
  return (
    <img src={shown} alt={alt} className={className} loading="lazy" decoding="async" draggable={false}
      onError={() => { if (src !== shown) setShown(src); }} />
  );
});

function Section({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">{title}</h2>
          {hint && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-3xl border border-dashed border-[#D8DDDB] bg-white p-6 text-center text-sm leading-relaxed text-[var(--dim)] shadow-sm">{children}</div>;
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    recebido: "Recebido", trabalhando: "Agente trabalhando", concluido: "Concluído",
    aguardando_confirmacao: "Aguardando sua confirmação", erro: "Erro",
    nova: "Nova", aprovada: "Aprovada", roteiro: "Roteiro", gravando: "Gravando", publicada: "Publicada",
    ideia: "Ideia", planejada: "Planejada", agendada: "Agendada", realizada: "Realizada",
    confirmado: "Confirmado — enviando", enviando: "Enviando", publicado: "Publicado", agendado: "Agendado",
    apagado: "Apagada", pendente: "Pendente", rascunho_pronto: "Rascunho pronto", aprovado: "Aprovado — enviando", respondido: "Respondido", ignorado: "Ignorado",
  };
  const hot = status === "aguardando_confirmacao";
  const good = ["concluido", "publicado", "respondido", "aprovada", "publicada"].includes(status);
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-[background-color,color] duration-300"
      style={{ background: hot ? "#FEF3C7" : good ? "#E2F3E8" : "#F0F3F2", color: hot ? "#92400E" : good ? "#1E7A45" : "#3D3742" }}>
      <span aria-hidden="true" className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        {status === "trabalhando" && <LoaderCircle size={12} className="animate-spin" />}
        {good && <Check size={12} />}
      </span>
      {map[status] ?? status}
    </span>
  );
}

/**
 * Overlay da busca manual de tendências. Componente isolado: o relógio de
 * segundos re-renderiza só este cartão, nunca a página atrás. O véu é
 * pointer-events-none de propósito — ele comunica "carregando" sem travar
 * digitação, scroll ou modal; minimizar devolve a tela inteira e
 * a conclusão chega pelo toast.
 */
const TrendSearchOverlay = memo(function TrendSearchOverlay({ search, progress, onMinimize, onClose }: {
  search: ManualTrendSearch; progress: string;
  onMinimize: () => void; onClose: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const working = search.phase === "enviando" || search.phase === "buscando";
  useEffect(() => {
    if (!working) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [working]);
  const elapsed = Math.max(0, Math.floor((now - search.startedAt) / 1000));
  const elapsedLabel = elapsed < 60 ? `há ${elapsed}s` : `há ${Math.floor(elapsed / 60)}min ${String(elapsed % 60).padStart(2, "0")}s`;
  const steps = [
    { label: "Pedido enviado ao agente", done: search.phase !== "enviando", current: search.phase === "enviando" },
    { label: "Buscando vídeos em alta no seu nicho", done: search.phase === "concluido", current: search.phase === "buscando" },
    { label: "Salvando os novos cards no grid", done: search.phase === "concluido", current: false },
  ];
  return (
    <div className="pointer-events-none fixed inset-0 z-[45] flex items-center justify-center bg-zinc-900/20 px-4 pb-safe pt-4"
      role="status" aria-live="polite"
      aria-label={search.phase === "concluido" ? "Busca de tendências concluída"
        : search.phase === "erro" ? "A busca de tendências não concluiu"
        : "Buscando tendências, aguarde"}>
      <div className={`w-full max-w-sm rounded-[28px] bg-white p-5 text-[var(--text)] shadow-xl ${search.leaving ? "overlay-leaving" : "overlay-enter"}`}>
        <div className="flex items-start gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${search.phase === "concluido" ? "bg-[#E2F3E8] text-[#1E7A45]" : search.phase === "erro" ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#F0F3F2] text-[#110E11]"}`}>
            {search.phase === "concluido"
              ? <Check size={22} />
              : search.phase === "erro"
                ? <CircleAlert size={22} />
                : <LoaderCircle size={22} className="animate-spin" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight tracking-tight">
              {search.phase === "concluido" ? "Tendências atualizadas"
                : search.phase === "erro" ? "A busca não concluiu"
                : "Buscando tendências…"}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-[var(--dim)]">
              {search.phase === "concluido" ? "Os novos vídeos já estão no grid de Ideias."
                : search.phase === "erro" ? "Nada foi apagado — o grid continua como estava."
                : `O agente está procurando os vídeos em alta ${elapsedLabel}.`}
            </p>
          </div>
        </div>

        {working && (
          <div aria-hidden="true" className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#F0F3F2]">
            <div className="overlay-bar-slide h-full w-1/3 rounded-full bg-[#110E11]" />
          </div>
        )}

        {search.phase !== "erro" ? (
          <ol className="mt-4 space-y-2">
            {steps.map((s) => (
              <li key={s.label} className={`flex items-center gap-2.5 text-sm ${s.done ? "font-bold text-[#3D3742]" : s.current ? "font-bold text-[var(--text)]" : "font-medium text-[var(--dim)]"}`}>
                <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${s.done ? "bg-[#E2F3E8] text-[#1E7A45]" : s.current ? "bg-[#110E11] text-white" : "bg-[#F0F3F2] text-zinc-400"}`}>
                  {s.done ? <Check size={12} /> : s.current ? <LoaderCircle size={12} className="animate-spin" /> : <Clock size={12} />}
                </span>
                {s.label}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-[#F7F8F7] px-3.5 py-2.5 text-sm leading-relaxed text-[#3D3742]">
            {search.error || "Motivo não registrado — veja o pedido em “Pedidos ao agente”."}
          </p>
        )}

        {working && progress && progress !== "Agente trabalhando…" && (
          <p className="mt-3 line-clamp-2 text-xs font-medium leading-snug text-[var(--dim)]">{progress}</p>
        )}

        <div className="pointer-events-auto mt-5 flex flex-wrap gap-2">
          {working ? (
            <button type="button" onClick={onMinimize}
              aria-label="Continuar usando o painel enquanto a busca roda em segundo plano"
              className={ghostCls}>
              Continuar usando o painel
            </button>
          ) : search.phase === "erro" ? (
            <button type="button" onClick={onClose} aria-label="Fechar o aviso da busca de tendências" className={btnCls}>
              Entendi, fechar
            </button>
          ) : null}
          {working && (
            <p className="w-full text-xs leading-snug text-[var(--dim)]">
              Pode continuar digitando, rolando e assistindo — nada aqui trava o painel.
              Quando terminar, este aviso some e um toast confirma.
            </p>
          )}
        </div>
      </div>
    </div>
  );
});

export function App() {
  const queryClient = useQueryClient();
  // Aba ativa persistente: nem um recarregamento da página te joga de volta
  // para a primeira aba.
  const [tab, setTab] = useDraftState<TabId>("tab", "ideias");
  const activeTab: TabId = TABS.some((t) => t.id === tab) ? tab : "ideias";
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismissToast = useCallback((id: number) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 260);
  }, []);
  const pushToast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.filter((x) => !x.leaving).slice(-2), { id, text, kind }]);
    window.setTimeout(() => dismissToast(id), 6000);
  }, [dismissToast]);
  // Avisos viram toast fixo: nada de banner empurrando o conteúdo e o scroll.
  const setNotice = useCallback((s: string) => {
    if (s) pushToast(s, s.startsWith("Erro") ? "error" : "info");
  }, [pushToast]);
  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["state"] });
  }, [queryClient]);

  // Busca MANUAL de tendências: overlay sobre a página até concluir, para
  // ficar claro quando terminou. Refresh automático/cron não passa por
  // aqui — continua silencioso, sem overlay e sem piscar.
  const [manualSearch, setManualSearch] = useState<ManualTrendSearch | null>(null);
  const manualSearchRef = useRef<ManualTrendSearch | null>(null);
  manualSearchRef.current = manualSearch;
  const manualTimersRef = useRef<number[]>([]);
  const clearManualTimers = useCallback(() => {
    for (const t of manualTimersRef.current) window.clearTimeout(t);
    manualTimersRef.current = [];
  }, []);
  const startManualSearch = useCallback(() => {
    clearManualTimers();
    setManualSearch({ requestId: null, startedAt: Date.now(), phase: "enviando", error: "", minimized: false, leaving: false });
  }, [clearManualTimers]);
  const attachManualSearch = useCallback((requestId: number) => {
    setManualSearch((m) => (m ? { ...m, requestId, phase: "buscando" } : m));
    invalidate();
  }, [invalidate]);
  const failManualSearch = useCallback((message: string) => {
    setManualSearch((m) => (m ? { ...m, phase: "erro", error: message } : m));
  }, []);
  const minimizeManualSearch = useCallback(() => {
    setManualSearch((m) => (m ? { ...m, minimized: true } : m));
  }, []);
  const closeManualSearch = useCallback(() => {
    clearManualTimers();
    setManualSearch(null);
  }, [clearManualTimers]);
  useEffect(() => clearManualTimers, [clearManualTimers]);

  // Atualização em segundo plano, silenciosa e incremental: busca o estado
  // novo e mescla no atual (structural sharing do React Query), sem remontar
  // a árvore, trocar de aba ou resetar formulários. Enquanto o usuário está
  // digitando num campo com texto, a aplicação espera uma pausa curta e
  // tenta de novo sozinha — o texto, o foco e o cursor ficam intactos.
  const lastKeystrokeRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  useEffect(() => {
    const mark = () => { lastKeystrokeRef.current = Date.now(); };
    window.addEventListener("keydown", mark, true);
    window.addEventListener("input", mark, true);
    return () => {
      window.removeEventListener("keydown", mark, true);
      window.removeEventListener("input", mark, true);
    };
  }, []);
  const state = useQuery({
    queryKey: ["state"],
    queryFn: async () => {
      const cached = queryClient.getQueryData<State>(["state"]);
      if (cached && isActivelyTyping(lastKeystrokeRef.current)) {
        if (retryTimerRef.current == null) {
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            invalidate();
          }, 3000);
        }
        return cached;
      }
      // Merge silencioso: só o que mudou de verdade troca de referência.
      return mergeState(cached, await api.getState({}));
    },
    // Polling só acelera enquanto há pedido do agente rodando. Roda mesmo
    // com a página oculta/sem foco: aplicar dados novos é inofensivo (nada
    // remonta, rascunhos e foco são preservados) e o painel já está
    // atualizado quando o usuário volta.
    refetchInterval: (query) =>
      query.state.data?.requests.some((r) => r.status === "recebido" || r.status === "trabalhando") ? 6000 : 30000,
    refetchIntervalInBackground: true,
    // NÃO refetch ao focar a janela: o SDK já desliga isso por padrão e
    // aqui estava ligado — cada volta ao painel disparava um getState
    // completo e uma repintura, mesmo sem nada ter mudado. O polling e a
    // invalidação do servidor (só em conclusão) cobrem a atualização.
    refetchOnWindowFocus: false,
    // Refetch nunca troca a tela por loading/vazio: o conteúdo atual fica
    // até o novo chegar, e só o que mudou é aplicado no lugar.
    placeholderData: keepPreviousData,
    structuralSharing: true,
    // Sem isto, cada polling re-renderizava o App inteiro duas vezes
    // (fetchStatus liga/desliga) mesmo com dados idênticos — repintura
    // da grade glass a cada execução. Só data/error/isPending acordam a UI.
    notifyOnChangeProps: ["data", "error", "isPending"],
  });
  const mut = useCallback(<T,>(fn: (a: T) => Promise<{ message?: string }>) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({
      mutationFn: fn,
      onSuccess: (r) => { if (r.message) setNotice(r.message); invalidate(); },
      onError: (e) => setNotice(`Erro: ${e instanceof Error ? e.message : String(e)}`),
    }), [invalidate, setNotice]);

  const data = state.data;

  // Posição de rolagem por aba, restaurada ao trocar e ao reabrir o painel.
  const [scrollMap] = useState(loadScrollMap);
  const tabRef = useRef(activeTab);
  tabRef.current = activeTab;
  const switchTab = useCallback((next: TabId) => {
    scrollMap[tabRef.current] = window.scrollY;
    persistScrollMap(scrollMap);
    if (isEditable(document.activeElement)) document.activeElement.blur();
    setTab(next);
    requestAnimationFrame(() => window.scrollTo(0, scrollMap[next] ?? 0));
  }, [scrollMap, setTab]);
  const goQuadro = useCallback(() => switchTab("quadro"), [switchTab]);
  const goConexoes = useCallback(() => switchTab("conexoes"), [switchTab]);
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        scrollMap[tabRef.current] = window.scrollY;
        persistScrollMap(scrollMap);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [scrollMap]);
  const restoredScrollRef = useRef(false);
  useEffect(() => {
    if (!data || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    const y = scrollMap[tabRef.current] ?? 0;
    if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
  }, [data, scrollMap]);

  // Âncora do campo focado: se dados novos mudarem a altura do conteúdo
  // acima dele, o scroll compensa para o campo ficar parado na tela; se o
  // campo for substituído, o foco (e a seleção) volta para o equivalente.
  const anchorRef = useRef<{ el: HTMLElement; top: number; key: string | null; selStart: number | null; selEnd: number | null } | null>(null);
  useEffect(() => {
    const captureSel = (el: HTMLElement) => {
      const a = anchorRef.current;
      if (!a || a.el !== el) return;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        a.selStart = el.selectionStart;
        a.selEnd = el.selectionEnd;
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      if (isEditable(e.target)) {
        anchorRef.current = { el: e.target, top: e.target.getBoundingClientRect().top, key: e.target.dataset.focusKey ?? null, selStart: null, selEnd: null };
        captureSel(e.target);
      }
    };
    const onScroll = () => {
      const a = anchorRef.current;
      if (a && a.el.isConnected && document.activeElement === a.el) a.top = a.el.getBoundingClientRect().top;
    };
    const onInput = (e: Event) => { if (isEditable(e.target)) captureSel(e.target); };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("input", onInput, true);
    document.addEventListener("keyup", onInput, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keyup", onInput, true);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  useLayoutEffect(() => {
    const a = anchorRef.current;
    if (!a) return;
    if (a.el.isConnected && document.activeElement === a.el) {
      const rect = a.el.getBoundingClientRect();
      if (rect.height === 0) return;
      const delta = rect.top - a.top;
      if (Math.abs(delta) > 1) window.scrollBy(0, delta);
      a.top = a.el.getBoundingClientRect().top;
    } else if (!a.el.isConnected && a.key && (document.activeElement === document.body || !document.activeElement)) {
      const el = document.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(a.key)}"]`);
      if (el) {
        el.focus({ preventScroll: true });
        if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && a.selStart != null) {
          try { el.setSelectionRange(a.selStart, a.selEnd ?? a.selStart); } catch { /* campo sem seleção */ }
        }
        anchorRef.current = { ...a, el, top: el.getBoundingClientRect().top };
      }
    }
  }, [data]);

  // Conclusão de pedido em segundo plano: toast discreto, sem roubar foco.
  // A busca manual de tendências tem confirmação própria (overlay + toast
  // específico), então o toast genérico dela é suprimido para não duplicar.
  const prevReqRef = useRef<Map<number, string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const prev = prevReqRef.current;
    if (prev) {
      for (const r of data.requests) {
        const before = prev.get(r.id);
        if (!before || before === r.status || (before !== "recebido" && before !== "trabalhando")) continue;
        if (manualSearchRef.current?.requestId === r.id) continue;
        if (r.status === "concluido") pushToast(`Pedido #${r.id} concluído — painel atualizado em segundo plano.`, "done");
        else if (r.status === "aguardando_confirmacao") pushToast(`Pedido #${r.id} aguardando sua confirmação.`);
        else if (r.status === "erro") pushToast(`Pedido #${r.id} falhou — veja em “Pedidos ao agente”.`, "error");
      }
    }
    prevReqRef.current = new Map(data.requests.map((r) => [r.id, r.status]));
  }, [data, pushToast]);

  // Overlay da busca manual acompanha o pedido até o fim: concluiu, mostra
  // o check por um instante, some com fade e confirma no toast. Erro fica
  // visível no overlay até fechar/minimizar (com toast também).
  useEffect(() => {
    const m = manualSearch;
    if (!m || m.requestId == null || !data || m.phase === "concluido" || m.phase === "erro") return;
    const req = data.requests.find((r) => r.id === m.requestId);
    if (!req) return;
    if (req.status === "concluido") {
      const freshCount = data.trends.filter((t) => t.state === "nova").length;
      // Minimizado pelo usuário: não volta para a tela — só o toast confirma.
      if (m.minimized) {
        setManualSearch(null);
        pushToast(freshCount > 0
          ? `Tendências atualizadas — ${freshCount} ${freshCount === 1 ? "vídeo novo" : "vídeos novos"} no grid de Ideias.`
          : "Busca de tendências concluída — nenhum vídeo novo fora do histórico desta vez.", "done");
        return;
      }
      setManualSearch({ ...m, phase: "concluido" });
      clearManualTimers();
      manualTimersRef.current = [
        window.setTimeout(() => {
          setManualSearch((cur) => (cur && cur.requestId === m.requestId ? { ...cur, leaving: true } : cur));
        }, 1500),
        window.setTimeout(() => {
          setManualSearch((cur) => (cur && cur.requestId === m.requestId ? null : cur));
          pushToast(freshCount > 0
            ? `Tendências atualizadas — ${freshCount} ${freshCount === 1 ? "vídeo novo" : "vídeos novos"} no grid. As salvas ficam em “Salvas / histórico”.`
            : "Busca concluída — nenhum vídeo novo fora do histórico desta vez.", "done");
        }, 1850),
      ];
    } else if (req.status === "erro" || req.status === "aguardando_confirmacao") {
      const message = req.result || req.progress || "A busca não concluiu. Veja o pedido na sidebar.";
      pushToast("A busca de tendências não concluiu — veja o motivo em “Pedidos ao agente”.", "error");
      if (m.minimized) { setManualSearch(null); return; }
      setManualSearch({ ...m, phase: "erro", error: message });
    }
  }, [data, manualSearch, pushToast, clearManualTimers]);

  const lastErrorRef = useRef("");
  useEffect(() => {
    if (state.error && data) {
      const msg = state.error instanceof Error ? state.error.message : String(state.error);
      if (msg !== lastErrorRef.current) {
        lastErrorRef.current = msg;
        pushToast("Não consegui atualizar agora — continuo tentando em segundo plano.", "error");
      }
    } else if (!state.error) {
      lastErrorRef.current = "";
    }
  }, [state.error, data, pushToast]);

  const activeReq = data?.requests.find((r) => r.status === "recebido" || r.status === "trabalhando");
  const lastActiveTypeRef = useRef("");
  if (activeReq) lastActiveTypeRef.current = activeReq.type;
  const pendingConfirm = (data?.uploads.filter((u) => u.status === "aguardando_confirmacao").length ?? 0)
    + (data?.engagement.filter((e) => e.status === "rascunho_pronto").length ?? 0);
  const lastPendingRef = useRef(0);
  if (pendingConfirm > 0) lastPendingRef.current = pendingConfirm;

  // Histórico de pedidos: sidebar fixa à direita no desktop (recolhível,
  // estado lembrado) e gaveta sobreposta em largura estreita. É o mesmo
  // elemento nos dois casos — abrir/fechar/recolher nunca remonta a lista,
  // então scroll da sidebar e item expandido sobrevivem a tudo.
  const [sidebarCollapsed, setSidebarCollapsed] = useLocalState("sidebar-recolhida", false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const floatingBtnRef = useRef<HTMLButtonElement>(null);
  const requestsBtnRef = useRef<HTMLButtonElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const activeCount = data?.requests.filter((r) => r.status === "recebido" || r.status === "trabalhando").length ?? 0;
  const collapseSidebar = useCallback(() => setSidebarCollapsed(true), [setSidebarCollapsed]);
  const expandSidebar = useCallback(() => setSidebarCollapsed(false), [setSidebarCollapsed]);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    (window.innerWidth >= 1024 ? requestsBtnRef.current : floatingBtnRef.current)?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!drawerOpen) return;
    if (window.innerWidth < 1280) drawerCloseRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeDrawer(); };
    // Trava a rolagem do fundo só enquanto a gaveta cobre a tela estreita.
    const lock = () => { document.body.style.overflow = window.innerWidth < 1280 ? "hidden" : ""; };
    lock();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", lock);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", lock);
      document.body.style.overflow = "";
    };
  }, [drawerOpen, closeDrawer]);

  // Contadores discretos da navegação (sidebar): só onde ajudam a decidir.
  const navCounts: Partial<Record<TabId, number>> = {
    ideias: data?.trends.filter((t) => t.state === "nova" && !isShortTrend(t)).length ?? 0,
    quadro: data?.ideas.filter((i) => i.status === "aprovada").length ?? 0,
    upload: data?.uploads.filter((u) => u.status === "aguardando_confirmacao").length ?? 0,
    engajamento: data?.engagement.filter((e) => e.status === "pendente" || e.status === "rascunho_pronto").length ?? 0,
  };
  const channelHandle = data?.settings.channelHandle ?? "@seucanal";
  const googleConnected = data?.settings.connectionStatus === "conectado";
  const toggleRequests = () => {
    if (window.innerWidth >= 1280) setSidebarCollapsed(!sidebarCollapsed);
    else setDrawerOpen(true);
  };
  const brandMark = (
    <span aria-hidden="true" className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#110E11] text-white">
      <Play size={15} fill="currentColor" />
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--yt)] ring-2 ring-white" />
    </span>
  );

  return (
    <div className="yt-grid-bg min-h-dvh text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <div className="mx-auto flex w-full max-w-[1600px] items-start lg:gap-4 lg:p-4">
      {/* Sidebar principal (computador), no padrão da Central de conteúdo:
          branca, flutuante, arredondada, itens compactos e rodapé com o
          canal. A rolagem continua sendo a da janela (scroll por aba e
          âncora de foco intactos); a sidebar só fica sticky. */}
      <aside aria-label="Navegação principal"
        className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-60 shrink-0 flex-col overflow-y-auto rounded-[28px] bg-white p-4 shadow-sm lg:flex">
        <div className="flex items-center gap-2.5 px-1.5 pt-1 pb-4">
          {brandMark}
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-bold tracking-tight">Painel do Criador</span>
            <span className="block text-xs text-[var(--dim)]">YouTube Trends</span>
          </span>
        </div>
        <button type="button" ref={requestsBtnRef} onClick={toggleRequests}
          aria-label={`Pedidos ao agente${activeCount ? ` (${activeCount} em andamento)` : ""}`}
          className="flex items-center justify-center gap-1.5 rounded-full bg-[#110E11] px-4 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-zinc-800">
          <History size={17} /> Pedidos ao agente
          {activeCount > 0 && (
            <span aria-hidden="true" className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-[#110E11]">{activeCount}</span>
          )}
        </button>
        <nav className="mt-3 flex flex-col gap-0.5" aria-label="Áreas do painel">
          <div className="px-3.5 pt-2 pb-1.5 text-[11px] font-bold tracking-widest text-[var(--dim)] uppercase">
            Seu canal
          </div>
          {TABS.map(({ id, label, icon: Icon }) => {
            const count = navCounts[id] ?? 0;
            return (
              <button key={id} type="button" onClick={() => switchTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-[15px] transition-colors ${
                  activeTab === id ? "bg-[#F0F3F2] font-bold text-[var(--text)]" : "font-medium text-[#3D3742] hover:bg-[#F7F8F7]"}`}>
                <Icon size={18} className="shrink-0" />
                <span className="flex-1">{label}</span>
                {count > 0 && <span className="text-xs font-medium text-[var(--dim)]">{count}</span>}
              </button>
            );
          })}
        </nav>
        <span className="flex-1" />
        {pendingConfirm > 0 && (
          <p role="status" className="mx-1 mb-2 flex items-center gap-2 rounded-2xl bg-[#FEF3C7] px-3 py-2 text-[13px] font-semibold text-[#92400E]">
            <CircleAlert size={15} className="shrink-0" />
            {pendingConfirm} aguardando sua confirmação
          </p>
        )}
        <div className="flex items-center gap-2.5 rounded-2xl px-2.5 py-2">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F0F3F2] text-[#110E11]">
            <Play size={16} fill="currentColor" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold">{channelHandle}</span>
            <span className="flex items-center gap-1.5 text-xs text-[var(--dim)]">
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${googleConnected ? "bg-[#1E7A45]" : "bg-zinc-300"}`} />
              {googleConnected ? "Google conectado" : "Google não conectado"}
            </span>
          </span>
        </div>
        <p className="px-2.5 pb-1 text-xs leading-relaxed text-[var(--dim)]">
          Nada publica sem a sua confirmação.
        </p>
      </aside>

      <div className="min-w-0 flex-1">
        {/* topo compacto (celular/tablet) */}
        <header className="flex items-center gap-2.5 px-4 pt-safe lg:hidden">
          <span className="flex items-center gap-2.5 pt-3">
            {brandMark}
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight">Painel do Criador</span>
              <span className="block text-xs text-[var(--dim)]">{channelHandle}</span>
            </span>
          </span>
          <span className="flex-1" />
          {pendingConfirm > 0 && (
            <span role="status" aria-label={`${pendingConfirm} aguardando sua confirmação`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-2 text-xs font-semibold text-[#92400E]">
              <CircleAlert size={14} /> {pendingConfirm}
            </span>
          )}
          <button type="button" ref={floatingBtnRef} onClick={() => setDrawerOpen(true)}
            aria-label={`Abrir histórico de pedidos ao agente${activeCount ? ` (${activeCount} em andamento)` : ""}`}
            aria-haspopup="dialog" aria-expanded={drawerOpen}
            className="relative mt-3 flex items-center gap-1.5 rounded-full bg-[#110E11] px-4 py-2.5 text-sm font-semibold text-white">
            <History size={16} /> Pedidos
            {activeCount > 0 && (
              <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--yt)] px-1 text-[11px] font-bold text-white">{activeCount}</span>
            )}
          </button>
        </header>

      {/* @container: as grades respondem à largura real da coluna principal
          (com sidebars abertas, recolhidas ou em gaveta), não à da janela. */}
      <main className="@container relative z-10 min-w-0 px-3 py-4 pb-28 sm:px-5 lg:px-2 lg:py-2 lg:pb-10">
        {state.isPending && !data && <Empty>Carregando seu painel…</Empty>}
        {state.error && !data && <Empty>Não consegui carregar. <button type="button" className={ghostCls} onClick={() => state.refetch()}>Tentar de novo</button></Empty>}
        {data && (
          <>
            {/* Todas as abas ficam montadas (só ocultas): trocar de aba ou
                receber dados novos nunca apaga rascunho ou posição. */}
            <div className={activeTab === "ideias" ? "" : "hidden"}>
              <IdeiasPanel trends={data.trends} settings={data.settings} ideasCount={data.ideas.length} mut={mut} goQuadro={goQuadro} transcriptions={data.transcriptions} requests={data.requests}
                manualSearchActive={!!manualSearch && manualSearch.phase !== "erro"}
                onManualSearchStart={startManualSearch} onManualSearchAttach={attachManualSearch} onManualSearchFail={failManualSearch} />
            </div>
            <div className={activeTab === "quadro" ? "" : "hidden"}>
              <QuadroPanel ideas={data.ideas} requests={data.requests} mut={mut}
                thumbPoses={data.thumbPoses} poseSelections={data.poseSelections}
                thumbnails={data.thumbnails} thumbReferences={data.thumbReferences} />
            </div>
            <div className={activeTab === "lives" ? "" : "hidden"}>
              <LivesPanel lives={data.lives} mut={mut} />
            </div>
            <div className={activeTab === "painel" ? "" : "hidden"}>
              <PainelPanel channel={data.channel} settings={data.settings} mut={mut} goConexoes={goConexoes} />
            </div>
            <div className={activeTab === "upload" ? "" : "hidden"}>
              <UploadPanel uploads={data.uploads} mut={mut} />
            </div>
            <div className={activeTab === "seo" ? "" : "hidden"}>
              <SeoPanel seoResults={data.seoResults} seoSaved={data.seoSaved} setNotice={setNotice} invalidate={invalidate} />
            </div>
            <div className={activeTab === "engajamento" ? "" : "hidden"}>
              <EngajamentoPanel engagement={data.engagement} mut={mut} />
            </div>
            <div className={activeTab === "conexoes" ? "" : "hidden"}>
              <ConexoesPanel settings={data.settings} mut={mut} />
            </div>
          </>
        )}
      </main>
      </div>

      {sidebarCollapsed && (
        <div className="sticky top-4 z-10 hidden shrink-0 min-[1280px]:block">
          <button type="button" onClick={expandSidebar}
            aria-label={`Expandir histórico de pedidos ao agente${activeCount ? ` (${activeCount} em andamento)` : ""}`}
            className="relative flex w-11 flex-col items-center gap-2 rounded-full bg-white py-3.5 text-[#3D3742] shadow-sm transition-colors hover:bg-[#F7F8F7]">
            <PanelRightOpen size={19} />
            <History size={19} />
            <span aria-hidden="true" className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--yt)] px-1 text-[11px] font-bold text-white transition-opacity duration-300 ${activeCount > 0 ? "opacity-100" : "opacity-0"}`}>{activeCount || "0"}</span>
          </button>
        </div>
      )}
      {/* Sidebar de pedidos: fixa/sticky com rolagem própria no desktop;
          abaixo de 1280px vira gaveta à direita (mesmo elemento, sem
          remontar — scroll e item expandido ficam intactos). */}
      <aside aria-label="Histórico de pedidos ao agente"
        className={`fixed right-0 top-0 bottom-safe-offset-3 z-40 w-[min(360px,92vw)] p-3 min-[1280px]:sticky min-[1280px]:top-4 min-[1280px]:bottom-auto min-[1280px]:z-10 min-[1280px]:h-[calc(100dvh-2rem)] min-[1280px]:w-[320px] min-[1280px]:shrink-0 min-[1280px]:p-0 ${drawerOpen ? "block max-[1279px]:animate-[drawer-in_300ms_ease-out] motion-reduce:animate-none" : "hidden"} ${sidebarCollapsed ? "min-[1280px]:hidden" : "min-[1280px]:block"}`}>
        <RequestsPanel requests={data?.requests ?? []} loading={!data && state.isPending}
          onCollapse={collapseSidebar} onCloseDrawer={closeDrawer} closeRef={drawerCloseRef} />
      </aside>
      {drawerOpen && (
        <div aria-hidden="true" onClick={closeDrawer}
          className="fixed inset-0 z-[35] bg-zinc-900/30 min-[1280px]:hidden" />
      )}
      </div>

      {/* Indicador de segundo plano + toasts: fixos, sem empurrar o layout,
          sem roubar foco e sem bloquear a tela. */}
      <p role="status" aria-hidden={!activeReq || undefined}
        className={`pointer-events-none fixed left-3 bottom-safe-offset-24 z-30 inline-flex max-w-[min(26rem,calc(100vw-1.5rem))] items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-[#3D3742] shadow-xl transition-[opacity,transform] duration-300 motion-reduce:transition-none lg:left-6 lg:bottom-6 ${activeReq ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <LoaderCircle size={16} className={`shrink-0 ${activeReq ? "animate-spin" : ""}`} />
        <span>Trabalhando em segundo plano: {(REQUEST_TYPE_LABELS[activeReq?.type ?? lastActiveTypeRef.current] ?? (activeReq?.type ?? lastActiveTypeRef.current).replace(/_/g, " ")).toLowerCase()}… pode continuar usando o painel.</span>
      </p>
      <div aria-live="polite" className="pointer-events-none fixed right-3 bottom-safe-offset-40 z-30 flex flex-col items-end gap-2 lg:right-6 lg:bottom-6">
          {toasts.map((t) => (
            <div key={t.id} className={`pointer-events-auto flex max-w-[min(22rem,calc(100vw-1.5rem))] items-start gap-2 rounded-3xl bg-[#110E11] px-4 py-3 text-sm font-medium text-white shadow-2xl ${t.leaving ? "toast-leaving" : "toast-enter"}`}>
              {t.kind === "done"
                ? <Check size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
                : t.kind === "error"
                  ? <CircleAlert size={16} className="mt-0.5 shrink-0 text-[#FBBF24]" />
                  : <Sparkles size={16} className="mt-0.5 shrink-0" />}
              <span>{t.text}</span>
              <button type="button" aria-label="Fechar aviso" className="shrink-0 rounded-full p-0.5 text-white/60 transition-colors duration-200 hover:text-white"
                onClick={() => dismissToast(t.id)}>
                <X size={14} />
              </button>
            </div>
          ))}
      </div>

      {/* Overlay só da busca manual de tendências: cobre a página com um
          véu leve e o cartão de progresso, mas NÃO bloqueia nada — cliques,
          digitação, scroll e modal continuam funcionando por baixo
          (pointer-events-none; só os botões do cartão recebem clique).
          Fica abaixo do modal de thumbnails (z-50). */}
      {manualSearch && !manualSearch.minimized && (
        <TrendSearchOverlay search={manualSearch}
          progress={manualSearch.requestId != null
            ? (data?.requests.find((r) => r.id === manualSearch.requestId)?.progress ?? "")
            : ""}
          onMinimize={minimizeManualSearch} onClose={closeManualSearch} />
      )}

      <nav aria-label="Áreas do painel"
        className="fixed inset-x-3 bottom-safe-offset-3 z-40 rounded-full bg-white px-1.5 py-1.5 shadow-xl lg:hidden">
        <div className="grid grid-cols-8 gap-0.5">
          {TABS.map(({ id, shortLabel, icon: Icon }) => (
            <button key={id} type="button" onClick={() => switchTab(id)} aria-current={activeTab === id ? "page" : undefined}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 py-1 text-[10px] font-semibold transition-colors ${
                activeTab === id ? "bg-[#110E11] text-white" : "text-[var(--dim)]"}`}>
              <Icon size={19} />
              <span className="leading-none">{shortLabel}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

type Mut = <T>(fn: (a: T) => Promise<{ message?: string }>) => ReturnType<typeof useMutation<{ message?: string }, Error, T>>;

const REQUEST_TYPE_LABELS: Record<string, string> = {
  tendencias: "Tendências", ideias_live: "Ideias de live", painel_canal: "Painel do canal",
  seo: "SEO", engajamento: "Engajamento", preparo_upload: "Upload", resposta_comentario: "Resposta a comentário",
  transcricao_roteiro: "Transcrição + roteiro", roteiro_ideia: "Roteiro da ideia",
  thumbnails: "Thumbnails A/B", thumbnail_refazer: "Refazer thumbnail",
};
type AgentRequest = State["requests"][number];

/** Entrada compacta do histórico; clicar expande o resultado completo aqui mesmo. */
const RequestItem = memo(function RequestItem({ r, expanded, onToggle }: { r: AgentRequest; expanded: boolean; onToggle: (id: number) => void }) {
  const active = r.status === "recebido" || r.status === "trabalhando";
  // Enquanto trabalha, o resumo é um texto fixo: as atualizações de progresso
  // do agente não trocam o texto nem a altura da entrada a cada polling
  // (o progresso detalhado fica dentro do item expandido).
  const summary = active
    ? "O agente está trabalhando neste pedido…"
    : r.result || r.progress;
  const label = REQUEST_TYPE_LABELS[r.type] ?? r.type.replace(/_/g, " ");
  return (
    <article className={`[contain:layout_style] overflow-hidden rounded-2xl transition-[background-color] duration-300 ${active ? "bg-[#F0F3F2]" : "bg-[#F7F8F7]"}`}>
      <button type="button" onClick={() => onToggle(r.id)} aria-expanded={expanded}
        aria-controls={`pedido-${r.id}-detalhe`}
        aria-label={`Pedido ${r.id}, ${label}, ${expanded ? "recolher" : "expandir"} detalhes`}
        className="block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-[#F0F3F2]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="text-sm font-semibold text-[var(--text)]">#{r.id} {label}</span>
          <StatusPill status={r.status} />
          <ChevronDown size={16} aria-hidden="true"
            className={`ml-auto shrink-0 text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
        </span>
        <span className="mt-1 block text-xs font-medium text-[var(--dim)]">{fmtDateTime(r.createdAt)}</span>
        {!expanded && (
          <span className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[13px] leading-snug text-[var(--dim)]">{summary || "\u00A0"}</span>
        )}
      </button>
      {expanded && (
        <div id={`pedido-${r.id}-detalhe`} className="space-y-2 border-t border-white px-3.5 py-3">
          {r.progress && r.result && r.progress !== r.result && (
            <p className="whitespace-pre-wrap break-words text-[13px] font-medium italic leading-relaxed text-[var(--dim)]">{r.progress}</p>
          )}
          {(r.result || r.progress)
            ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#3D3742]">{r.result || r.progress}</p>
            : <p className="text-sm text-[var(--dim)]">{active ? "O agente ainda está trabalhando neste pedido…" : "Sem resultado registrado."}</p>}
          {r.payload && (
            <details className="text-[13px] text-[var(--dim)]">
              <summary className="cursor-pointer font-bold text-[#3D3742]">O que foi pedido</summary>
              <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed">{r.payload}</p>
            </details>
          )}
        </div>
      )}
    </article>
  );
});

/**
 * Histórico de pedidos ao agente na sidebar direita (gaveta em tela
 * estreita): rolagem própria, pedido em andamento no topo e accordion.
 * Refresh em segundo plano só troca os dados — scroll, item expandido e
 * foco ficam onde estavam (a lista nunca remonta).
 */
function RequestsSidebar({ requests, loading, onCollapse, onCloseDrawer, closeRef }: {
  requests: State["requests"]; loading: boolean;
  onCollapse: () => void; onCloseDrawer: () => void;
  closeRef: RefObject<HTMLButtonElement | null>;
}) {
  const [expandedId, setExpandedId] = useDraftState<number | null>("pedido-expandido", null);
  const toggle = useCallback((id: number) => setExpandedId((prev) => (prev === id ? null : id)), [setExpandedId]);
  // Ordem fixa do mais novo para o mais antigo: um pedido que conclui muda
  // de status NO LUGAR — a lista nunca reordena nem pula na cara do usuário.
  const ordered = useMemo(() => [...requests].sort((a, b) => b.id - a.id), [requests]);
  const activeCount = requests.filter((r) => r.status === "recebido" || r.status === "trabalhando").length;

  // Posição de rolagem da sidebar lembrada e restaurada na abertura.
  const listRef = useRef<HTMLDivElement>(null);
  const scrollTickRef = useRef(false);
  const restoredRef = useRef(false);
  useLayoutEffect(() => {
    if (restoredRef.current || loading || !listRef.current) return;
    restoredRef.current = true;
    try {
      const y = Number(sessionStorage.getItem(DRAFT_PREFIX + "sidebar-scroll") ?? 0);
      if (y > 0) listRef.current.scrollTop = y;
    } catch { /* sem storage: começa do topo */ }
  }, [loading]);
  const onListScroll = useCallback(() => {
    if (scrollTickRef.current) return;
    scrollTickRef.current = true;
    requestAnimationFrame(() => {
      scrollTickRef.current = false;
      try { sessionStorage.setItem(DRAFT_PREFIX + "sidebar-scroll", String(listRef.current?.scrollTop ?? 0)); } catch { /* idem */ }
    });
  }, []);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[28px] bg-white text-[var(--text)] shadow-sm">
      <div className="flex items-center gap-2 px-4 pb-2 pt-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0F3F2] text-[#110E11]">
          <History size={16} />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-base font-bold tracking-tight">Pedidos ao agente</h2>
        {requests.length > 0 && (
          <span className="shrink-0 rounded-full bg-[#F0F3F2] px-2.5 py-0.5 text-xs font-semibold text-[#3D3742]">{requests.length}</span>
        )}
        <button type="button" onClick={onCollapse} aria-label="Recolher histórico de pedidos"
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition-colors hover:bg-[#F7F8F7] hover:text-[var(--text)] min-[1280px]:inline-flex">
          <PanelRightClose size={18} />
        </button>
        <button type="button" ref={closeRef} onClick={onCloseDrawer} aria-label="Fechar histórico de pedidos"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition-colors hover:bg-[#F7F8F7] hover:text-[var(--text)] min-[1280px]:hidden">
          <X size={18} />
        </button>
      </div>
      <p role="status" className="flex h-8 items-center gap-2 px-4 text-[13px] font-medium text-[var(--dim)]">
        <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center">
          {/* Ponto pulsante em vez de mais um spinner: durante uma execução
              já giram o pill de segundo plano e o StatusPill do pedido;
              cada spinner sobre glass força repintura do blur ao redor. */}
          {activeCount > 0 && <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--yt)]" />}
        </span>
        <span className="truncate">{activeCount > 0
          ? (activeCount === 1 ? "1 pedido em andamento." : `${activeCount} pedidos em andamento.`)
          : "Nenhum pedido em andamento."}</span>
      </p>
      <div ref={listRef} onScroll={onListScroll}
        className="sidebar-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3 pt-1">
        {loading
          ? <p className="px-1.5 py-2 text-sm text-[var(--dim)]">Carregando o histórico…</p>
          : ordered.length === 0
            ? <p className="px-1.5 py-2 text-sm leading-relaxed text-[var(--dim)]">Nenhum pedido ainda. Quando você buscar tendências, comentários ou métricas, o andamento e o resultado ficam registrados aqui.</p>
            : ordered.map((r) => <RequestItem key={r.id} r={r} expanded={expandedId === r.id} onToggle={toggle} />)}
      </div>
    </div>
  );
}

type Transcription = State["transcriptions"][number];

function transcriptionSourceLabel(source: string): string {
  if (source === "legenda-youtube") return "legenda do YouTube (via yt-dlp)";
  if (source === "whisper-local") return "whisper local (áudio)";
  return source || "fonte não registrada";
}

/** Botão de copiar isolado: o "Copiado" muda só neste botão, sem roubar foco. */
function CopyButton({ label, ariaLabel, getText }: { label: string; ariaLabel: string; getText: () => string | Promise<string> }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | null>(null);
  return (
    <button type="button" className={chipBtnCls} aria-label={ariaLabel} onClick={async () => {
      let okCopy = false;
      try { okCopy = await copyText(await getText()); } catch { okCopy = false; }
      setCopied(okCopy);
      setFailed(!okCopy);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => { setCopied(false); setFailed(false); }, 2200);
    }}>
      {copied ? <Check size={13} style={{ color: "var(--green)" }} /> : <Copy size={13} />}
      {copied ? "Copiado" : failed ? "Não consegui copiar" : label}
    </button>
  );
}

/**
 * Transcrição + roteiro recriado de um vídeo de terceiro, dentro do card:
 * - sem transcrição: botão "Transcrever e recriar roteiro" cria o pedido
 *   ao agente (sidebar) — legenda via yt-dlp, senão áudio + whisper local;
 * - trabalhando: só este bloco muda, em segundo plano, sem piscar o resto;
 * - pronto: fonte usada, transcrição completa expansível/copiável (buscada
 *   sob demanda), análise, roteiro recriado e o cartão único do quadro
 *   (status aprovada — salvar a ideia e transcrever o mesmo vídeo, em
 *   qualquer ordem, cai sempre no mesmo cartão);
 * - erro: motivo + tentar de novo.
 */
const TranscriptionBlock = memo(function TranscriptionBlock({ url, title, channel, tr, status, errorMessage, mut }: {
  url: string; title: string; channel: string;
  tr: Transcription | null; status: "none" | "working" | "error"; errorMessage: string;
  mut: Mut;
}) {
  const [expanded, setExpanded] = useState<"none" | "transcript" | "script">("none");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [localWorking, setLocalWorking] = useState(false);
  const transcribe = mut((force: boolean) => api.transcribeVideo({ url, title, channel, force }));
  const saveIdea = mut((id: number) => api.saveScriptAsIdea({ id }));
  const del = mut((id: number) => api.deleteTranscription({ id }));
  // O otimismo local cobre o intervalo até o pedido aparecer no estado;
  // quando o servidor confirma (trabalhando/pronto/erro), ele sai de cena.
  useEffect(() => {
    if (status !== "none" || tr) setLocalWorking(false);
  }, [status, tr?.id, tr?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const fullTranscript = useQuery({
    queryKey: ["transcription", tr?.id ?? 0, tr?.updatedAt ?? ""],
    queryFn: () => api.getTranscription({ id: tr?.id ?? 0 }),
    enabled: !!tr && expanded === "transcript",
    staleTime: Infinity,
    placeholderData: keepPreviousData,
    notifyOnChangeProps: ["data", "isPending", "error"],
  });
  if (!url) return null;
  const working = status === "working" || localWorking || transcribe.isPending;
  const start = (force: boolean) => {
    if (working) return;
    setLocalWorking(true);
    transcribe.mutate(force, { onError: () => setLocalWorking(false) });
  };
  if (!tr) {
    return (
      <div className="space-y-1.5">
        <button type="button" className={`${working ? ghostCls : btnCls} w-full justify-center`}
          disabled={working} aria-disabled={working || undefined}
          aria-label={`Transcrever e recriar roteiro de ${title}`}
          onClick={() => start(false)}>
          {working
            ? <><LoaderCircle size={15} className="animate-spin" /> Transcrevendo em segundo plano…</>
            : <><FileText size={15} /> Transcrever e recriar roteiro</>}
        </button>
        <p className="text-xs leading-snug text-[var(--dim)]" role={working ? "status" : undefined}>
          {working
            ? "Legenda via yt-dlp; sem legenda, áudio + whisper local. Acompanhe na sidebar de pedidos — pode continuar usando o painel."
            : status === "error"
              ? <>Não deu para transcrever: <span className="font-medium text-[#3D3742]">{errorMessage || "motivo não registrado — veja o pedido na sidebar."}</span></>
              : "O agente transcreve o vídeo (legenda via yt-dlp; sem legenda, whisper local), analisa a estrutura e entrega a reescrita completa do roteiro, palavra por palavra, pronta para teleprompter — só ler e gravar."}
        </p>
        {status === "error" && !working && (
          <button type="button" className={chipBtnCls} onClick={() => start(true)}>
            <RefreshCw size={13} /> Tentar de novo
          </button>
        )}
      </div>
    );
  }
  const toggle = (which: "transcript" | "script") => setExpanded((p) => (p === which ? "none" : which));
  return (
    <div className="space-y-2 rounded-2xl bg-[#F7F8F7] px-3.5 py-3">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]"><FileText size={15} className="text-[var(--accent)]" /> Transcrição pronta</span>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#3D3742]">
          Fonte: {transcriptionSourceLabel(tr.source)}
        </span>
        {working && <span className="inline-flex items-center gap-1 text-xs font-bold text-[#3D3742]" role="status"><LoaderCircle size={13} className="animate-spin text-[var(--accent)]" /> Refazendo em segundo plano…</span>}
      </p>
      {tr.scriptTitle && <p className="text-sm leading-snug"><strong className="text-[var(--accent)]">Roteiro recriado:</strong> {tr.scriptTitle}</p>}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chipBtnCls} aria-expanded={expanded === "transcript"}
          aria-label={`${expanded === "transcript" ? "Recolher" : "Ver"} transcrição completa de ${title}`}
          onClick={() => toggle("transcript")}>
          <FileText size={13} /> {expanded === "transcript" ? "Recolher transcrição" : "Ver transcrição"}
          <ChevronDown size={13} aria-hidden="true" className={`transition-transform duration-300 motion-reduce:transition-none ${expanded === "transcript" ? "rotate-180" : ""}`} />
        </button>
        {tr.recreatedScript && (
          <button type="button" className={chipBtnCls} aria-expanded={expanded === "script"}
            aria-label={`${expanded === "script" ? "Recolher" : "Ver"} roteiro recriado de ${title}`}
            onClick={() => toggle("script")}>
            <Sparkles size={13} /> {expanded === "script" ? "Recolher roteiro" : "Ver roteiro recriado"}
            <ChevronDown size={13} aria-hidden="true" className={`transition-transform duration-300 motion-reduce:transition-none ${expanded === "script" ? "rotate-180" : ""}`} />
          </button>
        )}
        {tr.recreatedScript && (
          tr.ideaId
            ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2F3E8] px-3 py-1.5 text-xs font-semibold text-[#1E7A45]"><Check size={13} /> Salva no quadro (aprovada)</span>
            : <button type="button" className={chipBtnCls} disabled={saveIdea.isPending}
                aria-label={`Salvar roteiro recriado de ${title} como ideia no quadro`}
                onClick={() => saveIdea.mutate(tr.id)}>
                {saveIdea.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <BookmarkPlus size={13} />} Salvar como ideia
              </button>
        )}
      </div>
      {expanded === "transcript" && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--dim)]">
            {tr.transcriptChars.toLocaleString("pt-BR")} caracteres · {transcriptionSourceLabel(tr.source)} · salva em {fmtDateTime(tr.updatedAt)}
          </p>
          <div className="sidebar-scroll max-h-80 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded-2xl bg-[#F0F3F2] px-3.5 py-3 text-sm leading-relaxed text-[#3D3742]">
            {fullTranscript.data?.transcript ?? (fullTranscript.isPending ? `${tr.transcriptPreview}…\n\nCarregando a transcrição completa…` : tr.transcriptPreview)}
          </div>
          <CopyButton label="Copiar transcrição" ariaLabel={`Copiar transcrição completa de ${title}`}
            getText={async () => (await api.getTranscription({ id: tr.id })).transcript} />
        </div>
      )}
      {expanded === "script" && tr.recreatedScript && (
        <div className="space-y-2">
          {tr.analysis && (
            <div className="whitespace-pre-wrap break-words rounded-2xl bg-[#F0F3F2] px-3.5 py-3 text-sm leading-relaxed text-[#3D3742]">
              <strong className="text-[var(--accent)]">Por que funciona (estrutura):</strong>{"\n"}{tr.analysis}
            </div>
          )}
          <div className="sidebar-scroll max-h-96 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded-2xl bg-[#F0F3F2] px-3.5 py-3 text-sm leading-relaxed text-[#3D3742]">
            {tr.recreatedScript}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <CopyButton label="Copiar roteiro" ariaLabel={`Copiar roteiro recriado de ${title}`}
              getText={() => `${tr.scriptTitle ? `${tr.scriptTitle}\n\n` : ""}${tr.recreatedScript}`} />
            {tr.analysis && (
              <CopyButton label="Copiar análise" ariaLabel={`Copiar análise de estrutura de ${title}`}
                getText={() => tr.analysis} />
            )}
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        <button type="button" className={chipBtnCls} disabled={working}
          aria-label={`Refazer transcrição e roteiro de ${title}`} onClick={() => start(true)}>
          <RefreshCw size={13} /> Refazer
        </button>
        <button type="button" className={chipBtnCls}
          aria-label={`Apagar transcrição de ${title}`} onClick={() => setConfirmingDelete(true)}>
          <Trash2 size={13} /> Apagar
        </button>
      </div>
      {confirmingDelete && (
        <div className="rounded-2xl bg-[#F0F3F2] p-3 text-sm">
          <p className="mb-2"><strong>Apagar esta transcrição?</strong> O roteiro recriado dela também sai do card. Uma ideia já salva no quadro não é apagada.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} disabled={del.isPending}
              onClick={() => del.mutate(tr.id, { onSuccess: () => setConfirmingDelete(false) })}>
              <Trash2 size={15} /> Sim, apagar
            </button>
            <button type="button" className={ghostCls} onClick={() => setConfirmingDelete(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
});

/**
 * Card de tendência. No grid só entram as novas; a salva vive no accordion
 * "Salvas / histórico" no fim da página (sem botões de salvar de novo, para
 * não duplicar a ideia no quadro). Ao salvar, o card conclui no lugar
 * (lingering) e só depois esmaece e migra para o accordion — mesmo padrão
 * do Quadro/Engajamento, sem a grade pular. Entrada com fade curto para o
 * lote novo não "piscar" ao chegar em segundo plano.
 */
function TrendCard({ t, mut, transcription, transcribeStatus, transcribeError, lingering = false, fading = false, goQuadro }: {
  t: Trend; mut: Mut;
  transcription: Transcription | null; transcribeStatus: "none" | "working" | "error"; transcribeError: string;
  lingering?: boolean; fading?: boolean; goQuadro?: () => void;
}) {
  const act = mut((a: "salvar" | "descartar" | "projeto") => api.trendAction({ id: t.id, action: a }));
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const saved = t.state === "salva";
  const run = (a: "salvar" | "descartar" | "projeto") => {
    setPendingAction(a);
    act.mutate(a, { onSettled: () => setPendingAction(null) });
  };
  return (
    <article data-trend-id={t.id} aria-hidden={fading || undefined}
      className={`${cardCls} card-enter flex flex-col gap-3 overflow-hidden p-0 transition-opacity duration-300 motion-reduce:transition-none ${fading ? "pointer-events-none opacity-0" : "opacity-100"}`}>
      <VideoThumb title={t.title} url={t.url} thumbnailUrl={t.thumbnailUrl} badge={<>
        <span className="absolute right-2 top-2 rounded-full bg-white px-2.5 py-0.5 text-[13px] font-bold text-[#110E11] shadow-sm" aria-label={`Score de oportunidade ${t.score} de 100`}>
          {t.score}
        </span>
        {t.state === "salva" && <span className="absolute left-2 top-2 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#110E11] shadow-sm">Salva no quadro</span>}
      </>} />
      <div className="flex flex-1 flex-col gap-2 px-4 pb-4">
        <h3 className="font-bold leading-snug">{t.title}</h3>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--dim)]">
          {t.channel && <span>{t.channel}</span>}
          {t.views && <span className="inline-flex items-center gap-1"><Eye size={14} /> {fmtViews(t.views)}</span>}
          {t.durationSeconds != null && t.durationSeconds > 0 && <span>{fmtVideoDuration(t.durationSeconds)}</span>}
          {t.publishedAt && <span>{fmtDate(t.publishedAt)}</span>}
        </p>
        {t.why && <p className="text-sm"><strong>Por que está em alta:</strong> {t.why}</p>}
        {t.adaptedIdea && <p className="rounded-2xl bg-[#F7F8F7] px-3.5 py-2.5 text-sm text-[var(--text)]"><strong className="text-[var(--accent)]">Sua versão:</strong> {t.adaptedIdea}</p>}
        <TranscriptionBlock url={t.url} title={t.title} channel={t.channel}
          tr={transcription} status={transcribeStatus} errorMessage={transcribeError} mut={mut} />
        {lingering && (
          <p role="status" className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#E2F3E8] px-3 py-1.5 text-xs font-semibold text-[#1E7A45]">
            <Check size={13} /> Salva no quadro — vai para “Salvas / histórico” no fim da página.
          </p>
        )}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {t.state === "descartada" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F3F2] px-3.5 py-2 text-sm font-semibold text-[var(--dim)]">
              <X size={15} /> Descartada
            </span>
          ) : saved ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2F3E8] px-3.5 py-2 text-sm font-semibold text-[#1E7A45]">
                <Check size={15} /> Salva no quadro
              </span>
              {goQuadro && (
                <button type="button" className={ghostCls} onClick={goQuadro}>
                  <LayoutGrid size={15} /> Abrir o quadro
                </button>
              )}
              <button type="button" className={ghostCls} disabled={act.isPending || lingering}
                onClick={() => run("descartar")}
                aria-label={`Remover ${t.title} do histórico de salvas (a ideia no quadro não é apagada)`}>
                {pendingAction === "descartar" ? <LoaderCircle size={15} className="animate-spin" /> : <Trash2 size={15} />}
                Remover do histórico
              </button>
            </>
          ) : (
            <>
              <button type="button" className={btnCls} disabled={act.isPending} onClick={() => run("projeto")}>
                {pendingAction === "projeto" ? <LoaderCircle size={15} className="animate-spin" /> : <Rocket size={15} />} Virar projeto
              </button>
              <button type="button" className={ghostCls} disabled={act.isPending} onClick={() => run("salvar")}>
                {pendingAction === "salvar" ? <LoaderCircle size={15} className="animate-spin" /> : <Bookmark size={15} />} Salvar ideia
              </button>
              <button type="button" className={ghostCls} disabled={act.isPending} onClick={() => run("descartar")} aria-label={`Descartar ${t.title}`}>
                {pendingAction === "descartar" ? <LoaderCircle size={15} className="animate-spin" /> : <X size={15} />}
              </button>
            </>
          )}
          {t.url && <a className={ghostCls} href={t.url} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={14} /></a>}
        </div>
        {t.source && <p className="text-xs text-[var(--dim)]">Fonte: {t.source} · coletado em {fmtDateTime(t.fetchedAt)}</p>}
      </div>
    </article>
  );
}

/**
 * Busca manual de tendências: dispara o overlay na hora (antes mesmo do
 * pedido existir) e entrega o requestId para o App acompanhar até o fim.
 * Mutation própria, sem o toast genérico do mut() — a confirmação é o
 * overlay + toast específico ao concluir.
 */
const TrendSearchForm = memo(function TrendSearchForm({ niche, manualSearchActive, onManualSearchStart, onManualSearchAttach, onManualSearchFail }: {
  niche: string; manualSearchActive: boolean;
  onManualSearchStart: () => void;
  onManualSearchAttach: (requestId: number) => void;
  onManualSearchFail: (message: string) => void;
}) {
  const [keyword, setKeyword] = useDraftState("ideias-palavra-chave", "");
  const [period, setPeriod] = useDraftState("ideias-periodo", "7 dias");
  const refresh = useMutation({
    mutationFn: () => api.refreshTrends({ keyword: keyword.trim(), period }),
    onMutate: () => onManualSearchStart(),
    onSuccess: (r) => onManualSearchAttach(r.requestId),
    onError: (e) => onManualSearchFail(e instanceof Error ? e.message : "Não consegui enviar o pedido de busca. Tente de novo."),
  });
  const searching = manualSearchActive || refresh.isPending;
  return (
    <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!searching) refresh.mutate(); }}>
      <label className="min-w-44 flex-1">
        <span className="sr-only">Palavra-chave do nicho</span>
        <input {...FIELDS.refreshTrends.keyword} data-focus-key="ideias-palavra-chave" className={inputCls} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={`Palavra-chave (padrão: ${niche})`} />
      </label>
      <label>
        <span className="sr-only">Período</span>
        <select className={inputCls} value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option>24 horas</option><option>7 dias</option><option>30 dias</option>
        </select>
      </label>
      <button type="submit" className={btnCls} disabled={searching}
        aria-label={searching ? "Buscando tendências, aguarde a conclusão" : "Buscar tendências com a IA"}>
        {searching ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}
        {searching ? "Buscando tendências…" : "Buscar tendências com a IA"}
      </button>
    </form>
  );
});

/** Colar qualquer vídeo de terceiro para transcrever e recriar o roteiro. */
const TranscribeUrlForm = memo(function TranscribeUrlForm({ mut }: { mut: Mut }) {
  const [url, setUrl] = useDraftState("transcrever-url", "");
  const [error, setError] = useState("");
  const transcribe = mut(() => api.transcribeVideo({ url: url.trim(), title: "", channel: "", force: false }));
  return (
    <form className={`${cardCls} space-y-2`} onSubmit={(e) => {
      e.preventDefault();
      if (!url.trim()) { setError("Cole a URL do vídeo do YouTube que você quer transcrever."); return; }
      if (!youtubeId(url.trim())) { setError("Essa URL não parece ser de um vídeo do YouTube (watch, shorts, live ou youtu.be)."); return; }
      setError("");
      const sent = url.trim();
      transcribe.mutate(undefined as never, { onSuccess: () => setUrl((p) => (p.trim() === sent ? "" : p)) });
    }}>
      <label className="block text-sm font-medium">Transcrever um vídeo de terceiro e recriar o roteiro
        <span className="mt-0.5 block text-xs font-medium leading-snug text-[var(--dim)]">
          Cole a URL de qualquer vídeo: o agente tenta a legenda via yt-dlp e, sem legenda, baixa só o áudio e transcreve com o whisper local. Depois analisa a estrutura e entrega a reescrita completa do roteiro no seu nicho, palavra por palavra, pronta para teleprompter — o pedido aparece na sidebar e o resultado fica salvo aqui embaixo.
        </span>
        <input {...FIELDS.transcribeVideo.url} data-focus-key="transcrever-url" className={`${inputCls} mt-2`} value={url}
          onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
      </label>
      {error && <p className="text-sm font-medium text-[#B42318]">{error}</p>}
      <button type="submit" className={btnCls} disabled={transcribe.isPending}>
        {transcribe.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <FileText size={15} />}
        Transcrever e recriar roteiro
      </button>
    </form>
  );
});

/** Estado do pedido de transcrição de um vídeo, a partir da sidebar de pedidos. */
function transcribeStateFor(videoId: string | null, requests: State["requests"]): { status: "none" | "working" | "error"; error: string } {
  if (!videoId) return { status: "none", error: "" };
  const mine = requests.filter((r) => r.type === "transcricao_roteiro" && r.payload.includes(videoId));
  if (mine.some((r) => r.status === "recebido" || r.status === "trabalhando")) return { status: "working", error: "" };
  const latest = mine[0];
  if (latest?.status === "erro") return { status: "error", error: latest.result || latest.progress };
  return { status: "none", error: "" };
}

function Ideias({ trends, settings, ideasCount, mut, goQuadro, transcriptions, requests, manualSearchActive, onManualSearchStart, onManualSearchAttach, onManualSearchFail }: {
  trends: State["trends"]; settings: State["settings"]; ideasCount: number; mut: Mut;
  goQuadro: () => void;
  transcriptions: State["transcriptions"]; requests: State["requests"];
  manualSearchActive: boolean;
  onManualSearchStart: () => void;
  onManualSearchAttach: (requestId: number) => void;
  onManualSearchFail: (message: string) => void;
}) {
  const [filter, setFilter] = useDraftState("ideias-filtro", "");
  const matchesFilter = useCallback((t: Trend) =>
    !filter || `${t.title} ${t.channel} ${t.keyword}`.toLowerCase().includes(filter.toLowerCase()), [filter]);

  // Grid = só tendências novas para avaliar. Referência já salva no quadro
  // sai do grid e vive no accordion "Salvas / histórico" no fim da página
  // (mesmo padrão de Engajamento/Quadro). Vídeo já salvo que um lote antigo
  // duplicou como "nova" também não volta ao grid — e a chave do card
  // nunca duplica (duas linhas com a mesma URL quebravam a reconciliação
  // do React e faziam o grid piscar/remontar a cada execução).
  const { freshAll, savedAll } = useMemo(() => {
    const saved = trends.filter((t) => t.state === "salva");
    const savedVideoIds = new Set(saved.map((t) => youtubeId(t.url)).filter(Boolean));
    const savedUrls = new Set(saved.map((t) => t.url).filter(Boolean));
    const seen = new Set<string>();
    const fresh: Trend[] = [];
    for (const t of trends) {
      if (t.state === "salva" || t.state === "descartada") continue;
      // Short escondido do grid sem apagar a linha (mesmo padrão da
      // duplicata): não aparece, não conta como nova, não volta.
      if (isShortTrend(t)) continue;
      const vid = youtubeId(t.url);
      if ((vid && savedVideoIds.has(vid)) || (t.url && savedUrls.has(t.url))) continue;
      const key = vid ?? (t.url || `id-${t.id}`);
      if (seen.has(key)) continue;
      seen.add(key);
      fresh.push(t);
    }
    // Salvas deduplicadas pelo mesmo vídeo (histórico limpo, uma por vídeo).
    const seenSaved = new Set<string>();
    const savedDeduped = saved.filter((t) => {
      const key = youtubeId(t.url) ?? (t.url || `id-${t.id}`);
      if (seenSaved.has(key)) return false;
      seenSaved.add(key);
      return true;
    });
    return { freshAll: fresh, savedAll: savedDeduped };
  }, [trends]);

  // Migração suave ao salvar/descartar nesta sessão: o card conclui no
  // lugar por alguns segundos, esmaece e só então sai do grid (para o
  // accordion, no caso da salva). Na primeira leitura, salvas já nascem
  // no accordion. Espera pausa se o usuário digita ou está com foco no card.
  const [salvasOpen, setSalvasOpen] = useDraftState("ideias-salvas-aberto", false);
  const [lingering, setLingering] = useState<ReadonlySet<number>>(() => new Set());
  const [fading, setFading] = useState<ReadonlySet<number>>(() => new Set());
  const rootRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef(new Map<number, number>());
  const prevStateRef = useRef<Map<number, string> | null>(null);
  const cancelMigration = useCallback((id: number) => {
    const t = timersRef.current.get(id);
    if (t != null) { window.clearTimeout(t); timersRef.current.delete(id); }
  }, []);
  const scheduleMigration = useCallback((id: number, delay: number, attempts = 0) => {
    cancelMigration(id);
    const t = window.setTimeout(() => {
      timersRef.current.delete(id);
      const root = rootRef.current;
      const activeEl = document.activeElement;
      const cardEl = root?.querySelector(`[data-trend-id="${id}"]`);
      const typing = !!(root && activeEl instanceof HTMLElement && root.contains(activeEl)
        && (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement || activeEl.isContentEditable));
      const focusInCard = !!(cardEl && activeEl instanceof HTMLElement && cardEl.contains(activeEl));
      if ((typing || focusInCard) && attempts < 4) {
        scheduleMigration(id, 3000, attempts + 1);
        return;
      }
      setFading((prev) => new Set(prev).add(id));
      const t2 = window.setTimeout(() => {
        timersRef.current.delete(id);
        setLingering((prev) => { const n = new Set(prev); n.delete(id); return n; });
        setFading((prev) => { const n = new Set(prev); n.delete(id); return n; });
      }, 400);
      timersRef.current.set(id, t2);
    }, delay);
    timersRef.current.set(id, t);
  }, [cancelMigration]);
  useEffect(() => {
    const timers = timersRef.current;
    return () => { for (const t of timers.values()) window.clearTimeout(t); timers.clear(); };
  }, []);
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = new Map(trends.map((t) => [t.id, t.state]));
    if (!prev) return;
    for (const t of trends) {
      const before = prev.get(t.id);
      if (before == null || before === t.state) continue;
      if (before !== "salva" && t.state === "salva") {
        setLingering((p) => new Set(p).add(t.id));
        scheduleMigration(t.id, TREND_LINGER_MS);
      } else if (before !== "descartada" && t.state === "descartada") {
        // Descartar também sai com fade curto, sem o grid pular de uma vez.
        setLingering((p) => new Set(p).add(t.id));
        scheduleMigration(t.id, 350);
      }
    }
  }, [trends, scheduleMigration]);

  const fresh = freshAll.filter(matchesFilter);
  // Card recém-salvo/descartado ainda aparece no grid enquanto conclui.
  const lingeringCards = trends.filter((t) => lingering.has(t.id) && matchesFilter(t)
    && !isShortTrend(t)
    && !fresh.some((f) => f.id === t.id));
  const gridCards = [...fresh, ...lingeringCards]
    .sort((a, b) => trends.indexOf(a) - trends.indexOf(b));
  const saved = savedAll.filter((t) => matchesFilter(t) && !lingering.has(t.id));

  const byVideoId = useMemo(() => new Map(transcriptions.map((tr) => [tr.videoId, tr])), [transcriptions]);
  // Transcrições de vídeos fora do lote atual (URL colada, lote antigo):
  // continuam acessíveis aqui, sem duplicar as que já estão nos cards.
  const trendVideoIds = useMemo(() => new Set(trends.map((t) => youtubeId(t.url)).filter(Boolean)), [trends]);
  const library = useMemo(() => transcriptions.filter((tr) => !trendVideoIds.has(tr.videoId)), [transcriptions, trendVideoIds]);
  // Pedidos de transcrição de URL colada (sem card de tendência): o estado
  // trabalhando/erro aparece aqui também, não só na sidebar.
  const orphanRequests = useMemo(() => {
    const seen = new Set<string>();
    const out: { videoId: string; title: string; status: "working" | "error"; error: string }[] = [];
    for (const r of requests) {
      if (r.type !== "transcricao_roteiro") continue;
      const vid = r.payload.match(/video_id:\s*([A-Za-z0-9_-]{6,20})/)?.[1] ?? youtubeId(r.payload);
      if (!vid || seen.has(vid) || trendVideoIds.has(vid) || byVideoId.has(vid)) continue;
      if (r.status === "recebido" || r.status === "trabalhando") {
        seen.add(vid);
        out.push({ videoId: vid, title: r.payload.match(/Título \(card\):\s*(.+)/)?.[1] ?? "Vídeo colado para transcrever", status: "working", error: "" });
      } else if (r.status === "erro") {
        seen.add(vid);
        out.push({ videoId: vid, title: r.payload.match(/Título \(card\):\s*(.+)/)?.[1] ?? "Vídeo colado para transcrever", status: "error", error: r.result || r.progress });
      }
    }
    return out;
  }, [requests, trendVideoIds, byVideoId]);

  const renderTrendCard = (t: Trend) => {
    const vid = youtubeId(t.url);
    const st = transcribeStateFor(vid, requests);
    return <TrendCardPanel key={t.url || `id-${t.id}`} t={t} mut={mut}
      transcription={(vid && byVideoId.get(vid)) || null}
      transcribeStatus={st.status} transcribeError={st.error}
      lingering={lingering.has(t.id) && t.state === "salva"}
      fading={fading.has(t.id)} goQuadro={goQuadro} />;
  };
  const gridCls = "grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-3 @7xl:grid-cols-4";

  return (
    <Section title="Vídeos em alta no seu nicho" hint={`Nicho: ${settings.niche} · região ${settings.region}. Só vídeos longos — Shorts ficam fora das sugestões. O score estima a oportunidade para o seu canal.`}
      action={<button type="button" className={ghostCls} onClick={goQuadro}><LayoutGrid size={15} /> Quadro de ideias ({ideasCount})</button>}>
      <div ref={rootRef} className="space-y-3">
      <TrendSearchForm niche={settings.niche} manualSearchActive={manualSearchActive}
        onManualSearchStart={onManualSearchStart} onManualSearchAttach={onManualSearchAttach} onManualSearchFail={onManualSearchFail} />
      <TranscribeUrlForm mut={mut} />
      {trends.length > 0 && (
        <label className="block">
          <span className="sr-only">Filtrar tendências exibidas</span>
          <input data-focus-key="ideias-filtro" className={inputCls} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar os cards exibidos…" />
        </label>
      )}
      {gridCards.length > 0 && (
        <h3 className="flex flex-wrap items-center gap-2 pt-1 text-base font-bold tracking-tight text-[var(--text)] sm:text-lg">
          Novas para avaliar
          <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-[#F0F3F2] px-2 py-0.5 text-xs font-semibold text-[#3D3742]">{fresh.length}</span>
          {savedAll.length > 0 && (
            <span className="text-sm font-medium text-[var(--dim)]">
              As já salvas estão em “Salvas / histórico”, no fim da página.
            </span>
          )}
        </h3>
      )}
      {gridCards.length === 0
        ? <Empty>{filter
            ? "Nenhuma tendência nova bate com o filtro."
            : trends.length
              ? <>Nenhuma tendência nova no grid. {savedAll.length > 0
                  ? <>As referências já salvas estão em <strong>Salvas / histórico</strong>, no fim da página.</>
                  : "Busque novas tendências acima para encher o grid de novo."}</>
              : <>Ainda não há tendências coletadas. Toque em <strong>Buscar tendências com a IA</strong> — o agente procura os vídeos em alta do nicho (pela API oficial do YouTube quando o Google estiver conectado) e os cards aparecem aqui. A busca também roda todo dia automaticamente.</>}</Empty>
        : <div className={gridCls}>{gridCards.map(renderTrendCard)}</div>}
      {orphanRequests.length > 0 && (
        <div className="grid items-start gap-3 @xl:grid-cols-2 @3xl:grid-cols-3">
          {orphanRequests.map((o) => (
            <article key={o.videoId} className={`${cardCls} space-y-2`}>
              <h4 className="font-bold leading-snug">{o.title}</h4>
              <p className="text-sm text-[var(--dim)]">
                <a className="inline-flex items-center gap-1 font-bold text-[#3D3742]" href={`https://www.youtube.com/watch?v=${o.videoId}`} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={13} /></a>
              </p>
              <TranscriptionBlock url={`https://www.youtube.com/watch?v=${o.videoId}`} title={o.title} channel=""
                tr={null} status={o.status} errorMessage={o.error} mut={mut} />
            </article>
          ))}
        </div>
      )}
      {library.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold tracking-tight text-[var(--text)]">Transcrições e roteiros salvos</h3>
            <span className="rounded-full bg-[#F0F3F2] px-2.5 py-0.5 text-xs font-semibold text-[#3D3742]">{library.length}</span>
            <span className="text-sm font-medium text-[#3D3742]">Vídeos transcritos fora do lote atual de tendências.</span>
          </div>
          <div className="grid items-start gap-3 @xl:grid-cols-2 @3xl:grid-cols-3">
            {library.map((tr) => {
              const st = transcribeStateFor(tr.videoId, requests);
              return (
                <article key={tr.id} className={`${cardCls} space-y-2`}>
                  <h4 className="font-bold leading-snug">{tr.title || tr.scriptTitle || "Vídeo transcrito"}</h4>
                  <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--dim)]">
                    {tr.channel && <span>{tr.channel}</span>}
                    <span>{fmtDateTime(tr.updatedAt)}</span>
                    {tr.url && <a className="inline-flex items-center gap-1 font-bold text-[#3D3742]" href={tr.url} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={13} /></a>}
                  </p>
                  <TranscriptionBlock url={tr.url} title={tr.title || "vídeo transcrito"} channel={tr.channel}
                    tr={tr} status={st.status} errorMessage={st.error} mut={mut} />
                </article>
              );
            })}
          </div>
        </div>
      )}
      {saved.length > 0 && (
        <BaseAccordion id="salvas" title="Salvas / histórico" count={saved.length}
          hint="Referências que você já mandou para o quadro — fora do grid de novas tendências. Abra quando quiser rever."
          open={salvasOpen} onToggle={() => setSalvasOpen((p) => !p)}>
          <div className={gridCls}>{saved.map(renderTrendCard)}</div>
        </BaseAccordion>
      )}
      </div>
    </Section>
  );
}

/** Tempo que o card recém-salvo conclui no grid antes de migrar ao histórico. */
const TREND_LINGER_MS = 4500;

const IDEA_STATUSES = ["nova", "aprovada", "roteiro", "gravando", "publicada"] as const;
const IDEA_STATUS_LABELS: Record<string, string> = {
  nova: "Nova", aprovada: "Aprovada", roteiro: "Roteiro", gravando: "Gravando", publicada: "Publicada",
};
type Idea = State["ideas"][number];
/** Status em aberto para gravar: ficam no grid principal do quadro. */
const IDEA_OPEN_STATUSES = ["nova", "aprovada", "roteiro", "gravando"] as const;
/** Tempo que o card recém-publicado fica no lugar antes de migrar ao histórico. */
const IDEA_LINGER_MS = 7000;

/** A ideia já tem roteiro completo salvo nas notas (gerado dela ou recriado). */
function ideaHasScript(notes: string): boolean {
  return notes.includes("ROTEIRO GERADO A PARTIR DA IDEIA")
    || notes.includes("Roteiro recriado (adaptado ao canal");
}

/** Estado do pedido de roteiro de uma ideia, a partir da sidebar de pedidos. */
function ideaScriptStateFor(ideaId: number, requests: State["requests"]): { status: "none" | "working" | "error"; error: string } {
  const mine = requests.filter((r) => r.type === "roteiro_ideia" && r.payload.includes(`idea_id: ${ideaId}\n`));
  if (mine.some((r) => r.status === "recebido" || r.status === "trabalhando")) return { status: "working", error: "" };
  const latest = mine[0];
  if (latest?.status === "erro") return { status: "error", error: latest.result || latest.progress };
  return { status: "none", error: "" };
}

type ThumbPose = State["thumbPoses"][number];
type Thumbnail = State["thumbnails"][number];
type ThumbReference = State["thumbReferences"][number];
type ThumbRequestState = { working: boolean; refazerSlots: number[]; error: string };
const THUMB_POSE_LIMIT = 6;
const THUMB_IMAGE_MAX_BYTES = 8_000_000;

/** Estado dos pedidos de thumbnail de uma ideia, a partir da sidebar. */
function thumbRequestStateFor(ideaId: number, requests: State["requests"]): ThumbRequestState {
  const mine = requests.filter((r) => (r.type === "thumbnails" || r.type === "thumbnail_refazer")
    && r.payload.includes(`idea_id: ${ideaId}\n`));
  const active = mine.filter((r) => r.status === "recebido" || r.status === "trabalhando");
  const refazerSlots = active.filter((r) => r.type === "thumbnail_refazer")
    .map((r) => Number(r.payload.match(/thumb_slot: (\d+)\n/)?.[1] ?? 0)).filter((s) => s >= 1 && s <= 3);
  const latest = mine[0];
  return {
    working: active.length > 0,
    refazerSlots,
    error: !active.length && latest?.status === "erro" ? (latest.result || latest.progress) : "",
  };
}

/** Título da ideia + alternativas do roteiro salvas nas notas (se houver). */
function suggestedTitlesClient(title: string, notes: string): string[] {
  const out = [title.trim()];
  const block = notes.match(/ALTERNATIVAS?\s*:?\s*\n?([\s\S]{0,900})/i)?.[1]
    ?? notes.match(/t[ií]tulos alternativos\s*:?\s*\n?([\s\S]{0,900})/i)?.[1] ?? "";
  for (const line of block.split("\n")) {
    const clean = line.replace(/^\s*(?:\d+[).:-]|[-•*])\s*/, "").replace(/^["“]|["”]$/g, "").trim();
    if (clean.length < 8 || clean.length > 120) continue;
    if (/^(BLOCO|PARA PUBLICAR|T[ÍI]TULO SUGERIDO|ROTEIRO COMPLETO|ROTEIRO GERADO|COMO LER|DESCRI[ÇC][ÃA]O|TAGS|CAP[ÍI]TULOS|CTA\b|---|\[)/i.test(clean)) break;
    if (!out.some((t) => t.toLowerCase() === clean.toLowerCase())) out.push(clean);
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * Prepara a foto para subir: valida tipo/tamanho e, se for grande,
 * otimiza no aparelho (máx. 1280px, JPEG) antes de enviar — a pose fica
 * leve no painel e o agente baixa rápido. Sem otimização possível, sobe
 * o arquivo original dentro do limite.
 */
async function prepareThumbImage(file: File): Promise<{ dataBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" }> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Formato não aceito: envie JPG, PNG ou WebP.");
  }
  if (file.size > THUMB_IMAGE_MAX_BYTES) {
    throw new Error("Imagem maior que 8 MB. Envie uma versão menor (JPG/PNG/WebP).");
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    if (scale < 1 || file.size > 700_000) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx2d = canvas.getContext("2d");
      if (ctx2d) {
        ctx2d.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
        if (blob && blob.size < file.size) {
          const { dataBase64 } = await fileToBase64(blob);
          return { dataBase64, mimeType: "image/jpeg" };
        }
      }
    }
    bitmap.close();
  } catch { /* sem otimização neste aparelho: sobe o original */ }
  const { dataBase64, mimeType } = await fileToBase64(file);
  return { dataBase64, mimeType: mimeType as "image/jpeg" | "image/png" | "image/webp" };
}

function thumbDownloadName(ideaTitle: string, t: Thumbnail): string {
  const slug = ideaTitle.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "video";
  const ext = t.contentType === "image/png" ? "png" : t.contentType === "image/webp" ? "webp" : "jpg";
  return `thumb-${slug}-opcao${t.slot}-v${t.version}.${ext}`;
}

/** Feedback de uma thumb: rascunho próprio, sobrevive a refresh silencioso. */
const ThumbFeedback = memo(function ThumbFeedback({ ideaId, slot, working, disabled, mut }: {
  ideaId: number; slot: number; working: boolean; disabled: boolean; mut: Mut;
}) {
  const [feedback, setFeedback] = useDraftState(`thumb-feedback-${ideaId}-${slot}`, "");
  const [error, setError] = useState("");
  const refazer = mut((fb: string) => api.refazerThumbnail({ ideaId, slot, feedback: fb }));
  const busy = working || refazer.isPending;
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-bold text-[#3D3742]" htmlFor={`thumb-feedback-${ideaId}-${slot}`}>
        Feedback da Opção {slot}
      </label>
      <textarea id={`thumb-feedback-${ideaId}-${slot}`} data-focus-key={`thumb-feedback-${ideaId}-${slot}`}
        {...FIELDS.refazerThumbnail.feedback}
        className={inputCls} rows={2} value={feedback}
        onChange={(e) => { setFeedback(e.target.value); setError(""); }}
        placeholder="Ex.: troca o texto para “SEM PAGAR NADA”, mais zoom no rosto…" />
      {error && <p className="text-xs font-medium text-[#B42318]">{error}</p>}
      <button type="button" className={chipBtnCls} disabled={busy || disabled}
        aria-label={busy ? `Refazendo a thumbnail Opção ${slot} em segundo plano` : `Refazer a thumbnail Opção ${slot} com meu feedback`}
        onClick={() => {
          const fb = feedback.trim();
          if (!fb) { setError("Escreva o que mudar nesta thumb antes de refazer."); return; }
          refazer.mutate(fb, { onSuccess: () => setFeedback((p) => (p.trim() === fb ? "" : p)) });
        }}>
        {busy
          ? <><LoaderCircle size={13} className="animate-spin" /> Refazendo…</>
          : <><RefreshCw size={13} /> Refazer com meu feedback</>}
      </button>
      {disabled && !busy && (
        <span className="block text-xs text-[var(--dim)]">Selecione uma pose para poder refazer.</span>
      )}
    </div>
  );
});

/** Uma pose da biblioteca: selecionar para a ideia, substituir ou remover. */
const PoseTile = memo(function PoseTile({ pose, selected, busy, onToggle, onReplace, onRemove }: {
  pose: ThumbPose; selected: boolean; busy: boolean;
  onToggle: () => void; onReplace: () => void; onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className={`overflow-hidden rounded-2xl bg-[#F7F8F7] ring-2 transition-[box-shadow] duration-200 ${selected ? "ring-[var(--accent)]" : "ring-[#E3E6E5]"}`}>
      <button type="button" onClick={onToggle} aria-pressed={selected} disabled={busy}
        aria-label={`${selected ? "Desmarcar" : "Selecionar"} pose ${pose.id} para esta ideia`}
        className="relative block w-full">
        <StableImg key={pose.id} src={pose.imageUrl} alt={pose.label || `Pose ${pose.id} da biblioteca`}
          className="aspect-square w-full object-cover" />
        <span aria-hidden="true"
          className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-white shadow transition-opacity duration-200 ${selected ? "bg-[var(--accent)] opacity-100" : "bg-black/35 opacity-70"}`}>
          <Check size={14} />
        </span>
        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-semibold text-white">
          {selected ? "Usando" : "Fora"}
        </span>
      </button>
      <div className="flex flex-col gap-1 p-1.5">
        <button type="button" className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#F0F3F2] px-2 py-1.5 text-[11px] font-bold text-[#3D3742] transition hover:bg-white disabled:opacity-50"
          disabled={busy} onClick={onReplace} aria-label={`Substituir a pose ${pose.id} por outra foto`}>
          <RefreshCw size={12} /> Trocar
        </button>
        {confirming ? (
          <button type="button" className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-2 py-1.5 text-[11px] font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
            disabled={busy} onClick={() => { setConfirming(false); onRemove(); }}
            aria-label={`Confirmar remoção da pose ${pose.id} da biblioteca`}>
            Confirmar?
          </button>
        ) : (
          <button type="button" className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#F0F3F2] px-2 py-1.5 text-[11px] font-bold text-[#3D3742] transition hover:bg-white disabled:opacity-50"
            disabled={busy} onClick={() => setConfirming(true)}
            aria-label={`Remover a pose ${pose.id} da biblioteca`}>
            <Trash2 size={12} /> Remover
          </button>
        )}
      </div>
    </div>
  );
});

/**
 * Seção Thumbnails de uma ideia aprovada: biblioteca de poses (global,
 * até 6) com seleção por ideia, thumb de referência opcional para
 * remodelar, campo "Instruções para o agente" (texto/estilo, salvo por
 * ideia e enviado junto ao gerar), botão de criar as 3 opções A/B, as
 * thumbs lado a lado com download/favorita, feedback por thumb e
 * histórico de versões.
 * Tudo isolado neste componente: upload/feedback/geração não piscam os
 * cards vizinhos nem perdem digitação em refresh em segundo plano.
 */
const ThumbnailSection = memo(function ThumbnailSection({ idea, poses, selectedPoseIds, thumbs, reference, thumbState, mut, wide = false }: {
  idea: Idea; poses: ThumbPose[]; selectedPoseIds: number[]; thumbs: Thumbnail[];
  reference: ThumbReference | null; thumbState: ThumbRequestState; mut: Mut; wide?: boolean;
}) {
  const uploadPose = mut((a: { dataBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp"; replaceId?: number; ideaId: number }) => api.uploadThumbPose(a));
  const deletePose = mut((id: number) => api.deleteThumbPose({ id }));
  const setSelection = mut((a: { ideaId: number; poseId: number; selected: boolean }) => api.setIdeaPoseSelection(a));
  const uploadReference = mut((a: { ideaId: number; dataBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" }) => api.uploadThumbReference(a));
  const deleteReference = mut((ideaId: number) => api.deleteThumbReference({ ideaId }));
  const create = mut(() => api.createThumbnails({ ideaId: idea.id }));
  // Salvamento automático das instruções: sem toast (o estado aparece
  // junto do campo — "Salvando…/Salvo nesta ideia/Não salvou agora"),
  // só invalida o estado para a ideia ficar sincronizada.
  const queryClient = useQueryClient();
  const saveInstructions = useMutation({
    mutationFn: (text: string) => api.saveThumbInstructions({ ideaId: idea.id, instructions: text }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["state"] }); },
    onError: () => { /* erro mostrado inline junto do campo */ },
  });
  const favorite = mut((a: { id: number; favorite: boolean }) => api.setFavoriteThumbnail(a));
  const deleteThumb = mut((id: number) => api.deleteThumbnail({ id }));

  const fileRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<{ kind: "pose-new" | "pose-replace" | "reference"; poseId?: number }>({ kind: "pose-new" });
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [historyOpen, setHistoryOpen] = useDraftState(`thumb-historico-${idea.id}`, false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Instruções para o agente: rascunho local (sobrevive a refresh
  // silencioso e a fechar/reabrir o modal sem perder digitação/foco) +
  // salvamento automático na ideia após uma pausa de digitação. O valor
  // salvo no servidor é a fonte ao gerar; o rascunho só vence enquanto
  // está sendo editado.
  const [instructions, setInstructions] = useDraftState(`thumb-instrucoes-${idea.id}`, idea.thumbInstructions);
  // Id único por instância (card e modal compartilham o rascunho pela
  // chave acima, mas nunca o id do DOM).
  const instructionsFieldId = useId();
  const savedInstructionsRef = useRef(idea.thumbInstructions);
  const instructionsRef = useRef(instructions);
  instructionsRef.current = instructions;
  const [instructionsSave, setInstructionsSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [starting, setStarting] = useState(false);
  const persistInstructions = async (text: string): Promise<boolean> => {
    if (text === savedInstructionsRef.current) return true;
    setInstructionsSave("saving");
    try {
      await saveInstructions.mutateAsync(text);
      savedInstructionsRef.current = text;
      setInstructionsSave("saved");
      return true;
    } catch {
      setInstructionsSave("error");
      return false;
    }
  };
  const persistInstructionsRef = useRef(persistInstructions);
  persistInstructionsRef.current = persistInstructions;
  useEffect(() => {
    if (instructions === savedInstructionsRef.current) return;
    const t = setTimeout(() => { void persistInstructionsRef.current(instructions); }, 900);
    return () => clearTimeout(t);
  }, [instructions]);
  // Valor salvo mudou por fora (outra tela/aparelho): adota sem atropelar
  // uma edição em andamento — se o rascunho difere do último salvo, ele
  // continua e o salvamento automático grava por cima.
  useEffect(() => {
    if (idea.thumbInstructions === savedInstructionsRef.current) return;
    if (instructionsRef.current === savedInstructionsRef.current) {
      setInstructions(idea.thumbInstructions);
    }
    savedInstructionsRef.current = idea.thumbInstructions;
  }, [idea.thumbInstructions, setInstructions]);

  const pickFile = (target: { kind: "pose-new" | "pose-replace" | "reference"; poseId?: number }) => {
    targetRef.current = target;
    setUploadError("");
    fileRef.current?.click();
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const image = await prepareThumbImage(file);
      const target = targetRef.current;
      if (target.kind === "reference") {
        await uploadReference.mutateAsync({ ideaId: idea.id, ...image });
      } else {
        await uploadPose.mutateAsync({ ...image, ideaId: idea.id, ...(target.kind === "pose-replace" ? { replaceId: target.poseId } : {}) });
      }
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Não consegui subir a imagem. Tente de novo.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const titles = suggestedTitlesClient(idea.title, idea.notes);
  const latestBySlot = [1, 2, 3].map((slot) => {
    const versions = thumbs.filter((t) => t.slot === slot).sort((a, b) => b.version - a.version);
    return { slot, latest: versions[0] ?? null, older: versions.slice(1) };
  });
  const hasThumbs = latestBySlot.some((s) => s.latest);
  const olderCount = latestBySlot.reduce((n, s) => n + s.older.length, 0);
  const noPoses = poses.length === 0;
  const noneSelected = !noPoses && selectedPoseIds.length === 0;
  const working = thumbState.working || create.isPending;
  const poseBusy = uploading || uploadPose.isPending || deletePose.isPending || setSelection.isPending;

  return (
    <section aria-label={`Thumbnails de ${idea.title}`}
      className="space-y-3 rounded-3xl bg-[#F7F8F7] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="flex items-center gap-1.5 text-base font-bold text-[var(--text)]">
          <ImagePlus size={17} className="text-[var(--accent)]" /> Thumbnails
        </h4>
        {working ? (
          <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F3F2] px-2.5 py-1 text-xs font-semibold text-[#3D3742]">
            <LoaderCircle size={12} className="animate-spin text-[var(--accent)]" /> Gerando em segundo plano…
          </span>
        ) : hasThumbs ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E2F3E8] px-2.5 py-1 text-xs font-semibold text-[#1E7A45]">
            <Check size={12} /> Prontas para baixar
          </span>
        ) : noPoses ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F3F2] px-2.5 py-1 text-xs font-semibold text-[#3D3742]">
            Suba suas poses para começar
          </span>
        ) : null}
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">Títulos sugeridos</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {titles.map((t) => (
            <span key={t} className="rounded-full bg-[#F0F3F2] px-2.5 py-1 text-xs font-bold text-[#3D3742]">{t}</span>
          ))}
        </div>
        {titles.length < 2 && (
          <p className="mt-1.5 text-xs text-[var(--dim)]">Sem alternativas salvas no roteiro — o agente propõe os títulos-base a partir deste.</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
            Suas poses ({poses.length}/{THUMB_POSE_LIMIT})
          </p>
          <p className="text-xs text-[var(--dim)]">Toque numa pose para usar ou tirar desta ideia.</p>
        </div>
        <div className={`grid grid-cols-3 gap-2 ${wide ? "sm:grid-cols-6" : ""}`}>
          {poses.map((pose) => (
            <PoseTile key={pose.id} pose={pose} busy={poseBusy}
              selected={selectedPoseIds.includes(pose.id)}
              onToggle={() => setSelection.mutate({ ideaId: idea.id, poseId: pose.id, selected: !selectedPoseIds.includes(pose.id) })}
              onReplace={() => pickFile({ kind: "pose-replace", poseId: pose.id })}
              onRemove={() => deletePose.mutate(pose.id)} />
          ))}
          {poses.length < THUMB_POSE_LIMIT && (
            <button type="button" disabled={uploading} onClick={() => pickFile({ kind: "pose-new" })}
              aria-label="Subir uma foto de pose para a biblioteca"
              className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#D8DDDB] bg-[#F7F8F7] px-2 text-center text-xs font-semibold text-[#3D3742] transition hover:bg-[#F7F8F7] disabled:opacity-50">
              {uploading ? <LoaderCircle size={20} className="animate-spin" /> : <ImagePlus size={20} />}
              {uploading ? "Subindo…" : noPoses ? "Subir primeira pose" : "Subir pose"}
            </button>
          )}
        </div>
        <p className="flex items-start gap-1.5 text-xs leading-snug text-[var(--dim)]">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[var(--accent)]" />
          <span>
            JPG, PNG ou WebP, até 8 MB por foto (otimizada ao guardar). As fotos ficam guardadas só neste painel,
            na biblioteca de poses reutilizável entre ideias, e só são usadas pelo agente para gerar as thumbs aqui dentro.
            Remover uma pose apaga da biblioteca para todas as ideias; as thumbs já geradas ficam.
          </span>
        </p>
        {uploadError && <p className="text-xs font-medium text-[#B42318]" role="alert">{uploadError}</p>}
      </div>

      <div className="space-y-2 rounded-2xl bg-white p-3">
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">Thumb de referência (opcional)</p>
        {reference ? (
          <div className="flex flex-wrap items-start gap-3">
            <StableImg key={reference.id} src={reference.imageUrl} alt="Thumb de referência guardada para remodelar"
              className="aspect-video w-44 max-w-full rounded-xl object-cover" />
            <div className="min-w-44 flex-1 space-y-2">
              <p className="text-xs leading-snug text-[var(--dim)]">
                O agente remodela a composição/estilo desta referência com o seu rosto e o seu título —
                sem cópia idêntica e sem texto ou marca de outro canal.
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={chipBtnCls} disabled={uploading}
                  onClick={() => pickFile({ kind: "reference" })} aria-label="Trocar a thumb de referência desta ideia">
                  <RefreshCw size={13} /> Trocar referência
                </button>
                <button type="button" className={chipBtnCls} disabled={deleteReference.isPending}
                  onClick={() => deleteReference.mutate(idea.id)} aria-label="Remover a thumb de referência desta ideia">
                  <Trash2 size={13} /> Remover
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={chipBtnCls} disabled={uploading}
              onClick={() => pickFile({ kind: "reference" })} aria-label="Subir uma thumb de referência para remodelar">
              <ImagePlus size={13} /> Subir referência
            </button>
            <p className="min-w-44 flex-1 text-xs leading-snug text-[var(--dim)]">
              Viu uma thumb que funciona? Suba aqui (JPG/PNG/WebP, até 8 MB) e o agente remodela a
              composição/estilo com o seu rosto e título. Sem referência, as thumbs nascem dos títulos.
            </p>
          </div>
        )}
      </div>

      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
        aria-label="Escolher imagem de pose ou referência"
        onChange={(e) => { void onFile(e.target.files?.[0]); }} />

      <div className="space-y-1.5 rounded-2xl bg-white p-3">
        <label className="block text-xs font-bold uppercase tracking-wide text-[var(--dim)]"
          htmlFor={instructionsFieldId}>
          Instruções para o agente
        </label>
        <textarea id={instructionsFieldId} data-focus-key={`thumb-instrucoes-${idea.id}`}
          {...FIELDS.saveThumbInstructions.instructions}
          className={inputCls} rows={2} value={instructions}
          aria-describedby={`${instructionsFieldId}-ajuda`}
          onChange={(e) => { setInstructions(e.target.value); setInstructionsSave("idle"); }}
          onBlur={() => { void persistInstructions(instructionsRef.current); }}
          placeholder="Ex.: texto grande “IA EM 2027”, fundo escuro, seta vermelha, sem logo" />
        <p id={`${instructionsFieldId}-ajuda`} className="text-xs leading-snug text-[var(--dim)]">
          Texto das thumbs e estilo, do seu jeito: ao gerar, as instruções vão junto e valem para as
          3 variantes, junto da referência e das poses. Ficam salvas nesta ideia para a próxima geração —
          é só editar.{" "}
          {instructionsSave === "saving" && <span role="status" className="font-bold text-[#3D3742]">Salvando…</span>}
          {instructionsSave === "saved" && <span role="status" className="font-bold text-[#1E7A45]">Salvo nesta ideia.</span>}
          {instructionsSave === "error" && (
            <span role="alert" className="font-bold text-[var(--accent)]">
              Não salvou agora — o texto continua aqui; tente de novo em instantes.
            </span>
          )}
        </p>
      </div>

      <div className="space-y-1.5">
        <button type="button" className={btnCls} disabled={working || starting || noPoses || noneSelected}
          aria-label={working ? "Gerando as 3 thumbnails em segundo plano" : `Criar 3 thumbs de teste A/B para ${idea.title}`}
          onClick={() => {
            // Garante as instruções salvas antes de gerar: o pedido lê o
            // texto guardado na ideia. Se não salvar, não gera com texto
            // velho — o erro aparece junto do campo.
            void (async () => {
              setStarting(true);
              try {
                if (await persistInstructions(instructionsRef.current)) {
                  create.mutate(undefined as never);
                }
              } finally {
                setStarting(false);
              }
            })();
          }}>
          {working
            ? <><LoaderCircle size={15} className="animate-spin" /> Gerando as 3 thumbs…</>
            : thumbState.error && !hasThumbs
              ? <><RefreshCw size={15} /> Tentar criar de novo</>
              : hasThumbs
                ? <><Sparkles size={15} /> Gerar novas 3 opções (A/B)</>
                : <><Sparkles size={15} /> Criar 3 thumbs (teste A/B)</>}
        </button>
        {noPoses && (
          <p className="text-xs leading-snug text-[var(--dim)]">
            Suba pelo menos uma foto do seu rosto/pose acima para liberar a criação — sem a sua foto,
            nada de rosto inventado no seu lugar.
          </p>
        )}
        {noneSelected && (
          <p className="text-xs leading-snug text-[var(--dim)]">
            Nenhuma pose selecionada para esta ideia: toque numa pose da biblioteca para selecionar.
          </p>
        )}
        {working && (
          <p className="text-xs leading-snug text-[var(--dim)]" role="status">
            O agente está criando as thumbs em segundo plano — acompanhe na sidebar de pedidos e continue
            usando o painel. Elas aparecem aqui lado a lado quando ficarem prontas.
          </p>
        )}
        {!working && thumbState.error && (
          <p className="text-xs leading-snug text-[var(--dim)]">
            Não deu para gerar: <span className="font-medium text-[#3D3742]">{thumbState.error}</span>
          </p>
        )}
        <p className="text-xs leading-snug text-[var(--dim)]">
          1280×720, composições diferentes (pose, texto e cor de acento). Nada publica no YouTube daqui:
          você baixa o arquivo e sobe manualmente.
        </p>
      </div>

      {hasThumbs && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {latestBySlot.map(({ slot, latest }) => (
              <div key={slot} className="min-w-0 space-y-1.5">
                {latest ? (
                  <>
                    <div className="relative overflow-hidden rounded-xl">
                      <StableImg key={latest.id} src={latest.imageUrl} alt={`Thumbnail Opção ${slot} versão ${latest.version} de ${idea.title}`}
                        className="aspect-video w-full object-cover" />
                      {latest.favorite && (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-white shadow">
                          <Star size={11} fill="currentColor" /> Favorita
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#3D3742]">Opção {slot} · v{latest.version}</p>
                    {latest.thumbText && <p className="break-words text-xs font-bold text-[#3D3742]">“{latest.thumbText}”</p>}
                    {latest.titleUsed && <p className="break-words text-xs leading-snug text-[var(--dim)]">{latest.titleUsed}</p>}
                    {latest.feedback && (
                      <p className="break-words text-xs leading-snug text-[var(--dim)]">Feedback aplicado: {latest.feedback}</p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      <a className={chipBtnCls} href={latest.imageUrl} download={thumbDownloadName(idea.title, latest)}
                        aria-label={`Baixar a thumbnail Opção ${slot} versão ${latest.version}`}>
                        <Download size={13} /> Baixar
                      </a>
                      <button type="button" className={chipBtnCls} disabled={favorite.isPending}
                        aria-pressed={latest.favorite}
                        aria-label={latest.favorite ? `Desmarcar a Opção ${slot} como favorita` : `Marcar a Opção ${slot} como favorita`}
                        onClick={() => favorite.mutate({ id: latest.id, favorite: !latest.favorite })}>
                        <Star size={13} fill={latest.favorite ? "currentColor" : "none"} className={latest.favorite ? "text-[var(--accent)]" : ""} />
                        {latest.favorite ? "Favorita" : "Favoritar"}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center rounded-xl border-2 border-dashed border-[#D8DDDB] bg-[#F7F8F7] px-2 text-center text-xs font-bold text-[var(--dim)]">
                    Opção {slot} ainda não gerada
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className={`grid gap-3 ${wide ? "md:grid-cols-3" : ""}`}>
            {latestBySlot.filter((s) => s.latest).map(({ slot }) => (
              <ThumbFeedback key={slot} ideaId={idea.id} slot={slot} mut={mut}
                working={thumbState.refazerSlots.includes(slot)}
                disabled={noPoses || noneSelected} />
            ))}
          </div>
          {olderCount > 0 && (
            <div>
              <button type="button" className={chipBtnCls} aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((p) => !p)}
                aria-label={`${historyOpen ? "Recolher" : "Ver"} versões anteriores das thumbnails de ${idea.title}`}>
                <History size={13} /> Versões anteriores ({olderCount})
                <ChevronDown size={13} aria-hidden="true" className={`transition-transform duration-300 motion-reduce:transition-none ${historyOpen ? "rotate-180" : ""}`} />
              </button>
              <div aria-hidden={!historyOpen || undefined} inert={!historyOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${historyOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="min-h-0 overflow-hidden">
                  <div className="space-y-2 pt-2">
                    {latestBySlot.flatMap(({ slot, older }) => older.map((t) => (
                      <div key={t.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
                        <StableImg key={t.id} src={t.imageUrl} alt={`Thumbnail Opção ${slot} versão ${t.version} de ${idea.title}`}
                          className="aspect-video w-28 rounded-lg object-cover" />
                        <div className="min-w-36 flex-1">
                          <p className="text-xs font-semibold text-[#3D3742]">
                            Opção {slot} · v{t.version}{t.favorite ? " · favorita" : ""}
                          </p>
                          {t.thumbText && <p className="break-words text-xs font-bold text-[#3D3742]">“{t.thumbText}”</p>}
                          {t.titleUsed && <p className="break-words text-xs text-[var(--dim)]">{t.titleUsed}</p>}
                          {t.feedback && <p className="break-words text-xs text-[var(--dim)]">Feedback: {t.feedback}</p>}
                          <p className="text-xs text-[var(--dim)]">{fmtDateTime(t.createdAt)}</p>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <a className={chipBtnCls} href={t.imageUrl} download={thumbDownloadName(idea.title, t)}
                            aria-label={`Baixar a thumbnail Opção ${slot} versão ${t.version}`}>
                            <Download size={13} /> Baixar
                          </a>
                          <button type="button" className={chipBtnCls} disabled={favorite.isPending} aria-pressed={t.favorite}
                            aria-label={t.favorite ? `Desmarcar a Opção ${slot} v${t.version} como favorita` : `Marcar a Opção ${slot} v${t.version} como favorita`}
                            onClick={() => favorite.mutate({ id: t.id, favorite: !t.favorite })}>
                            <Star size={13} fill={t.favorite ? "currentColor" : "none"} className={t.favorite ? "text-[var(--accent)]" : ""} />
                            {t.favorite ? "Favorita" : "Favoritar"}
                          </button>
                          {confirmDeleteId === t.id ? (
                            <button type="button" className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                              disabled={deleteThumb.isPending}
                              aria-label={`Confirmar apagar a thumbnail Opção ${slot} versão ${t.version}`}
                              onClick={() => { setConfirmDeleteId(null); deleteThumb.mutate(t.id); }}>
                              Confirmar apagar?
                            </button>
                          ) : (
                            <button type="button" className={chipBtnCls} disabled={deleteThumb.isPending}
                              aria-label={`Apagar a thumbnail Opção ${slot} versão ${t.version}`}
                              onClick={() => setConfirmDeleteId(t.id)}>
                              <Trash2 size={13} /> Apagar
                            </button>
                          )}
                        </div>
                      </div>
                    )))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
});

/**
 * Modal de trabalho de uma ideia aprovada: ocupa praticamente toda a
 * janela (tela cheia no celular) com roteiro, títulos e a seção
 * Thumbnails em layout confortável. Fechar (Esc, botão ou fundo) volta
 * ao quadro no mesmo lugar: a página atrás não rola nem remonta, e
 * atualização em segundo plano não derruba o modal nem a digitação.
 */
function IdeaWorkModal({ idea, effectiveStatus, onClose, children }: {
  idea: Idea; effectiveStatus: string; onClose: () => void; children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);
  // Portal no body: o card tem backdrop-blur, que vira containing block e
  // prenderia o position:fixed dentro do card em vez da janela inteira.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-zinc-900/30 sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Trabalhar na ideia ${idea.title}`}
        className="flex min-h-0 w-full max-w-[1400px] flex-col overflow-hidden bg-white shadow-xl sm:rounded-[28px]">
        <div className="flex items-start gap-3 border-b border-[#E3E6E5] px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={effectiveStatus} />
              <span className="text-xs font-bold text-[var(--dim)]">Roteiro aprovado — thumbnails e feedback aqui dentro</span>
            </div>
            <h3 className="mt-1 break-words text-lg font-bold leading-tight tracking-tight text-[var(--text)] sm:text-xl">{idea.title}</h3>
          </div>
          <button type="button" ref={closeRef} onClick={onClose}
            aria-label="Fechar o modal e voltar ao quadro"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#110E11] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-zinc-800">
            <X size={16} /> Fechar
          </button>
        </div>
        <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-safe sm:px-6">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Card de ideia compacto com accordion: por padrão mostra só título,
 * status, origem e um resumo de até 3 linhas — roteiro longo não estica
 * a coluna. Clicar abre, dentro do próprio card e com transição suave de
 * altura, o conteúdo completo (notas + roteiro), o link de referência
 * e as ações (copiar, gerar/refazer roteiro, mudar status, apagar);
 * clicar de novo recolhe.
 * Ideia "nova" ganha o botão "Gerar roteiro" — visível já no card
 * compacto e, expandido, ao lado de "Copiar conteúdo": cria o pedido ao
 * agente (sidebar), que escreve o roteiro completo de teleprompter a
 * partir das notas, salva na própria ideia e muda o status para
 * "aprovada". Gerando/erro aparecem só neste card, sem piscar os
 * vizinhos; aprovada com roteiro mostra "Refazer roteiro" discreto.
 * Card memoizado e isolado: expandir, copiar ou mudar o status mexe só
 * neste card — os vizinhos não piscam nem pulam, e o estado expandido
 * sobrevive a refresh em segundo plano (e até a recarregar a página).
 */
const IdeaCard = memo(function IdeaCard({ idea, effectiveStatus, onStatusChange, scriptStatus, scriptError, lingering, fading, mut, poses, selectedPoseIds, thumbs, reference, thumbState }: {
  idea: Idea; effectiveStatus: string;
  onStatusChange: (id: number, status: string) => void;
  scriptStatus: "none" | "working" | "error"; scriptError: string;
  lingering: boolean; fading: boolean; mut: Mut;
  poses: ThumbPose[]; selectedPoseIds: number[]; thumbs: Thumbnail[];
  reference: ThumbReference | null; thumbState: ThumbRequestState;
}) {
  const [expanded, setExpanded] = useDraftState(`quadro-card-${idea.id}`, false);
  const headerRef = useRef<HTMLButtonElement>(null);
  const update = mut((a: { id: number; status?: (typeof IDEA_STATUSES)[number]; notes?: string }) => api.updateIdea(a));
  const del = mut((id: number) => api.deleteIdea({ id }));
  const generate = mut((force: boolean) => api.generateIdeaScript({ id: idea.id, force }));
  const hasScript = ideaHasScript(idea.notes);
  const isGeneratedScript = idea.notes.includes("ROTEIRO GERADO A PARTIR DA IDEIA");
  // Resumo sem rótulos internos: as 3 linhas mostram conteúdo, não cabeçalho.
  const summary = idea.notes
    .replace(/^Análise da estrutura do vídeo de referência:\s*/, "")
    .replace(/^ROTEIRO GERADO A PARTIR DA IDEIA[^\n]*\n+/, "")
    .trim();
  const contentId = `idea-content-${idea.id}`;
  const collapse = () => { setExpanded(false); headerRef.current?.focus(); };
  // Modal de trabalho (só ideia aprovada): a seção Thumbnails vive num
  // lugar só por vez — no card expandido ou no modal — para o feedback
  // digitado nunca divergir entre duas cópias. Fechar devolve o foco ao
  // botão que abriu e o quadro continua exatamente onde estava.
  const [modalOpen, setModalOpen] = useState(false);
  const modalOpenerRef = useRef<HTMLElement | null>(null);
  const openModal = (e: { currentTarget: HTMLElement }) => {
    modalOpenerRef.current = e.currentTarget;
    setModalOpen(true);
  };
  const closeModal = useCallback(() => {
    setModalOpen(false);
    requestAnimationFrame(() => modalOpenerRef.current?.focus({ preventScroll: true }));
  }, []);
  const isApproved = effectiveStatus === "aprovada";
  const thumbSection = (wide: boolean) => (
    <ThumbnailSection idea={idea} poses={poses} selectedPoseIds={selectedPoseIds}
      thumbs={thumbs} reference={reference} thumbState={thumbState} mut={mut} wide={wide} />
  );

  // Otimismo local cobre o intervalo até o pedido aparecer no estado;
  // sai de cena quando o servidor confirma (trabalhando/erro) ou quando o
  // roteiro chega (status/notas mudam desde o clique).
  const [localWorking, setLocalWorking] = useState(false);
  const clickSnapshotRef = useRef<{ status: string; notesLength: number } | null>(null);
  useEffect(() => {
    if (scriptStatus !== "none") setLocalWorking(false);
  }, [scriptStatus]);
  useEffect(() => {
    const snap = clickSnapshotRef.current;
    if (localWorking && snap && (effectiveStatus !== snap.status || idea.notes.length !== snap.notesLength)) {
      setLocalWorking(false);
    }
  }, [localWorking, effectiveStatus, idea.notes.length]);
  const working = scriptStatus === "working" || localWorking || generate.isPending;
  const canGenerate = effectiveStatus === "nova";
  const canRefazer = effectiveStatus === "aprovada" && hasScript;
  const scriptErrorVisible = scriptStatus === "error" && (canGenerate || canRefazer);
  const showScriptAction = canGenerate || canRefazer || working;
  const startGenerate = () => {
    if (working) return;
    clickSnapshotRef.current = { status: effectiveStatus, notesLength: idea.notes.length };
    setLocalWorking(true);
    generate.mutate(canRefazer, { onError: () => setLocalWorking(false) });
  };
  const scriptButton = showScriptAction ? (
    <button type="button"
      className={canGenerate && !working
        ? "inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)] shadow-sm transition-[background-color,opacity] duration-200 hover:bg-zinc-800 disabled:opacity-60"
        : chipBtnCls}
      disabled={working} aria-disabled={working || undefined}
      aria-label={working
        ? `Gerando roteiro da ideia ${idea.title} em segundo plano`
        : scriptErrorVisible
          ? `Tentar gerar de novo o roteiro da ideia ${idea.title}`
          : canRefazer
            ? `Refazer o roteiro da ideia ${idea.title}`
            : `Gerar roteiro completo a partir da ideia ${idea.title}`}
      onClick={startGenerate}>
      {working
        ? <><LoaderCircle size={13} className="animate-spin" /> Gerando roteiro…</>
        : scriptErrorVisible
          ? <><RefreshCw size={13} /> Tentar gerar de novo</>
          : canRefazer
            ? <><RefreshCw size={13} /> Refazer roteiro</>
            : <><Sparkles size={13} /> Gerar roteiro</>}
    </button>
  ) : null;

  return (
    <article data-idea-id={idea.id}
      className={`${cardCls} transition-opacity duration-300 motion-reduce:transition-none ${fading ? "opacity-40" : "opacity-100"}`}>
      <button type="button" ref={headerRef} aria-expanded={expanded} aria-controls={contentId}
        aria-label={`${expanded ? "Recolher" : "Ver"} conteúdo da ideia ${idea.title}`}
        onClick={() => setExpanded((p) => !p)}
        className="block w-full rounded-2xl text-left">
        <span className="flex items-start gap-2">
          <span className="line-clamp-2 min-w-0 flex-1 break-words font-semibold leading-snug">{idea.title}</span>
          <ChevronDown size={18} aria-hidden="true"
            className={`mt-0.5 shrink-0 text-[var(--accent)] transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusPill status={effectiveStatus} />
          {hasScript && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8F7] px-2.5 py-1 text-xs font-bold text-[#3D3742]">
              <Sparkles size={12} className="text-[var(--accent)]" /> {isGeneratedScript ? "Roteiro pronto para gravar" : "Roteiro recriado"}
            </span>
          )}
          {lingering && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E2F3E8] px-2.5 py-1 text-xs font-semibold text-[#1E7A45]">
              <Check size={12} /> Vai para Publicadas / histórico
            </span>
          )}
          {idea.sourceUrl && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F8F7] px-2.5 py-1 text-xs font-bold text-[#3D3742]">
              <ExternalLink size={12} /> {youtubeId(idea.sourceUrl) ? "Vídeo de referência" : "Com referência"}
            </span>
          )}
          {idea.notes.length > 600 && (
            <span className="text-xs font-medium text-[var(--dim)]">
              {(idea.notes.length / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil caracteres
            </span>
          )}
        </span>
        {summary
          ? <span className="mt-2 line-clamp-3 break-words text-sm leading-snug text-[var(--dim)]">{summary}</span>
          : <span className="mt-2 block text-sm text-[var(--dim)]">Sem notas salvas.</span>}
        <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#3D3742]">
          {expanded ? "Recolher conteúdo" : "Ver conteúdo completo"}
          <ChevronDown size={13} aria-hidden="true"
            className={`transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
        </span>
      </button>
      {!expanded && (showScriptAction || isApproved) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {scriptButton}
          {isApproved && (
            <>
              <button type="button" className={chipBtnCls} onClick={() => setExpanded(true)}
                aria-label={`Abrir a seção Thumbnails da ideia ${idea.title}`}
                aria-expanded={expanded} aria-controls={contentId}>
                <ImagePlus size={13} className="text-[var(--accent)]" />
                Thumbnails{thumbs.length ? ` (${new Set(thumbs.map((t) => t.slot)).size} opções)` : poses.length ? "" : " · subir poses"}
                {thumbState.working && <LoaderCircle size={12} className="animate-spin" />}
              </button>
              <button type="button" className={chipBtnCls} onClick={openModal}
                aria-label={`Abrir o modal de trabalho da ideia ${idea.title}`} aria-haspopup="dialog">
                <Maximize2 size={13} /> Abrir modal
              </button>
            </>
          )}
          {working && (
            <span className="text-xs font-medium text-[var(--dim)]" role="status">
              Escrevendo em segundo plano — acompanhe na sidebar de pedidos.
            </span>
          )}
          {!working && scriptErrorVisible && (
            <span className="text-xs font-medium text-[#3D3742]">Não deu para gerar — tente de novo.</span>
          )}
        </div>
      )}
      <div id={contentId} role="region" aria-label={`Conteúdo completo de ${idea.title}`}
        aria-hidden={!expanded || undefined} inert={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <CopyButton label="Copiar conteúdo" ariaLabel={`Copiar conteúdo da ideia ${idea.title}`}
                getText={() => (idea.notes ? `${idea.title}\n\n${idea.notes}` : idea.title)} />
              {scriptButton}
              {isApproved && (
                <button type="button" className={chipBtnCls} onClick={openModal}
                  aria-label={`Abrir o modal de trabalho da ideia ${idea.title}`} aria-haspopup="dialog">
                  <Maximize2 size={13} /> Abrir modal de trabalho
                </button>
              )}
              {idea.sourceUrl && (
                <a className={chipBtnCls} href={idea.sourceUrl} target="_blank" rel="noreferrer"
                  aria-label={`Abrir vídeo de referência de ${idea.title}`}>
                  Vídeo de referência <ExternalLink size={13} />
                </a>
              )}
              <label className="inline-flex items-center gap-1.5 text-sm font-medium">Status
                <select aria-label={`Status de ${idea.title}`}
                  className="rounded-full border border-[#E3E6E5] bg-[#F7F8F7] px-2.5 py-1.5 font-semibold text-[#3D3742]"
                  value={effectiveStatus}
                  onChange={(e) => {
                    const s = e.target.value as (typeof IDEA_STATUSES)[number];
                    onStatusChange(idea.id, s);
                    update.mutate({ id: idea.id, status: s }, { onError: () => onStatusChange(idea.id, idea.status) });
                  }}>
                  {IDEA_STATUSES.map((s) => <option key={s} value={s}>{IDEA_STATUS_LABELS[s] ?? s}</option>)}
                </select>
              </label>
              <button type="button" className={chipBtnCls} disabled={del.isPending}
                aria-label={`Apagar ideia ${idea.title}`} onClick={() => del.mutate(idea.id)}>
                {del.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />} Apagar
              </button>
            </div>
            {working && (
              <p className="text-xs leading-snug text-[var(--dim)]" role="status">
                O agente está escrevendo o roteiro completo a partir das suas notas, em segundo plano — acompanhe na sidebar de pedidos e continue usando o painel. Ao concluir, o roteiro é salvo nesta ideia e o status vira aprovada.
              </p>
            )}
            {!working && scriptErrorVisible && (
              <p className="text-xs leading-snug text-[var(--dim)]">
                Não deu para gerar o roteiro: <span className="font-medium text-[#3D3742]">{scriptError || "motivo não registrado — veja o pedido na sidebar."}</span>
              </p>
            )}
            {!working && !scriptErrorVisible && canRefazer && (
              <p className="text-xs leading-snug text-[var(--dim)]">
                Roteiro completo salvo nesta ideia, status aprovada — é só ler e gravar. “Refazer roteiro” gera uma versão nova a partir do conteúdo original.
              </p>
            )}
            {isApproved && !modalOpen && thumbSection(false)}
            {idea.notes && (
              <div className="whitespace-pre-wrap break-words rounded-2xl bg-[#F0F3F2] px-3.5 py-3 text-sm leading-relaxed text-[#3D3742]">
                {idea.notes}
              </div>
            )}
            <button type="button" className={chipBtnCls} onClick={collapse}
              aria-label={`Recolher a ideia ${idea.title} ao fim do conteúdo`}>
              <ChevronDown size={13} aria-hidden="true" className="rotate-180" /> Recolher
            </button>
          </div>
        </div>
      </div>
      {modalOpen && isApproved && (
        <IdeaWorkModal idea={idea} effectiveStatus={effectiveStatus} onClose={closeModal}>
          <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <CopyButton label="Copiar conteúdo" ariaLabel={`Copiar conteúdo da ideia ${idea.title} no modal`}
                  getText={() => (idea.notes ? `${idea.title}\n\n${idea.notes}` : idea.title)} />
                {scriptButton}
                {idea.sourceUrl && (
                  <a className={chipBtnCls} href={idea.sourceUrl} target="_blank" rel="noreferrer"
                    aria-label={`Abrir vídeo de referência de ${idea.title}`}>
                    Vídeo de referência <ExternalLink size={13} />
                  </a>
                )}
              </div>
              <h4 className="text-base font-bold text-[var(--text)]">Roteiro e notas</h4>
              {idea.notes ? (
                <div className="whitespace-pre-wrap break-words rounded-3xl bg-[#F0F3F2] px-4 py-3.5 text-sm leading-relaxed text-[#3D3742]">
                  {idea.notes}
                </div>
              ) : (
                <p className="text-sm text-[var(--dim)]">Sem notas salvas nesta ideia.</p>
              )}
            </div>
            {thumbSection(true)}
          </div>
        </IdeaWorkModal>
      )}
    </article>
  );
});

function Quadro({ ideas, requests, mut, thumbPoses, poseSelections, thumbnails, thumbReferences }: {
  ideas: State["ideas"]; requests: State["requests"]; mut: Mut;
  thumbPoses: State["thumbPoses"]; poseSelections: State["poseSelections"];
  thumbnails: State["thumbnails"]; thumbReferences: State["thumbReferences"];
}) {
  const [title, setTitle] = useDraftState("quadro-titulo", "");
  const [notes, setNotes] = useDraftState("quadro-notas", "");
  // Status escolhido localmente vence o refresh até o servidor confirmar.
  const [statusOverrides, setStatusOverrides] = useState<Record<number, string>>({});
  const onStatusChange = useCallback((id: number, status: string) => {
    setStatusOverrides((o) => (o[id] === status ? o : { ...o, [id]: status }));
  }, []);
  const [error, setError] = useState("");
  const add = mut(() => api.addIdea({ title: title.trim(), notes }));

  // Publicadas saem do grid e vivem no accordion da base (fechado por
  // padrão, lembra como ficou). Card que vira publicada nesta sessão
  // conclui no lugar por alguns segundos e só depois migra — esperando
  // uma pausa se o usuário estiver digitando ou com foco dentro do card.
  const [publicadasOpen, setPublicadasOpen] = useDraftState("quadro-publicadas-aberto", false);
  const [lingering, setLingering] = useState<ReadonlyMap<number, string>>(() => new Map());
  const [fading, setFading] = useState<ReadonlySet<number>>(() => new Set());
  const rootRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef(new Map<number, number>());
  const prevStatusRef = useRef<Map<number, string> | null>(null);

  const cancelMigration = useCallback((id: number) => {
    const t = timersRef.current.get(id);
    if (t != null) { window.clearTimeout(t); timersRef.current.delete(id); }
  }, []);
  const scheduleMigration = useCallback((id: number, attempts = 0) => {
    cancelMigration(id);
    const t = window.setTimeout(() => {
      timersRef.current.delete(id);
      const root = rootRef.current;
      const active = document.activeElement;
      const cardEl = root?.querySelector(`[data-idea-id="${id}"]`);
      const typing = !!(root && active instanceof HTMLElement && root.contains(active)
        && (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active.isContentEditable));
      const focusInCard = !!(cardEl && active instanceof HTMLElement && cardEl.contains(active));
      // Espera uma pausa (com teto, para o card não ficar preso se o foco
      // ficar parado no seletor de status).
      if ((typing || focusInCard) && attempts < 4) { scheduleMigration(id, attempts + 1); return; }
      setFading((prev) => new Set(prev).add(id));
      const t2 = window.setTimeout(() => {
        timersRef.current.delete(id);
        setLingering((prev) => { const n = new Map(prev); n.delete(id); return n; });
        setFading((prev) => { const n = new Set(prev); n.delete(id); return n; });
      }, 400);
      timersRef.current.set(id, t2);
    }, attempts === 0 ? IDEA_LINGER_MS : 3000);
    timersRef.current.set(id, t);
  }, [cancelMigration]);
  useEffect(() => {
    const timers = timersRef.current;
    return () => { for (const t of timers.values()) window.clearTimeout(t); timers.clear(); };
  }, []);

  const items = useMemo(
    () => ideas.map((idea) => ({ idea, effective: statusOverrides[idea.id] ?? idea.status })),
    [ideas, statusOverrides],
  );

  // Transição para publicada durante a sessão: conclui no lugar e migra
  // depois. Na primeira leitura, publicadas vão direto ao accordion.
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = new Map(items.map(({ idea, effective }) => [idea.id, effective]));
    if (!prev) return;
    for (const { idea, effective } of items) {
      const before = prev.get(idea.id);
      if (before == null) continue;
      if (before !== "publicada" && effective === "publicada") {
        setLingering((p) => new Map(p).set(idea.id, before));
        scheduleMigration(idea.id);
      } else if (before === "publicada" && effective !== "publicada") {
        cancelMigration(idea.id);
        setLingering((p) => { const n = new Map(p); n.delete(idea.id); return n; });
        setFading((p) => { const n = new Set(p); n.delete(idea.id); return n; });
      }
    }
  }, [items, scheduleMigration, cancelMigration]);

  const columnOf = ({ idea, effective }: { idea: Idea; effective: string }) =>
    lingering.get(idea.id) ?? effective;
  const openItems = items.filter((it) => columnOf(it) !== "publicada");
  const publishedItems = items.filter((it) => it.effective === "publicada" && !lingering.has(it.idea.id));
  // Fatias de thumbnails por ideia com identidade estável: progresso de
  // pedido (requests muda a cada passo do agente) NÃO pode criar arrays/
  // objetos novos para todas as ideias — era isso que re-renderizava
  // todos os cards do Quadro (e repintava o glass) a cada execução,
  // mesmo com a execução sendo de outra aba. A fatia anterior é
  // reaproveitada quando o conteúdo é o mesmo.
  type ThumbSlice = { selectedPoseIds: number[]; thumbs: Thumbnail[]; reference: ThumbReference | null; thumbState: ThumbRequestState };
  const thumbSliceCacheRef = useRef(new Map<number, ThumbSlice>());
  const thumbSlices = useMemo(() => {
    const cache = thumbSliceCacheRef.current;
    const map = new Map<number, ThumbSlice>();
    for (const idea of ideas) {
      const selections = poseSelections.filter((s) => s.ideaId === idea.id);
      const next: ThumbSlice = {
        selectedPoseIds: selections.length
          ? selections.map((s) => s.poseId).filter((id) => thumbPoses.some((p) => p.id === id))
          : thumbPoses.map((p) => p.id),
        thumbs: thumbnails.filter((t) => t.ideaId === idea.id),
        reference: thumbReferences.find((r) => r.ideaId === idea.id) ?? null,
        thumbState: thumbRequestStateFor(idea.id, requests),
      };
      const prev = cache.get(idea.id);
      const same = !!prev
        && prev.reference === next.reference
        && prev.selectedPoseIds.length === next.selectedPoseIds.length
        && prev.selectedPoseIds.every((id, i) => id === next.selectedPoseIds[i])
        && prev.thumbs.length === next.thumbs.length
        && prev.thumbs.every((t, i) => t === next.thumbs[i])
        && prev.thumbState.working === next.thumbState.working
        && prev.thumbState.error === next.thumbState.error
        && prev.thumbState.refazerSlots.length === next.thumbState.refazerSlots.length
        && prev.thumbState.refazerSlots.every((s, i) => s === next.thumbState.refazerSlots[i]);
      const slice = same && prev ? prev : next;
      cache.set(idea.id, slice);
      map.set(idea.id, slice);
    }
    return map;
  }, [ideas, poseSelections, thumbPoses, thumbnails, thumbReferences, requests]);
  const emptyThumbSlice = useMemo(() => ({
    selectedPoseIds: [] as number[], thumbs: [] as Thumbnail[],
    reference: null as ThumbReference | null,
    thumbState: { working: false, refazerSlots: [] as number[], error: "" },
  }), []);

  const renderCard = ({ idea, effective }: { idea: Idea; effective: string }) => {
    const st = ideaScriptStateFor(idea.id, requests);
    const slice = thumbSlices.get(idea.id) ?? emptyThumbSlice;
    return (
      <IdeaCard key={idea.id} idea={idea} mut={mut}
        effectiveStatus={effective}
        onStatusChange={onStatusChange}
        scriptStatus={st.status} scriptError={st.error}
        lingering={lingering.has(idea.id)} fading={fading.has(idea.id)}
        poses={thumbPoses} selectedPoseIds={slice.selectedPoseIds}
        thumbs={slice.thumbs} reference={slice.reference} thumbState={slice.thumbState} />
    );
  };
  const gridCls = "grid items-start gap-3 @xl:grid-cols-2 @3xl:grid-cols-3";

  return (
    <Section title="Quadro de ideias" hint="Em aberto para gravar: nova → aprovada (roteiro pronto) → gravando. Salvar a ideia e transcrever o mesmo vídeo cai num cartão só. Ideia nova ganha Gerar roteiro; aprovada ganha Thumbnails e modal de trabalho; publicadas vão para o histórico.">
      <div ref={rootRef} className="space-y-3">
        <form className={`${cardCls} space-y-2`} onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) { setError("Dê um título à ideia antes de salvar."); return; }
          setError("");
          const sent = { title: title.trim(), notes };
          add.mutate(undefined as never, { onSuccess: () => {
            // Só limpa o que foi enviado; texto novo digitado durante o envio fica.
            setTitle((p) => (p.trim() === sent.title ? "" : p));
            setNotes((p) => (p === sent.notes ? "" : p));
          } });
        }}>
          <label className="block text-sm font-medium">Nova ideia
            <input {...FIELDS.addIdea.title} data-focus-key="quadro-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Testei o editor de IA do YouTube por 7 dias" />
          </label>
          <label className="block text-sm font-medium">Notas
            <textarea {...FIELDS.addIdea.notes} data-focus-key="quadro-notas" className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Gancho, referências, o que mostrar…" />
          </label>
          {error && <p className="text-sm font-medium text-[#B42318]">{error}</p>}
          <button type="submit" className={btnCls} disabled={add.isPending}><Plus size={15} /> Adicionar ideia</button>
        </form>
        {ideas.length === 0 && <Empty>Nenhuma ideia salva ainda. Salve uma tendência na aba Ideias ou adicione a sua acima.</Empty>}
        {ideas.length > 0 && openItems.length === 0 && (
          <Empty>Nenhuma ideia em aberto para gravar. As publicadas estão no histórico no fim da página — adicione uma nova acima para continuar.</Empty>
        )}
        {openItems.length > 0 && (
          <div className={gridCls}>
            {IDEA_OPEN_STATUSES.map((status) => {
              const col = openItems.filter((it) => columnOf(it) === status);
              if (!col.length) return null;
              return (
                <div key={status} className="space-y-2">
                  <h3 className="flex items-center gap-2 font-bold"><StatusPill status={status} /> <span className="rounded-full bg-[#F0F3F2] px-2 py-0.5 text-xs font-semibold text-[#3D3742]">{col.length}</span></h3>
                  {col.map(renderCard)}
                </div>
              );
            })}
          </div>
        )}
        {publishedItems.length > 0 && (
          <BaseAccordion id="publicadas" title="Publicadas / histórico" count={publishedItems.length}
            hint="Vídeos já publicados — abra quando quiser rever. Voltar o status para um aberto traz a ideia de volta ao quadro."
            open={publicadasOpen} onToggle={() => setPublicadasOpen((p) => !p)}>
            <div className={gridCls}>{publishedItems.map(renderCard)}</div>
          </BaseAccordion>
        )}
      </div>
    </Section>
  );
}

type ChecklistItem = { label: string; done: boolean };
function parseChecklist(s: string): ChecklistItem[] {
  try { const v = JSON.parse(s) as ChecklistItem[]; return Array.isArray(v) ? v : []; } catch { return []; }
}

function Lives({ lives, mut }: { lives: State["lives"]; mut: Mut }) {
  const [title, setTitle] = useDraftState("live-titulo", "");
  const [when, setWhen] = useDraftState("live-quando", "");
  const [topics, setTopics] = useDraftState("live-topicos", "");
  const [checklistOverrides, setChecklistOverrides] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const add = mut(() => api.addLive({ title: title.trim(), scheduledAt: when, topics, status: when ? "agendada" : "planejada" }));
  const update = mut((a: { id: number; checklist?: string; status?: "ideia" | "planejada" | "agendada" | "realizada" }) => api.updateLive(a));
  const del = mut((id: number) => api.deleteLive({ id }));
  const askIdeas = mut(() => api.createRequest({ type: "ideias_live", payload: "Proponha ideias de live a partir das tendências atuais do nicho e salve cada uma com addLive (status ideia)." }));
  return (
    <Section title="Lives" hint="Planeje a live, monte o roteiro de tópicos e marque o checklist pré-live."
      action={<button type="button" className={btnCls} disabled={askIdeas.isPending} onClick={() => askIdeas.mutate(undefined as never)}><Sparkles size={15} /> Ideias de live com a IA</button>}>
      <form className={`${cardCls} grid gap-2 sm:grid-cols-2`} onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) { setError("Dê um título à live."); return; }
        setError("");
        const sent = { title: title.trim(), when, topics };
        add.mutate(undefined as never, { onSuccess: () => {
          setTitle((p) => (p.trim() === sent.title ? "" : p));
          setWhen((p) => (p === sent.when ? "" : p));
          setTopics((p) => (p === sent.topics ? "" : p));
        } });
      }}>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Título da live
          <input {...FIELDS.addLive.title} data-focus-key="live-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Editando Shorts ao vivo com IA" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Data e hora
          <input className={inputCls} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)] sm:col-span-2">Roteiro — tópicos (um por linha)
          <textarea {...FIELDS.addLive.topics} data-focus-key="live-topicos" className={inputCls} rows={3} value={topics} onChange={(e) => setTopics(e.target.value)} placeholder={"Abertura e gancho\nDemo ao vivo\nPerguntas do chat"} />
        </label>
        {error && <p className="text-sm font-medium text-[#B42318] sm:col-span-2">{error}</p>}
        <div><button type="submit" className={btnCls} disabled={add.isPending}><Plus size={15} /> Planejar live</button></div>
      </form>
      {lives.length === 0 && <Empty>Nenhuma live planejada. Crie a primeira acima ou peça ideias à IA a partir das tendências.</Empty>}
      <div className="grid gap-3 @2xl:grid-cols-2">
        {lives.map((live) => {
          const checklist = parseChecklist(checklistOverrides[live.id] ?? live.checklist);
          const doneCount = checklist.filter((c) => c.done).length;
          return (
            <article key={live.id} className={`${cardCls} space-y-3`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-bold leading-snug">{live.title}</h3>
                <StatusPill status={live.status} />
              </div>
              {live.scheduledAt && <p className="flex items-center gap-1.5 text-sm text-[var(--dim)]"><Clock size={14} /> {fmtDateTime(live.scheduledAt)}</p>}
              {live.topics && <ol className="list-decimal space-y-1 pl-5 text-sm">{live.topics.split("\n").filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ol>}
              {checklist.length > 0 && (
                <fieldset>
                  <legend className="text-sm font-semibold">Checklist pré-live ({doneCount}/{checklist.length})</legend>
                  <div className="mt-1 space-y-1">
                    {checklist.map((item, i) => (
                      <label key={i} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[#F7F8F7]">
                        <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={item.done}
                          onChange={() => { const next = JSON.stringify(checklist.map((c, j) => j === i ? { ...c, done: !c.done } : c)); setChecklistOverrides((o) => ({ ...o, [live.id]: next })); update.mutate({ id: live.id, checklist: next }); }} />
                        <span className={item.done ? "text-[var(--dim)] line-through" : ""}>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className="flex flex-wrap gap-2">
                {live.status !== "realizada" && <button type="button" className={ghostCls} onClick={() => update.mutate({ id: live.id, status: "realizada" })}><Check size={15} /> Marcar realizada</button>}
                <button type="button" className={ghostCls} aria-label={`Apagar live ${live.title}`} onClick={() => del.mutate(live.id)}><Trash2 size={15} /></button>
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}

type ChannelMetricsData = {
  fonte?: string; atualizadoEm?: string;
  canal?: { titulo?: string; handle?: string; inscritos?: number; viewsTotais?: number; videos?: number };
  ultimos28Dias?: { periodo?: string; views?: number; horasAssistidas?: number; minutosAssistidos?: number; duracaoMediaSegundos?: number; inscritosGanhos?: number; inscritosPerdidos?: number; likes?: number; comentarios?: number; compartilhamentos?: number; ctr?: number | null };
};
/** Número pt-BR do texto-resumo ("1.920", "95.339", "4,2", "+767") → number. */
function parsePtNumber(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const m = s.replace(/\s/g, "").match(/[+-]?\d[\d.]*([,]\d+)?/);
  if (!m) return undefined;
  const n = Number(m[0].replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}
/**
 * Parse do texto-resumo que o agente salvou antes do formato estruturado
 * ("Inscritos: 1.920 / Views (28d): 66.640 / CTR: não retornado…").
 * Só extrai o que está escrito — campo ausente continua ausente (card "—"),
 * nunca estimado. Sem nenhum número reconhecível, devolve null e o texto
 * original aparece como antes.
 */
function parseChannelMetricsText(raw: string): ChannelMetricsData | null {
  const grab = (re: RegExp) => parsePtNumber(raw.match(re)?.[1]);
  const fonteM = raw.match(/^fonte:\s*(.+?)(?:\s*[—–-]\s*atualizado em\s*(\d{4}-\d{2}-\d{2}))?\.?\s*$/im);
  const canalM = raw.match(/^canal:\s*(.+?)(?:\s*\((@[\w.-]+)\))?\s*$/im);
  const periodoM = raw.match(/últimos 28 dias\s*\(([^)]+)\)/i);
  const duracaoM = raw.match(/duração média[^:\n]*:\s*(\d+)\s*s\b/i)
    ?? raw.match(/duração média[^:\n]*:\s*(?:(\d+)\s*min\s*)?(\d+)\s*s\b/i);
  const duracaoMediaSegundos = duracaoM
    ? (duracaoM.length > 2 && duracaoM[2] !== undefined
      ? Number(duracaoM[1] ?? 0) * 60 + Number(duracaoM[2])
      : Number(duracaoM[1]))
    : undefined;
  const ctr = grab(/ctr:\s*([\d.,]+)\s*%/i);
  const data: ChannelMetricsData = {
    fonte: fonteM?.[1]?.trim(),
    atualizadoEm: fonteM?.[2],
    canal: {
      titulo: canalM?.[1]?.trim(),
      handle: canalM?.[2],
      inscritos: grab(/^inscritos\s*:\s*([\d.,]+)/im),
      viewsTotais: grab(/views totais(?: do canal)?\s*:\s*([\d.,]+)/i),
      videos: grab(/vídeos publicados\s*:\s*([\d.,]+)/i) ?? grab(/^vídeos\s*:\s*([\d.,]+)/im),
    },
    ultimos28Dias: {
      periodo: periodoM?.[1]?.replace(/,.*$/, "").trim(),
      views: grab(/^views\s*(?:\(28d\))?\s*:\s*([\d.,]+)/im),
      horasAssistidas: grab(/horas assistidas[^:\n]*:\s*([\d.,]+)\s*h\b/i),
      minutosAssistidos: grab(/\(([\d.,]+)\s*minutos/i) ?? grab(/minutos assistidos[^:\n]*:\s*([\d.,]+)/i),
      duracaoMediaSegundos,
      inscritosGanhos: grab(/inscritos ganhos\s*:\s*([\d.,]+)/i),
      inscritosPerdidos: grab(/perdidos\s*:\s*([\d.,]+)/i),
      likes: grab(/likes\s*:\s*([\d.,]+)/i),
      comentarios: grab(/comentários\s*:\s*([\d.,]+)/i),
      compartilhamentos: grab(/compartilhamentos\s*:\s*([\d.,]+)/i),
      ctr: ctr ?? null,
    },
  };
  const c = data.canal ?? {}, u = data.ultimos28Dias ?? {};
  const recognized = [c.inscritos, c.viewsTotais, c.videos, u.views, u.horasAssistidas, u.minutosAssistidos]
    .some((n) => typeof n === "number");
  if (!recognized) return null;
  if (u.views === undefined && u.horasAssistidas === undefined && u.minutosAssistidos === undefined
    && u.inscritosGanhos === undefined && u.likes === undefined) delete data.ultimos28Dias;
  return data;
}
const fmtNum = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("pt-BR") : "—");
const fmtViews = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v).toLocaleString("pt-BR") : v);
function fmtDuration(totalSeconds: number | undefined) {
  if (typeof totalSeconds !== "number" || !Number.isFinite(totalSeconds)) return "—";
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}h${String(m).padStart(2, "0")}min` : `${m}min${String(sec).padStart(2, "0")}s`;
}
function fmtPeriod(periodo: string | undefined) {
  if (!periodo) return "";
  const dates = [...periodo.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)];
  if (dates.length >= 2) {
    const [, , m1, d1] = dates[0] ?? []; const [, y2, m2, d2] = dates[1] ?? [];
    return ` (${d1}/${m1} a ${d2}/${m2}/${y2})`;
  }
  return ` (${periodo})`;
}
function MetricCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-3xl bg-[#F7F8F7] px-3.5 py-3 sm:px-4">
      <p className="text-[10px] font-bold uppercase leading-tight tracking-wide text-[var(--dim)] sm:text-[11px]">{label}</p>
      <p className="mt-0.5 whitespace-nowrap text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">{value}</p>
      {sub && <p className="text-xs font-medium text-[var(--dim)]">{sub}</p>}
    </div>
  );
}

/**
 * Métricas do canal em cards compactos — nunca parede de texto nem JSON cru.
 * Prioridade: dados estruturados salvos pelo agente (JSON); senão, parse do
 * texto-resumo antigo. Texto sem número reconhecível aparece como veio.
 */
function ChannelMetrics({ raw, updatedAt, connected, handle }: { raw: string; updatedAt: string | null; connected: boolean; handle: string }) {
  let parsed: ChannelMetricsData | null = null;
  try {
    const v: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (v && typeof v === "object") parsed = v as ChannelMetricsData;
  } catch { parsed = null; }
  if (!parsed || (!parsed.canal && !parsed.ultimos28Dias)) {
    parsed = raw && !raw.trim().startsWith("{") ? parseChannelMetricsText(raw) : null;
  }
  if (!parsed || (!parsed.canal && !parsed.ultimos28Dias)) {
    if (raw && !raw.trim().startsWith("{")) {
      return <div className={cardCls}><p className="whitespace-pre-wrap text-base leading-relaxed">{raw}</p></div>;
    }
    return <Empty>Não consegui ler as métricas salvas do canal. Toque em <strong>Atualizar com a IA</strong> para coletar de novo pelas APIs oficiais.</Empty>;
  }
  const canal = parsed.canal ?? {};
  const u = parsed.ultimos28Dias ?? {};
  const ganhos = u.inscritosGanhos, perdidos = u.inscritosPerdidos;
  const saldo = typeof ganhos === "number" && typeof perdidos === "number" ? ganhos - perdidos : undefined;
  const atualizado = parsed.atualizadoEm ? fmtDate(parsed.atualizadoEm) : updatedAt ? fmtDateTime(updatedAt) : "";
  return (
    <div className={`${cardCls} space-y-4`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-xl font-bold tracking-tight text-[var(--text)]">{canal.titulo || handle}</h3>
          <p className="text-sm font-medium text-[var(--dim)]">{canal.handle || handle}{atualizado ? ` · atualizado em ${atualizado}` : ""}</p>
        </div>
        {connected && (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#E2F3E8] px-3 py-1 text-xs font-semibold text-[#1E7A45]">
            <span className="h-2 w-2 rounded-full bg-[#1E7A45]" /> Google conectado
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <MetricCard label="Inscritos" value={fmtNum(canal.inscritos)} />
        <MetricCard label="Views totais" value={fmtNum(canal.viewsTotais)} />
        <MetricCard label="Vídeos publicados" value={fmtNum(canal.videos)} />
      </div>
      {parsed.ultimos28Dias && (
        <div className="space-y-2.5">
          <h4 className="font-bold tracking-tight text-[var(--text)]">Últimos 28 dias{fmtPeriod(u.periodo)}</h4>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <MetricCard label="Views" value={fmtNum(u.views)} />
            <MetricCard label="Horas assistidas"
              value={fmtNum(u.horasAssistidas ?? (typeof u.minutosAssistidos === "number" ? Math.round(u.minutosAssistidos / 60) : undefined))}
              sub={typeof u.minutosAssistidos === "number" ? `${fmtNum(u.minutosAssistidos)} minutos` : undefined} />
            <MetricCard label="Duração média" value={fmtDuration(u.duracaoMediaSegundos)} />
            <MetricCard label="Saldo de inscritos"
              value={saldo !== undefined ? `${saldo >= 0 ? "+" : "−"}${fmtNum(Math.abs(saldo))}` : "—"}
              sub={ganhos !== undefined || perdidos !== undefined ? `+${fmtNum(ganhos)} ganhos · −${fmtNum(perdidos)} perdidos` : undefined} />
            <MetricCard label="Likes" value={fmtNum(u.likes)} />
            <MetricCard label="Comentários" value={fmtNum(u.comentarios)} />
            <MetricCard label="Compartilhamentos" value={fmtNum(u.compartilhamentos)} />
            <MetricCard label="CTR"
              value={typeof u.ctr === "number" && Number.isFinite(u.ctr) ? `${u.ctr.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : "—"}
              sub={typeof u.ctr === "number" ? undefined : "não retornado pela Analytics"} />
          </div>
        </div>
      )}
      {parsed.fonte && <p className="text-xs text-[var(--dim)]">Fonte: {parsed.fonte}</p>}
    </div>
  );
}

type ChannelVideo = {
  title: string; views?: string; publishedAt?: string; url?: string; thumbnailUrl?: string | null;
  // Estatísticas do próprio vídeo (APIs oficiais); ausente = não retornado.
  likes?: number; comentarios?: number; compartilhamentos?: number;
  duracaoMediaSegundos?: number; retencaoMediaPercentual?: number;
  inscritosGanhos?: number; horasAssistidas?: number;
};
const hasVideoStats = (v: ChannelVideo) =>
  [v.likes, v.comentarios, v.compartilhamentos, v.duracaoMediaSegundos, v.retencaoMediaPercentual, v.inscritosGanhos, v.horasAssistidas]
    .some((n) => typeof n === "number" && Number.isFinite(n));

/** Resuminho de estatísticas do vídeo: só o que a API retornou, pt-BR. */
function VideoStats({ v }: { v: ChannelVideo }) {
  const stat = (icon: ReactNode, label: string, value: string) => (
    <span key={label} aria-label={`${label}: ${value}`} title={label}
      className="inline-flex items-center gap-1 rounded-full bg-[#F7F8F7] px-2.5 py-1 text-xs font-bold text-[#3D3742]">
      {icon} {value}
    </span>
  );
  const items: ReactNode[] = [];
  if (v.views) items.push(stat(<Eye size={13} aria-hidden />, "Views", fmtViews(v.views)));
  if (typeof v.likes === "number") items.push(stat(<ThumbsUp size={13} aria-hidden />, "Likes", fmtNum(v.likes)));
  if (typeof v.comentarios === "number") items.push(stat(<MessageCircle size={13} aria-hidden />, "Comentários", fmtNum(v.comentarios)));
  if (typeof v.compartilhamentos === "number") items.push(stat(<Share2 size={13} aria-hidden />, "Compartilhamentos", fmtNum(v.compartilhamentos)));
  if (typeof v.duracaoMediaSegundos === "number") items.push(stat(<Clock size={13} aria-hidden />, "Duração média de visualização", fmtDuration(v.duracaoMediaSegundos)));
  if (typeof v.retencaoMediaPercentual === "number") items.push(stat(<Percent size={13} aria-hidden />, "Retenção média", `${v.retencaoMediaPercentual.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`));
  if (typeof v.inscritosGanhos === "number") items.push(stat(<UserPlus size={13} aria-hidden />, "Inscritos ganhos com este vídeo", `${v.inscritosGanhos >= 0 ? "+" : "−"}${fmtNum(Math.abs(v.inscritosGanhos))}`));
  if (typeof v.horasAssistidas === "number") items.push(stat(<Clock size={13} aria-hidden />, "Horas assistidas", `${fmtNum(Math.round(v.horasAssistidas))}h`));
  if (!items.length) return null;
  return <p className="flex flex-wrap gap-1.5">{items}</p>;
}

function Painel({ channel, settings, mut, goConexoes }: { channel: State["channel"]; settings: State["settings"]; mut: Mut; goConexoes: () => void }) {
  const refresh = mut(() => api.createRequest({ type: "painel_canal", payload: `Atualize métricas estruturadas do canal ${settings.channelHandle} e os vídeos recentes com as estatísticas de cada vídeo, pelas APIs oficiais.` }));
  let videos: ChannelVideo[] = [];
  try { videos = JSON.parse(channel.videos) as ChannelVideo[]; } catch { videos = []; }
  const connected = settings.connectionStatus === "conectado";
  return (
    <Section title={`Painel do canal ${settings.channelHandle}`} hint="Métricas vindas da YouTube Analytics API e vídeos recentes da Data API v3, coletados pelo agente."
      action={<button type="button" className={btnCls} disabled={refresh.isPending} onClick={() => refresh.mutate(undefined as never)}><RefreshCw size={15} /> Atualizar com a IA</button>}>
      {!channel.metrics
        ? <Empty>
            <p className="mb-2 font-semibold text-[var(--text)]">Canal ainda não conectado — sem números por aqui.</p>
            <p>Conecte suas credenciais do Google Cloud na aba Conexões e toque em “Atualizar com a IA”. O agente busca inscritos, views e vídeos recentes pelas APIs oficiais; nada é estimado.</p>
            <button type="button" className={`${btnCls} mt-3`} onClick={goConexoes}><PlugZap size={15} /> Ir para Conexões</button>
          </Empty>
        : <>
            <ChannelMetrics raw={channel.metrics} updatedAt={channel.updatedAt} connected={connected} handle={settings.channelHandle} />
            {videos.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-lg font-bold tracking-tight text-[var(--text)]">Vídeos recentes</h3>
                <p className="text-sm font-medium">Toque na thumbnail para assistir no YouTube.</p>
                {!videos.some(hasVideoStats) && (
                  <p className="text-xs text-[var(--dim)]">Estatísticas por vídeo (likes, comentários, duração média, retenção…) entram na próxima atualização com a IA.</p>
                )}
                <div className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-3 @7xl:grid-cols-4">
                  {videos.map((v, i) => (
                    <article key={v.url || i} className={`${cardCls} flex flex-col gap-3 overflow-hidden p-0`}>
                      <VideoThumb title={v.title} url={v.url ?? ""} thumbnailUrl={v.thumbnailUrl} />
                      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4">
                        <h4 className="font-bold leading-snug">{v.title}</h4>
                        {v.publishedAt && <p className="text-sm text-[var(--dim)]">{fmtDate(v.publishedAt)}</p>}
                        <VideoStats v={v} />
                        {v.url && <a className={`${ghostCls} mt-auto self-start`} href={v.url} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={14} /></a>}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </>}
    </Section>
  );
}

function UploadTab({ uploads, mut }: { uploads: State["uploads"]; mut: Mut }) {
  const [title, setTitle] = useDraftState("upload-titulo", "");
  const [description, setDescription] = useDraftState("upload-descricao", "");
  const [tags, setTags] = useDraftState("upload-tags", "");
  const [privacy, setPrivacy] = useDraftState<"privado" | "nao_listado" | "publico">("upload-privacidade", "privado");
  const [when, setWhen] = useDraftState("upload-quando", "");
  const [fileNote, setFileNote] = useDraftState("upload-arquivo", "");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<number | null>(null);
  const add = mut(() => api.addUpload({ title: title.trim(), description, tags, privacy, scheduledAt: when, fileNote }));
  const confirm = mut((id: number) => api.confirmUpload({ id }));
  const del = mut((id: number) => api.deleteUpload({ id }));
  return (
    <Section title="Fila de uploads" hint="Prepare título, descrição e tags. O envio real usa a YouTube Data API v3 oficial, após a conexão Google — e só depois que você confirmar, item a item.">
      <form className={`${cardCls} grid gap-2 sm:grid-cols-2`} onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) { setError("O título é obrigatório (máx. 100 caracteres, regra do YouTube)."); return; }
        setError("");
        const sent = { title: title.trim(), description, tags, when, fileNote };
        add.mutate(undefined as never, { onSuccess: () => {
          setTitle((p) => (p.trim() === sent.title ? "" : p));
          setDescription((p) => (p === sent.description ? "" : p));
          setTags((p) => (p === sent.tags ? "" : p));
          setWhen((p) => (p === sent.when ? "" : p));
          setFileNote((p) => (p === sent.fileNote ? "" : p));
        } });
      }}>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)] sm:col-span-2">Título ({title.length}/100)
          <input {...FIELDS.addUpload.title} data-focus-key="upload-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título do vídeo" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)] sm:col-span-2">Descrição
          <textarea {...FIELDS.addUpload.description} data-focus-key="upload-descricao" className={inputCls} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Gancho, capítulos, links, hashtags…" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Tags (separadas por vírgula)
          <input {...FIELDS.addUpload.tags} className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ia, edição de vídeo, shorts" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Privacidade
          <select className={inputCls} value={privacy} onChange={(e) => setPrivacy(e.target.value as typeof privacy)}>
            <option value="privado">Privado</option><option value="nao_listado">Não listado</option><option value="publico">Público</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Agendar para (opcional)
          <input className={inputCls} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Arquivo de vídeo (onde está)
          <input {...FIELDS.addUpload.fileNote} className={inputCls} value={fileNote} onChange={(e) => setFileNote(e.target.value)} placeholder="Ex.: pasta do projeto / nome do MP4" />
        </label>
        {error && <p className="text-sm font-medium text-[#B42318] sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2"><button type="submit" className={btnCls} disabled={add.isPending}><Plus size={15} /> Adicionar à fila</button></div>
      </form>
      {uploads.length === 0 && <Empty>Fila vazia. Adicione um vídeo acima — ele fica aguardando a sua confirmação, nada é publicado sozinho.</Empty>}
      <div className="space-y-3">
        {uploads.map((u) => (
          <article key={u.id} className={`${cardCls} space-y-2`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-bold leading-snug">{u.title}</h3>
              <StatusPill status={u.status} />
            </div>
            <p className="text-sm text-[var(--dim)]">
              {u.privacy === "publico" ? "Público" : u.privacy === "nao_listado" ? "Não listado" : "Privado"}
              {u.scheduledAt && <> · agendado para {fmtDateTime(u.scheduledAt)}</>}
              {u.fileNote && <> · arquivo: {u.fileNote}</>}
            </p>
            {u.description && <p className="whitespace-pre-wrap text-sm">{u.description}</p>}
            {u.tags && <p className="text-sm text-[var(--dim)]">Tags: {u.tags}</p>}
            {u.resultUrl && <a className="inline-flex items-center gap-1 text-sm font-bold text-[#3D3742]" href={u.resultUrl} target="_blank" rel="noreferrer">Ver vídeo publicado <ExternalLink size={14} /></a>}
            {u.status === "aguardando_confirmacao" && (
              confirming === u.id ? (
                <div className="rounded-2xl bg-[#FEF3C7]/60 p-3.5 text-sm leading-relaxed text-[#3D3742]">
                  <p className="mb-2"><strong>Confirmar o envio?</strong> Ao confirmar, o agente envia “{u.title}” como {u.privacy.replace("_", " ")} pela API oficial do YouTube{u.scheduledAt ? `, agendado para ${fmtDateTime(u.scheduledAt)}` : ""}. Sem a conexão Google ativa, ele para e te avisa — não publica nada.</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btnCls} disabled={confirm.isPending} onClick={() => confirm.mutate(u.id, { onSuccess: () => setConfirming(null) })}><ShieldCheck size={15} /> Sim, confirmar e enviar</button>
                    <button type="button" className={ghostCls} onClick={() => setConfirming(null)}>Ainda não</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btnCls} onClick={() => setConfirming(u.id)}><ShieldCheck size={15} /> Revisar e confirmar envio</button>
                  <button type="button" className={ghostCls} aria-label={`Remover ${u.title} da fila`} onClick={() => del.mutate(u.id)}><Trash2 size={15} /></button>
                </div>
              )
            )}
          </article>
        ))}
      </div>
    </Section>
  );
}

function seoChecklist(title: string, description: string, tags: string, keyword: string) {
  const kw = keyword.trim().toLowerCase();
  const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
  const checks = [
    { label: "Título com até 60 caracteres (não corta na busca)", ok: title.length > 0 && title.length <= 60 },
    { label: "Palavra-chave no título", ok: !!kw && title.toLowerCase().includes(kw) },
    { label: "Palavra-chave nas 2 primeiras linhas da descrição", ok: !!kw && description.split("\n").slice(0, 2).join(" ").toLowerCase().includes(kw) },
    { label: "Descrição com pelo menos 200 caracteres", ok: description.length >= 200 },
    { label: "Capítulos com timestamps na descrição", ok: /\d{1,2}:\d{2}/.test(description) },
    { label: "Hashtags na descrição", ok: /#\w+/.test(description) },
    { label: "Entre 8 e 20 tags", ok: tagList.length >= 8 && tagList.length <= 20 },
    { label: "Chamada para ação (inscreva-se / comente)", ok: /inscrev|comenta|comente|segue|ative o sininho/i.test(description) },
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { checks, score };
}

type SavedSeo = State["seoSaved"][number];

/** Copia sem roubar foco; cai para o método antigo se a Clipboard API for bloqueada no frame. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const okCopy = document.execCommand("copy");
      ta.remove();
      return okCopy;
    } catch {
      return false;
    }
  }
}

/**
 * Card de SEO salva, isolado: copiar/confirmar/excluir mexem só neste card;
 * digitar no formulário ou filtrar a biblioteca não re-renderiza os demais.
 */
const SavedSeoCard = memo(function SavedSeoCard({ s, onLoad, formDiffersFrom, setNotice, invalidate }: {
  s: SavedSeo; onLoad: (s: SavedSeo) => void; formDiffersFrom: (s: SavedSeo) => boolean;
  setNotice: (s: string) => void; invalidate: () => void;
}) {
  const [copiedPart, setCopiedPart] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingOpen, setConfirmingOpen] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const del = useMutation({
    mutationFn: () => api.deleteSeo({ id: s.id }),
    onSuccess: (r) => { setNotice(r.message); setConfirmingDelete(false); invalidate(); },
    onError: (e) => setNotice(`Erro: ${e instanceof Error ? e.message : String(e)}`),
  });
  const doCopy = async (part: string, text: string) => {
    if (await copyText(text)) {
      setCopiedPart(part);
      if (copiedTimerRef.current != null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopiedPart(null), 2200);
    } else {
      setNotice("Erro: não consegui copiar aqui dentro — abra a SEO no formulário e copie manualmente.");
    }
  };
  const copyButton = (part: "titulo" | "descricao" | "tags" | "tudo", label: string, text: string) => {
    const copied = copiedPart === part;
    return (
      <button type="button" className={chipBtnCls} aria-label={`${label} de ${s.title}`}
        onClick={() => void doCopy(part, text)}>
        {copied ? <Check size={13} style={{ color: "var(--green)" }} /> : <Copy size={13} />}
        {copied ? "Copiado" : label}
      </button>
    );
  };
  return (
    <article className={`${cardCls} flex h-full min-w-0 flex-col gap-2`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="min-w-0 flex-1 font-bold leading-snug">{s.title}</h4>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold transition-[background-color,color] duration-300 ${s.score >= 75 ? "bg-[#E2F3E8] text-[#1E7A45]" : s.score >= 50 ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#F0F3F2] text-[#3D3742]"}`}
          aria-label={`Score ${s.score} de 100${s.score === 100 ? ", score máximo" : ""}`}>
          {s.score === 100 && <Check size={14} />} Score {s.score}
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--dim)]">
        {s.keyword && <span className="rounded-full bg-[#F7F8F7] px-2.5 py-0.5 font-bold text-[#3D3742]">{s.keyword}</span>}
        <span>Salva em {fmtDateTime(s.updatedAt)}</span>
      </p>
      {s.description && <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-[#3D3742]">{s.description}</p>}
      {s.tags && <p className="break-words text-xs text-[var(--dim)]"><strong className="text-[#3D3742]">Tags:</strong> {s.tags}</p>}
      <span aria-live="polite" className="sr-only">{copiedPart ? "Copiado" : ""}</span>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
        {copyButton("titulo", "Copiar título", s.title)}
        {copyButton("descricao", "Copiar descrição", s.description)}
        {copyButton("tags", "Copiar tags", s.tags)}
        {copyButton("tudo", "Copiar tudo", `Título: ${s.title}\n\nDescrição:\n${s.description}\n\nTags: ${s.tags}`)}
        <button type="button" className={chipBtnCls} aria-label={`Abrir ${s.title} no formulário`}
          onClick={() => (formDiffersFrom(s) ? setConfirmingOpen(true) : onLoad(s))}>
          <FolderOpen size={13} /> Abrir no formulário
        </button>
        <button type="button" className={chipBtnCls} aria-label={`Excluir SEO salva ${s.title}`}
          onClick={() => setConfirmingDelete(true)}>
          <Trash2 size={13} /> Excluir
        </button>
      </div>
      {confirmingOpen && (
        <div className="rounded-2xl bg-[#FEF3C7] p-3 text-sm">
          <p className="mb-2">O formulário tem conteúdo diferente. <strong>Substituir</strong> pelo desta SEO salva?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} onClick={() => { setConfirmingOpen(false); onLoad(s); }}>Sim, carregar esta SEO</button>
            <button type="button" className={ghostCls} onClick={() => setConfirmingOpen(false)}>Manter o formulário</button>
          </div>
        </div>
      )}
      {confirmingDelete && (
        <div className="rounded-2xl bg-[#F0F3F2] p-3 text-sm">
          <p className="mb-2"><strong>Excluir esta SEO salva?</strong> “{s.title}” sai da biblioteca e não dá para desfazer.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} disabled={del.isPending} onClick={() => del.mutate()}><Trash2 size={15} /> Sim, excluir</button>
            <button type="button" className={ghostCls} onClick={() => setConfirmingDelete(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </article>
  );
});

/**
 * Variante de SEO gerada pela IA em accordion: fechada por padrão, o
 * cabeçalho mostra só título, data de geração e o toggle — a lista não
 * ocupa meia tela por variante. Clicar escorre e mostra o conteúdo
 * completo exatamente como gerado (títulos, descrição, capítulos, tags),
 * com copiar e recolher dentro do accordion para o estado fechado ficar
 * limpo. Cada variante lembra se ficou aberta (sessionStorage) e abrir
 * uma não fecha as outras; refresh em segundo plano nunca abre nem fecha
 * sozinho. Card memoizado e isolado: expandir/recolher mexe só nele,
 * sem piscar os vizinhos nem perder scroll/digitação. Conteúdo recolhido
 * fica `inert` (fora do foco/leitor de tela).
 */
const SeoResultCard = memo(function SeoResultCard({ r }: { r: State["seoResults"][number] }) {
  const [expanded, setExpanded] = useDraftState(`seo-variante-${r.id}`, false);
  const headerRef = useRef<HTMLButtonElement>(null);
  const contentId = `seo-variante-conteudo-${r.id}`;
  const collapse = () => { setExpanded(false); headerRef.current?.focus(); };
  return (
    <article data-seo-result-id={r.id} className={cardCls}>
      <button type="button" ref={headerRef} aria-expanded={expanded} aria-controls={contentId}
        aria-label={`${expanded ? "Recolher" : "Ver"} variante de SEO ${r.inputTitle}`}
        onClick={() => setExpanded((p) => !p)}
        className="block w-full rounded-2xl text-left">
        <span className="flex items-start gap-2">
          <span className="line-clamp-2 min-w-0 flex-1 break-words font-bold leading-snug">{r.inputTitle}</span>
          <ChevronDown size={18} aria-hidden="true"
            className={`mt-0.5 shrink-0 text-[var(--accent)] transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-xs font-medium text-[var(--dim)]">Gerado em {fmtDateTime(r.createdAt)}</span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3D3742]">
            {expanded ? "Recolher conteúdo" : "Ver conteúdo completo"}
            <ChevronDown size={13} aria-hidden="true"
              className={`transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
          </span>
        </span>
      </button>
      <div id={contentId} role="region" aria-label={`Conteúdo completo da variante ${r.inputTitle}`}
        aria-hidden={!expanded || undefined} inert={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <CopyButton label="Copiar variante" ariaLabel={`Copiar conteúdo completo da variante ${r.inputTitle}`}
                getText={() => r.result} />
            </div>
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{r.result}</pre>
            <button type="button" className={chipBtnCls} onClick={collapse}
              aria-label={`Recolher a variante ${r.inputTitle} ao fim do conteúdo`}>
              <ChevronDown size={13} aria-hidden="true" className="rotate-180" /> Recolher
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});

function Seo({ seoResults, seoSaved, setNotice, invalidate }: { seoResults: State["seoResults"]; seoSaved: State["seoSaved"]; setNotice: (s: string) => void; invalidate: () => void }) {
  const [title, setTitle] = useDraftState("seo-titulo", "");
  const [description, setDescription] = useDraftState("seo-descricao", "");
  const [tags, setTags] = useDraftState("seo-tags", "");
  const [keyword, setKeyword] = useDraftState("seo-palavra-chave", "");
  const [filter, setFilter] = useDraftState("seo-biblioteca-filtro", "");
  const [error, setError] = useState("");
  const formRef = useRef<HTMLDivElement>(null);
  const { checks, score } = seoChecklist(title, description, tags, keyword);
  const gen = useMutation({
    mutationFn: () => api.generateSeo({ title: title.trim(), description, tags, keyword }),
    onSuccess: () => { setNotice("SEO gerado pela IA e salvo abaixo."); invalidate(); },
    onError: (e) => setNotice(`Erro: ${e instanceof Error ? e.message : String(e)}`),
  });
  const save = useMutation({
    mutationFn: () => api.saveSeo({ keyword: keyword.trim(), title: title.trim(), description, tags }),
    onSuccess: (r) => { setNotice(r.message); invalidate(); },
    onError: (e) => setNotice(`Erro: ${e instanceof Error ? e.message : String(e)}`),
  });
  const alreadySaved = seoSaved.some((x) => x.title.trim().toLowerCase() === title.trim().toLowerCase() && title.trim());
  const visibleSaved = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? seoSaved.filter((x) => `${x.title} ${x.keyword} ${x.tags}`.toLowerCase().includes(q)) : seoSaved;
  }, [seoSaved, filter]);
  const loadSeo = useCallback((saved: SavedSeo) => {
    setKeyword(saved.keyword);
    setTitle(saved.title);
    setDescription(saved.description);
    setTags(saved.tags);
    setError("");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setNotice("SEO carregada no formulário — edite, reteste e salve de novo quando quiser.");
  }, [setKeyword, setTitle, setDescription, setTags, setNotice]);
  // Lê o formulário por ref: o callback é estável e não força os cards da
  // biblioteca a re-renderizar a cada tecla digitada no formulário.
  const formValuesRef = useRef({ title, description, tags, keyword });
  formValuesRef.current = { title, description, tags, keyword };
  const formDiffersFrom = useCallback((saved: SavedSeo) => {
    const f = formValuesRef.current;
    return !!(f.title.trim() || f.description.trim() || f.tags.trim() || f.keyword.trim())
      && !(f.title === saved.title && f.description === saved.description && f.tags === saved.tags && f.keyword === saved.keyword);
  }, []);
  return (
    <Section title="SEO do vídeo" hint="Checklist local instantâneo + variantes de título e descrição otimizada geradas pela IA.">
      <div ref={formRef} className={`${cardCls} grid scroll-mt-4 gap-2 sm:grid-cols-2`}>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Palavra-chave principal
          <input {...FIELDS.generateSeo.keyword} className={inputCls} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Ex.: edição de vídeo com ia" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Título ({title.length}/100)
          <input {...FIELDS.generateSeo.title} data-focus-key="seo-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título que você está avaliando" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)] sm:col-span-2">Descrição ({description.length}/5000)
          <textarea {...FIELDS.generateSeo.description} data-focus-key="seo-descricao" className={inputCls} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cole a descrição aqui…" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)] sm:col-span-2">Tags ({tags.length}/500)
          <input {...FIELDS.generateSeo.tags} className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="tag 1, tag 2, tag 3…" />
        </label>
        {error && <p className="text-sm font-medium text-[#B42318] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button type="button" className={btnCls} disabled={gen.isPending} onClick={() => {
            if (!title.trim()) { setError("Escreva um título para a IA trabalhar em cima dele."); return; }
            setError(""); gen.mutate();
          }}>
            {gen.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />} Gerar variantes com a IA
          </button>
          <button type="button" className={ghostCls} disabled={save.isPending} onClick={() => {
            if (!title.trim()) { setError("Escreva um título antes de salvar a SEO na biblioteca."); return; }
            setError(""); save.mutate();
          }}>
            {save.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <BookmarkPlus size={15} />}
            {alreadySaved ? "Atualizar SEO salva" : "Salvar esta SEO"} · score {score}
          </button>
          {alreadySaved && <span className="text-xs font-medium text-[var(--dim)]">Este título já está na biblioteca — salvar atualiza a entrada, sem duplicar.</span>}
        </div>
      </div>
      <div className={cardCls}>
        <p className="mb-2 flex items-center gap-3"><span className="text-3xl font-semibold" style={{ color: score >= 75 ? "var(--green)" : score >= 50 ? "var(--amber)" : "var(--accent)" }}>{score}</span>
          <span className="text-sm text-[var(--dim)]">score do checklist local{keyword ? "" : " — informe a palavra-chave para valer os itens dela"}</span></p>
        <ul className="space-y-1.5 text-sm">
          {checks.map((c) => (
            <li key={c.label} className="flex items-center gap-2">
              {c.ok ? <Check size={16} style={{ color: "var(--green)" }} /> : <X size={16} className="text-[var(--dim)]" />}
              <span className={c.ok ? "" : "text-[var(--dim)]"}>{c.label}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold tracking-tight text-[var(--text)]">SEOs salvas</h3>
          <span className="rounded-full bg-[#F0F3F2] px-2.5 py-0.5 text-xs font-semibold text-[#3D3742]">{seoSaved.length}</span>
          <span className="text-sm font-medium text-[#3D3742]">Guardadas para copiar na hora de publicar.</span>
        </div>
        {seoSaved.length > 0 && (
          <label className="block">
            <span className="sr-only">Buscar nas SEOs salvas</span>
            <input data-focus-key="seo-biblioteca-filtro" className={inputCls} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar por título, palavra-chave ou tag…" />
          </label>
        )}
        {seoSaved.length === 0
          ? <Empty>Nenhuma SEO salva ainda. Teste uma no formulário acima e toque em <strong>Salvar esta SEO</strong> — ela fica guardada aqui, com score e data, para você copiar título, descrição e tags na hora de publicar.</Empty>
          : visibleSaved.length === 0
            ? <Empty>Nenhuma SEO salva bate com a busca.</Empty>
            : (
              <div className="grid items-stretch gap-3 @2xl:grid-cols-2">
                {visibleSaved.map((saved) => (
                  <SavedSeoCard key={saved.id} s={saved} onLoad={loadSeo} formDiffersFrom={formDiffersFrom}
                    setNotice={setNotice} invalidate={invalidate} />
                ))}
              </div>
            )}
      </div>
      {seoResults.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold tracking-tight text-[var(--text)]">Variantes geradas pela IA</h3>
          <span className="rounded-full bg-[#F0F3F2] px-2.5 py-0.5 text-xs font-semibold text-[#3D3742]">{seoResults.length}</span>
          <span className="text-sm font-medium text-[#3D3742]">Toque numa variante para ver o conteúdo completo.</span>
        </div>
      )}
      {seoResults.map((r) => <SeoResultCard key={r.id} r={r} />)}
    </Section>
  );
}

type EngagementItem = State["engagement"][number];

/** Rascunho salvo no formato antigo (um objeto com todos os cards), se houver. */
function legacyEngagementDraft(id: number): string | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_PREFIX + "engajamento-rascunhos");
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, string>;
    const v = all[String(id)];
    return typeof v === "string" ? v : null;
  } catch { return null; }
}

/**
 * Card de um comentário, isolado do resto da grade:
 * - rascunho é estado LOCAL deste card (digitar não re-renderiza os outros);
 * - cada ação tem sua própria mutation (o "pendente" desabilita só este card,
 *   nunca apaga os botões de todos);
 * - aprovar é otimista e localizado: só este card muda para "enviando", com o
 *   editor montado e a mesma altura — nada colapsa, nada pula de posição;
 * - ignorar/apagar viram um estado no próprio card (com desfazer/fechar),
 *   sem remover o card da grade na cara do usuário.
 */
const EngagementCard = memo(function EngagementCard({ e, mut, phase, statusOverride, fading, onIgnore, onUndoIgnore, onDeleted, onRestoreDeleted, onCloseTombstone }: {
  e: EngagementItem; mut: Mut; phase: "normal" | "ignorado" | "apagado";
  statusOverride?: string; fading?: boolean;
  onIgnore: (id: number) => void; onUndoIgnore: (id: number) => void;
  onDeleted: (item: EngagementItem) => void; onRestoreDeleted: (id: number) => void;
  onCloseTombstone: (id: number) => void;
}) {
  const [localDraft, setLocalDraft] = useDraftState<string | null>(`engajamento-rascunho-${e.id}`, legacyEngagementDraft(e.id));
  const localDraftRef = useRef(localDraft);
  localDraftRef.current = localDraft;
  const [optimistic, setOptimistic] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [collapsing, setCollapsing] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const gen = mut((id: number) => api.generateDraft({ id }));
  const approve = mut((a: { id: number; draft: string }) => api.approveReply(a));
  const setStatus = mut((a: { id: number; status: "ignorado" | "pendente" | "rascunho_pronto" }) => api.updateEngagement(a));
  const del = mut((id: number) => api.deleteEngagement({ id }));

  // O otimismo sai de cena quando o servidor confirma (ou avança) o status.
  useEffect(() => {
    if (optimistic && (e.status === optimistic || (optimistic === "aprovado" && e.status === "respondido"))) {
      setOptimistic(null);
    }
  }, [e.status, optimistic]);

  const draft = localDraft ?? e.draft;
  const displayStatus = phase === "apagado" ? "apagado" : phase === "ignorado" ? "ignorado" : optimistic ?? statusOverride ?? e.status;
  const sending = displayStatus === "aprovado";
  const done = displayStatus === "respondido";
  const locked = phase !== "normal" || sending || done;
  const clearLocalIfUnchanged = (before: string | null) => {
    if (localDraftRef.current === before) setLocalDraft(null);
  };
  const closeTombstone = () => {
    const el = cardRef.current;
    if (!el) { onCloseTombstone(e.id); return; }
    el.style.height = `${el.offsetHeight}px`;
    setCollapsing(true);
    requestAnimationFrame(() => {
      el.style.height = "0px";
      el.style.opacity = "0";
    });
    window.setTimeout(() => onCloseTombstone(e.id), 340);
  };

  return (
    <article ref={cardRef} data-engagement-id={e.id} aria-hidden={fading || undefined}
      className={`${cardCls} flex h-full min-w-0 flex-col gap-2 overflow-hidden transition-opacity duration-300 motion-reduce:transition-none ${fading ? "pointer-events-none opacity-0" : phase !== "normal" ? "opacity-70" : "opacity-100"} ${collapsing ? "transition-[height,opacity] duration-300 motion-reduce:transition-none" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-h-10 min-w-0 flex-1 break-words text-sm leading-snug"><strong>{e.author || "Espectador"}</strong>{e.videoTitle && <span className="text-[var(--dim)]"> · {e.videoTitle}</span>}</p>
        <StatusPill status={displayStatus} />
      </div>
      <p className="whitespace-pre-wrap break-words rounded-2xl bg-[#F7F8F7] px-3.5 py-2.5 text-sm font-medium text-[var(--text)]">“{e.comment}”</p>
      <label className="block text-sm font-medium">Rascunho de resposta
        <textarea data-focus-key={`engajamento-rascunho-${e.id}`} className={`${inputCls} ${locked ? "opacity-75" : ""}`} rows={3}
          value={draft} readOnly={locked} aria-readonly={locked || undefined}
          onChange={(ev) => setLocalDraft(ev.target.value)}
          placeholder="Gere com a IA ou escreva você mesmo…" />
      </label>
      {/* Área de ações com altura idêntica em todos os estados: os botões
          ficam montados (invisíveis) atrás do status, então aprovar/enviar/
          responder/ignorar/apagar nunca colapsa nem estica o card. */}
      <div className="relative mt-auto pt-1">
        <div aria-hidden={locked || confirmingDelete || undefined}
          className={`flex flex-wrap items-center gap-2 ${locked || confirmingDelete ? "invisible pointer-events-none" : ""}`}>
          <button type="button" className={`${ghostCls} ${gen.isPending ? "opacity-50" : ""}`} aria-disabled={gen.isPending || locked || undefined} tabIndex={locked || confirmingDelete ? -1 : undefined} onClick={() => {
            if (gen.isPending || locked) return;
            const before = localDraftRef.current;
            gen.mutate(e.id, { onSuccess: () => clearLocalIfUnchanged(before) });
          }}>
            {gen.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {gen.isPending ? "Gerando…" : "Gerar rascunho com a IA"}
          </button>
          {/* Espaço reservado: aparecer/sumir não muda a altura da fileira. */}
          <button type="button" className={`${ghostCls} ${localDraft != null && e.draft && localDraft !== e.draft && !locked ? "" : "invisible pointer-events-none"}`}
            aria-hidden={!(localDraft != null && e.draft && localDraft !== e.draft) || undefined}
            tabIndex={localDraft != null && e.draft && localDraft !== e.draft && !locked && !confirmingDelete ? undefined : -1}
            onClick={() => setLocalDraft(null)}>
            Usar rascunho da IA
          </button>
          <button type="button" className={btnCls} disabled={!draft.trim() && !locked} aria-disabled={approve.isPending || locked || undefined} tabIndex={locked || confirmingDelete ? -1 : undefined} onClick={() => {
            if (approve.isPending || locked || !draft.trim()) return;
            const sentDraft = draft.trim();
            const before = localDraftRef.current;
            // Otimista e localizado: só este card vira "enviando", na hora,
            // sem esperar refetch e sem mexer nos demais.
            setOptimistic("aprovado");
            approve.mutate({ id: e.id, draft: sentDraft }, {
              onSuccess: () => clearLocalIfUnchanged(before),
              onError: () => setOptimistic(null),
            });
          }}>
            <ShieldCheck size={15} /> Aprovar e enviar
          </button>
          <button type="button" className={`${ghostCls} ${setStatus.isPending ? "opacity-50" : ""}`} aria-disabled={setStatus.isPending || locked || undefined} tabIndex={locked || confirmingDelete ? -1 : undefined} onClick={() => {
            if (setStatus.isPending || locked) return;
            onIgnore(e.id);
            setStatus.mutate({ id: e.id, status: "ignorado" }, { onError: () => onUndoIgnore(e.id) });
          }}>Ignorar</button>
          <button type="button" className={ghostCls} aria-label="Apagar tarefa" aria-disabled={locked || undefined} tabIndex={locked || confirmingDelete ? -1 : undefined} onClick={() => { if (!locked) setConfirmingDelete(true); }}><Trash2 size={15} /></button>
        </div>
        {(locked || confirmingDelete) && (
          <div className="absolute inset-0 flex flex-wrap content-start items-center gap-2">
            {phase === "apagado" ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#3D3742]"><Trash2 size={15} /> Tarefa apagada.</span>
                <button type="button" className={ghostCls} onClick={closeTombstone}>Fechar</button>
              </>
            ) : phase === "ignorado" ? (
              <>
                <span className="text-sm font-bold text-[#3D3742]">Comentário ignorado.</span>
                <button type="button" className={ghostCls} disabled={setStatus.isPending} onClick={() => {
                  onUndoIgnore(e.id);
                  setStatus.mutate({ id: e.id, status: e.draft ? "rascunho_pronto" : "pendente" }, { onError: () => onIgnore(e.id) });
                }}>Desfazer</button>
              </>
            ) : sending ? (
              <span role="status" className="inline-flex items-center gap-2 text-sm font-bold text-[#3D3742]">
                <LoaderCircle size={16} className="animate-spin text-[var(--accent)]" /> Enviando pela API oficial…
              </span>
            ) : done ? (
              <span role="status" className="inline-flex items-center gap-2 text-sm font-bold text-[#1E7A45]">
                <Check size={16} style={{ color: "var(--green)" }} /> Resposta enviada ao YouTube.
              </span>
            ) : (
              <>
                <span className="text-sm font-bold text-[#3D3742]">Apagar esta tarefa?</span>
                <button type="button" className={btnCls} disabled={del.isPending} onClick={() => {
                  setConfirmingDelete(false);
                  onDeleted(e);
                  del.mutate(e.id, { onError: () => onRestoreDeleted(e.id) });
                }}><Trash2 size={15} /> Sim, apagar</button>
                <button type="button" className={ghostCls} onClick={() => setConfirmingDelete(false)}>Cancelar</button>
              </>
            )}
          </div>
        )}
      </div>
      <p className="min-h-8 text-xs leading-snug text-[var(--dim)]">
        {phase === "apagado"
          ? "Ela sai da grade quando você fechar este card."
          : phase === "ignorado"
            ? "Nada foi enviado. Desfaça para voltar a responder."
            : sending
              ? "Aprovado por você — o agente envia com o texto exato acima e confirma aqui."
              : done
                ? "Confirmado pelo agente após o envio pela API oficial."
                : "“Aprovar e enviar” é a sua confirmação: só então o agente envia pela API oficial, com o texto exato acima."}
      </p>
    </article>
  );
});

const EngagementAddForm = memo(function EngagementAddForm({ mut }: { mut: Mut }) {
  const [author, setAuthor] = useDraftState("engajamento-autor", "");
  const [comment, setComment] = useDraftState("engajamento-comentario", "");
  const [videoTitle, setVideoTitle] = useDraftState("engajamento-video", "");
  const [error, setError] = useState("");
  const add = mut(() => api.addEngagement({ author, comment: comment.trim(), videoTitle }));
  return (
    <form className={`${cardCls} grid gap-2 sm:grid-cols-2`} onSubmit={(ev) => {
      ev.preventDefault();
      if (!comment.trim()) { setError("Cole o comentário que você quer responder."); return; }
      setError("");
      const sent = { author, comment: comment.trim(), videoTitle };
      add.mutate(undefined as never, { onSuccess: () => {
        setAuthor((p) => (p === sent.author ? "" : p));
        setComment((p) => (p.trim() === sent.comment ? "" : p));
        setVideoTitle((p) => (p === sent.videoTitle ? "" : p));
      } });
    }}>
      <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Autor
        <input {...FIELDS.addEngagement.author} className={inputCls} value={author} onChange={(ev) => setAuthor(ev.target.value)} placeholder="@espectador" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Vídeo
        <input {...FIELDS.addEngagement.videoTitle} className={inputCls} value={videoTitle} onChange={(ev) => setVideoTitle(ev.target.value)} placeholder="Título do vídeo (opcional)" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)] sm:col-span-2">Comentário
        <textarea {...FIELDS.addEngagement.comment} data-focus-key="engajamento-comentario" className={inputCls} rows={2} value={comment} onChange={(ev) => setComment(ev.target.value)} placeholder="Cole o comentário aqui…" />
      </label>
      {error && <p className="text-sm font-medium text-[#B42318] sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2"><button type="submit" className={btnCls} disabled={add.isPending}><Plus size={15} /> Adicionar tarefa</button></div>
    </form>
  );
});

const FetchCommentsButton = memo(function FetchCommentsButton({ mut }: { mut: Mut }) {
  const fetchComments = mut(() => api.createRequest({ type: "engajamento", payload: "Busque comentários recentes do canal pela API oficial e grave tarefas com rascunhos via saveReplyDrafts. Não envie nenhuma resposta." }));
  return (
    <button type="button" className={btnCls} disabled={fetchComments.isPending} onClick={() => fetchComments.mutate(undefined as never)}>
      {fetchComments.isPending ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />} Buscar comentários com a IA
    </button>
  );
});

/** Status encerrados: saem da grade do topo e vivem nos accordions da base. */
const ENGAGEMENT_CONCLUDED = new Set(["respondido", "ignorado", "apagado"]);
/** Tempo que o card concluído fica no lugar, mostrando o desfecho, antes de migrar. */
const ENGAGEMENT_LINGER_MS = 7000;

/**
 * Accordion da base da página (respondidos, ignorados, publicadas):
 * fechado por padrão, abre com transição suave de altura e lembra como o
 * usuário deixou (sessionStorage) — refresh em segundo plano nunca abre
 * nem fecha sozinho. Conteúdo recolhido fica `inert`.
 */
function BaseAccordion({ id, title, count, hint, open, onToggle, children }: {
  id: string; title: string; count: number; hint: string;
  open: boolean; onToggle: () => void; children: ReactNode;
}) {
  const contentId = `accordion-${id}`;
  return (
    <div className="[contain:layout_style] overflow-hidden rounded-3xl bg-white text-[var(--text)] shadow-sm">
      <button type="button" aria-expanded={open} aria-controls={contentId} onClick={onToggle}
        aria-label={`${open ? "Recolher" : "Ver"} ${title.toLowerCase()} (${count})`}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-base font-bold tracking-tight">
            {title}
            <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-[#F0F3F2] px-2 py-0.5 text-xs font-semibold text-[#3D3742]">{count}</span>
          </span>
          <span className="mt-0.5 block text-xs font-medium text-[var(--dim)]">{hint}</span>
        </span>
        <span className="hidden shrink-0 text-xs font-semibold text-[#3D3742] sm:inline">{open ? "Recolher" : "Ver"}</span>
        <ChevronDown size={20} aria-hidden="true"
          className={`shrink-0 text-[var(--accent)] transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={contentId} role="region" aria-label={`${title} (${count})`}
        aria-hidden={!open || undefined} inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Engajamento({ engagement, mut }: { engagement: State["engagement"]; mut: Mut }) {
  // Não respondidos (pendente/rascunho/enviando) sempre no topo. Respondidos
  // vivem num accordion fechado na base; ignorados/apagados, em outro.
  // Ignorar/apagar nesta sessão continua sendo estado do próprio card
  // (desfazer/fechar) — e card que conclui (respondido/ignorado/apagado)
  // fica no lugar mostrando o desfecho por alguns segundos antes de migrar
  // para o accordion, sem a grade se reorganizar na cara do usuário.
  const [sessionIgnored, setSessionIgnored] = useState<ReadonlySet<number>>(() => new Set());
  const [sessionRestored, setSessionRestored] = useState<ReadonlySet<number>>(() => new Set());
  const [tombstones, setTombstones] = useState<Record<number, EngagementItem>>({});
  const [lingering, setLingering] = useState<ReadonlySet<number>>(() => new Set());
  const [fading, setFading] = useState<ReadonlySet<number>>(() => new Set());
  const [respondidosOpen, setRespondidosOpen] = useDraftState("engajamento-respondidos-aberto", false);
  const [encerradosOpen, setEncerradosOpen] = useDraftState("engajamento-encerrados-aberto", false);
  const rootRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef(new Map<number, number>());
  const prevStatusRef = useRef<Map<number, string> | null>(null);

  const cancelMigration = useCallback((id: number) => {
    const t = timersRef.current.get(id);
    if (t != null) { window.clearTimeout(t); timersRef.current.delete(id); }
  }, []);
  const scheduleMigration = useCallback((id: number, delay: number = ENGAGEMENT_LINGER_MS) => {
    cancelMigration(id);
    const t = window.setTimeout(() => {
      timersRef.current.delete(id);
      // Nunca migra enquanto o usuário digita nesta aba ou está com o foco
      // dentro do próprio card (ex.: prestes a desfazer): espera uma pausa.
      const root = rootRef.current;
      const active = document.activeElement;
      const cardEl = root?.querySelector(`[data-engagement-id="${id}"]`);
      const busy = !!(root && active instanceof HTMLElement && root.contains(active)
        && (isEditable(active) || (cardEl != null && cardEl.contains(active))));
      if (busy) { scheduleMigration(id, 3000); return; }
      setFading((prev) => new Set(prev).add(id));
      const t2 = window.setTimeout(() => {
        timersRef.current.delete(id);
        setLingering((prev) => { const n = new Set(prev); n.delete(id); return n; });
        setFading((prev) => { const n = new Set(prev); n.delete(id); return n; });
      }, 400);
      timersRef.current.set(id, t2);
    }, delay);
    timersRef.current.set(id, t);
  }, [cancelMigration]);
  useEffect(() => {
    const timers = timersRef.current;
    return () => { for (const t of timers.values()) window.clearTimeout(t); timers.clear(); };
  }, []);

  const onIgnore = useCallback((id: number) => {
    setSessionRestored((prev) => { const n = new Set(prev); n.delete(id); return n; });
    setSessionIgnored((prev) => new Set(prev).add(id));
  }, []);
  const onUndoIgnore = useCallback((id: number) => {
    cancelMigration(id);
    setLingering((prev) => { const n = new Set(prev); n.delete(id); return n; });
    setFading((prev) => { const n = new Set(prev); n.delete(id); return n; });
    setSessionIgnored((prev) => { const n = new Set(prev); n.delete(id); return n; });
    // Otimista: volta ao topo já, sem esperar o refetch confirmar.
    setSessionRestored((prev) => new Set(prev).add(id));
  }, [cancelMigration]);
  const onDeleted = useCallback((item: EngagementItem) => setTombstones((prev) => ({ ...prev, [item.id]: item })), []);
  const onRestoreDeleted = useCallback((id: number) => {
    cancelMigration(id);
    setLingering((prev) => { const n = new Set(prev); n.delete(id); return n; });
    setFading((prev) => { const n = new Set(prev); n.delete(id); return n; });
    setTombstones((prev) => { const n = { ...prev }; delete n[id]; return n; });
  }, [cancelMigration]);
  const onCloseTombstone = onRestoreDeleted;

  // Status efetivo = servidor + otimismo da sessão (ignorar/desfazer/apagar).
  const items = useMemo(() => {
    const byId = new Map<number, EngagementItem>();
    for (const e of engagement) byId.set(e.id, e);
    for (const item of Object.values(tombstones)) {
      if (!byId.has(item.id)) byId.set(item.id, item);
    }
    // Ordem crescente estável dentro de cada seção: novos entram no fim.
    return [...byId.values()].sort((a, b) => a.id - b.id).map((e) => ({
      e,
      effective: e.id in tombstones ? "apagado"
        : sessionRestored.has(e.id) ? (e.draft ? "rascunho_pronto" : "pendente")
        : sessionIgnored.has(e.id) ? "ignorado"
        : e.status,
    }));
  }, [engagement, tombstones, sessionIgnored, sessionRestored]);

  // Transição para encerrado durante a sessão: o card conclui no lugar e só
  // depois migra. Na primeira leitura, encerrados vão direto ao accordion.
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = new Map(items.map(({ e, effective }) => [e.id, effective]));
    if (!prev) return;
    for (const { e, effective } of items) {
      const before = prev.get(e.id);
      if (before == null) continue;
      if (!ENGAGEMENT_CONCLUDED.has(before) && ENGAGEMENT_CONCLUDED.has(effective)) {
        setLingering((p) => new Set(p).add(e.id));
        scheduleMigration(e.id);
      } else if (ENGAGEMENT_CONCLUDED.has(before) && !ENGAGEMENT_CONCLUDED.has(effective)) {
        cancelMigration(e.id);
        setLingering((p) => { const n = new Set(p); n.delete(e.id); return n; });
        setFading((p) => { const n = new Set(p); n.delete(e.id); return n; });
      }
    }
  }, [items, scheduleMigration, cancelMigration]);

  // Desfazer confirmado pelo servidor: o otimismo sai de cena.
  useEffect(() => {
    setSessionRestored((prev) => {
      if (prev.size === 0) return prev;
      const byId = new Map(engagement.map((e) => [e.id, e.status]));
      const next = new Set([...prev].filter((id) => byId.get(id) === "ignorado"));
      return next.size === prev.size ? prev : next;
    });
  }, [engagement]);

  const naoRespondidos = items.filter(({ effective }) => !ENGAGEMENT_CONCLUDED.has(effective));
  const top = items.filter(({ e, effective }) => !ENGAGEMENT_CONCLUDED.has(effective) || lingering.has(e.id));
  const respondidos = items.filter(({ e, effective }) => effective === "respondido" && !lingering.has(e.id));
  const encerrados = items.filter(({ e, effective }) => (effective === "ignorado" || effective === "apagado") && !lingering.has(e.id));

  const renderCard = ({ e, effective }: { e: EngagementItem; effective: string }) => (
    <EngagementCard key={e.id} e={e} mut={mut} statusOverride={effective} fading={fading.has(e.id)}
      phase={effective === "apagado" ? "apagado" : effective === "ignorado" ? "ignorado" : "normal"}
      onIgnore={onIgnore} onUndoIgnore={onUndoIgnore}
      onDeleted={onDeleted} onRestoreDeleted={onRestoreDeleted} onCloseTombstone={onCloseTombstone} />
  );
  const gridCls = "grid items-stretch gap-3 @xl:grid-cols-2 @3xl:grid-cols-3";

  return (
    <Section title="Engajamento" hint="Não respondidos no topo; respondidos no accordion no fim da página. Nada é enviado sem a sua aprovação explícita."
      action={<FetchCommentsButton mut={mut} />}>
      <div ref={rootRef} className="space-y-4">
        <div className="space-y-3">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-[var(--text)] sm:text-xl">
            Não respondidos
            <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-[#F0F3F2] px-2 py-0.5 text-xs font-semibold text-[#3D3742]">{naoRespondidos.length}</span>
          </h3>
          {top.length === 0 ? (
            items.length === 0
              ? <Empty>Nenhum comentário na caixa. Busque com a IA (após conectar o Google) ou cole um comentário no formulário abaixo.</Empty>
              : (
                <div className="rounded-3xl border border-dashed border-emerald-300/80 bg-white p-6 text-center shadow-sm">
                  <p className="inline-flex items-center gap-2 text-base font-semibold text-[#1E7A45]">
                    <Check size={18} style={{ color: "var(--green)" }} /> Tudo respondido por aqui.
                  </p>
                  <p className="mt-1 text-sm text-[var(--dim)]">Nenhum comentário aguardando você. Os já respondidos estão no accordion no fim da página.</p>
                </div>
              )
          ) : (
            <div className={gridCls}>{top.map(renderCard)}</div>
          )}
        </div>
        <EngagementAddForm mut={mut} />
        {respondidos.length > 0 && (
          <BaseAccordion id="respondidos" title="Respondidos" count={respondidos.length}
            hint="Respostas já enviadas ao YouTube — abra quando quiser rever."
            open={respondidosOpen} onToggle={() => setRespondidosOpen((p) => !p)}>
            <div className={gridCls}>{respondidos.map(renderCard)}</div>
          </BaseAccordion>
        )}
        {encerrados.length > 0 && (
          <BaseAccordion id="encerrados" title="Ignorados e apagados" count={encerrados.length}
            hint="Fora da fila de resposta. Ignorado dá para desfazer aqui dentro."
            open={encerradosOpen} onToggle={() => setEncerradosOpen((p) => !p)}>
            <div className={gridCls}>{encerrados.map(renderCard)}</div>
          </BaseAccordion>
        )}
      </div>
    </Section>
  );
}

function Conexoes({ settings, mut }: { settings: State["settings"]; mut: Mut }) {
  const [channelHandle, setChannelHandle, clearChannelHandle] = useDraftState("conexao-canal", settings.channelHandle);
  const [niche, setNiche, clearNiche] = useDraftState("conexao-nicho", settings.niche);
  const [region, setRegion, clearRegion] = useDraftState("conexao-regiao", settings.region);
  // Só sincroniza com o servidor enquanto você não editou nada aqui.
  const typedRef = useRef(hasDraft("conexao-canal") || hasDraft("conexao-nicho") || hasDraft("conexao-regiao"));
  useEffect(() => {
    if (typedRef.current) return;
    setChannelHandle(settings.channelHandle);
    setNiche(settings.niche);
    setRegion(settings.region);
  }, [settings, setChannelHandle, setNiche, setRegion]);
  const markSaved = () => { typedRef.current = false; clearChannelHandle(); clearNiche(); clearRegion(); };
  const save = mut((connectionStatus: string) => api.saveSettings({ channelHandle: channelHandle.trim(), niche: niche.trim(), region: region.trim(), connectionStatus }));
  const steps = [
    "Abra o Google Cloud Console (console.cloud.google.com) com a conta dona do canal e crie um projeto novo, ex.: “Painel do Criador”.",
    "Em “APIs e serviços → Biblioteca”, ative a YouTube Data API v3 e a YouTube Analytics API.",
    "Em “Google Auth Platform”, configure o branding (nome do app, e-mail de suporte, página inicial e política de privacidade — modelo no repositório público, em branding/) e os escopos: youtube.force-ssl, youtube.readonly e yt-analytics.readonly. Publique o app em produção ou adicione sua conta como testadora em Audience → Test users (sem isso dá 403 access_denied).",
    "Em “Credenciais”, crie um ID do cliente OAuth do tipo “Aplicativo da Web” e cadastre o URI de redirecionamento autorizado da conexão do Muse: https://agent.meta.ai/api/hatch/oauth/callback",
    "Informe o client ID e o client secret somente na tela segura de conexão do Muse, quando o agente abrir o registro da conexão custom.youtube — nunca no chat, nunca aqui no painel e nunca no repositório. A credencial fica no cofre seguro do Muse, fora deste banco.",
    "Autorize com a conta dona do canal, volte aqui, marque o status como “credenciais entregues” e toque em “Atualizar com a IA” na aba Painel para validar a conexão.",
  ];
  return (
    <Section title="Conexões" hint="Cada criador usa as próprias credenciais do Google Cloud. Este painel guarda só o status — nenhum segredo fica no banco.">
      <div className={`${cardCls} space-y-3`}>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <strong>Status da conexão Google:</strong>
          <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: "var(--surface2)" }}>
            {settings.connectionStatus === "conectado" ? "Conectado e validado" : settings.connectionStatus === "credenciais_entregues" ? "Conectado na tela segura — aguardando validação" : "Não conectado"}
          </span>
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          {steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
        <p className="flex items-start gap-2 rounded-2xl bg-[var(--surface2)] px-3.5 py-2.5 text-sm">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
          Sem a conexão, o painel continua útil: tendências vêm de busca web rotulada como tal, e upload/respostas ficam aguardando — nada é publicado nem respondido sem a sua confirmação e sem a API oficial.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnCls} disabled={save.isPending} onClick={() => save.mutate("credenciais_entregues", { onSuccess: markSaved })}>Já conectei na tela segura do Muse</button>
          <button type="button" className={ghostCls} disabled={save.isPending} onClick={() => save.mutate("nao_conectado", { onSuccess: markSaved })}>Marcar como não conectado</button>
        </div>
      </div>
      <form className={`${cardCls} grid gap-2 sm:grid-cols-3`} onSubmit={(e) => { e.preventDefault(); save.mutate(settings.connectionStatus, { onSuccess: markSaved }); }}>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Canal
          <input {...FIELDS.saveSettings.channelHandle} data-focus-key="conexao-canal" className={inputCls} value={channelHandle} onChange={(e) => { typedRef.current = true; setChannelHandle(e.target.value); }} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Nicho
          <input {...FIELDS.saveSettings.niche} data-focus-key="conexao-nicho" className={inputCls} value={niche} onChange={(e) => { typedRef.current = true; setNiche(e.target.value); }} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--dim)]">Região
          <input {...FIELDS.saveSettings.region} data-focus-key="conexao-regiao" className={inputCls} value={region} onChange={(e) => { typedRef.current = true; setRegion(e.target.value.toUpperCase()); }} />
        </label>
        <div className="sm:col-span-3"><button type="submit" className={btnCls} disabled={save.isPending}><Check size={15} /> Salvar canal e nicho</button></div>
      </form>
    </Section>
  );
}

// Painéis memoizados por fatia de dados: progresso de pedido ou mudança em
// outra aba não re-renderiza (nem perturba) a aba em que você está.
const IdeiasPanel = memo(Ideias);
const QuadroPanel = memo(Quadro);
const LivesPanel = memo(Lives);
const PainelPanel = memo(Painel);
const UploadPanel = memo(UploadTab);
const SeoPanel = memo(Seo);
const EngajamentoPanel = memo(Engajamento);
const ConexoesPanel = memo(Conexoes);
const RequestsPanel = memo(RequestsSidebar);
const TrendCardPanel = memo(TrendCard);
