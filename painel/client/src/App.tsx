import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
Flame, LayoutGrid, Radio, BarChart3, Upload, SearchCheck, MessagesSquare, PlugZap,
Play, Eye, Bookmark, X, Rocket, Sparkles, RefreshCw, Trash2, Plus, Check, Clock,
ExternalLink, ShieldCheck, CircleAlert, LoaderCircle, Copy, BookmarkPlus, FolderOpen,
History, ChevronDown, PanelRightClose, PanelRightOpen, FileText,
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
  { id: "ideias", label: "Ideias", icon: Flame },
  { id: "quadro", label: "Quadro", icon: LayoutGrid },
  { id: "lives", label: "Lives", icon: Radio },
  { id: "painel", label: "Painel", icon: BarChart3 },
  { id: "upload", label: "Upload", icon: Upload },
  { id: "seo", label: "SEO", icon: SearchCheck },
  { id: "engajamento", label: "Engajar", icon: MessagesSquare },
  { id: "conexoes", label: "Conexão", icon: PlugZap },
] as const;
type TabId = (typeof TABS)[number]["id"];

const inputCls = "w-full rounded-2xl border border-white/70 bg-white/55 px-3.5 py-2 text-base font-medium text-zinc-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_-12px_rgba(80,40,50,0.35)] outline-none backdrop-blur-xl backdrop-saturate-150 transition-[border-color,background-color,box-shadow] duration-200 placeholder:text-zinc-500 focus:border-[var(--accent)] focus:bg-white/75 focus:ring-4 focus:ring-red-500/15";
const btnCls = "inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-extrabold text-[var(--on-accent)] shadow-[0_10px_24px_-10px_rgba(216,30,60,0.75),inset_0_1px_0_rgba(255,255,255,0.45)] transition-[filter,opacity] duration-200 hover:brightness-110 disabled:opacity-50";
const ghostCls = "inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/55 px-3.5 py-2 text-sm font-bold text-zinc-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_-12px_rgba(80,40,50,0.4)] backdrop-blur-xl backdrop-saturate-150 transition-[background-color,opacity] duration-200 hover:bg-white/85 disabled:opacity-50";
const chipBtnCls = "inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/55 px-3 py-1.5 text-xs font-bold text-zinc-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_-12px_rgba(80,40,50,0.4)] backdrop-blur-xl backdrop-saturate-150 transition-[background-color,opacity] duration-200 hover:bg-white/85 disabled:opacity-50";
const cardCls = "[contain:layout_style] rounded-[1.75rem] border border-white/60 bg-gradient-to-b from-white/70 to-white/45 p-4 text-zinc-900 shadow-[0_24px_44px_-22px_rgba(90,45,60,0.4),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl backdrop-saturate-150";
const pillGlassCls = "border border-white/70 bg-white/55 text-zinc-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-14px_rgba(80,40,50,0.45)] backdrop-blur-xl backdrop-saturate-150";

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
 * Área 16:9 do vídeo: mostra a thumbnail guardada no painel e, ao clicar,
 * monta o player oficial do YouTube (iframe só sob clique, para não pesar
 * a página). O iframe vai SEM atributo sandbox: com sandbox os scripts do
 * player eram bloqueados no app e a área ficava morta (testado no Mac).
 *
 * Se mesmo assim o frame hospedeiro bloquear iframe externo, o bloqueio é
 * detectado (o iframe "carrega" um about:blank legível, enquanto o player
 * real é cross-origin e ilegível) e a área volta na hora para a thumbnail
 * com um botão grande "Assistir no YouTube" — nunca área em branco. Se o
 * carregamento travar, o mesmo botão aparece sobre a área. Nenhum aviso
 * intercepta cliques do player (pointer-events-none). "Voltar à thumb" só
 * desmonta o player deste card.
 */
const VideoPlayer = memo(function VideoPlayer({ title, url, thumbnailUrl, badge, suspended = false }: { title: string; url: string; thumbnailUrl?: string | null; badge?: ReactNode; suspended?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // Aba oculta (painéis ficam montados): pausa o vídeo sem desmontar o
  // player, para ele continuar de onde parou ao voltar — sem áudio vazando.
  useEffect(() => {
    if (suspended && playing) {
      iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: "" }), "*");
    }
  }, [suspended, playing]);
  const [playerLoaded, setPlayerLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failedThumbs, setFailedThumbs] = useState<string[]>([]);
  // Carregamento travado (sem onLoad em 7s): oferece o caminho do YouTube
  // sem desmontar o iframe, que pode ainda concluir atrás do aviso.
  useEffect(() => {
    if (!playing || playerLoaded || blocked) return;
    const t = setTimeout(() => setStalled(true), 7000);
    return () => clearTimeout(t);
  }, [playing, playerLoaded, blocked, attempt]);
  const id = youtubeId(url);
  const derivedThumb = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  // A primeira thumbnail exibida fica: se o servidor devolver outra URL para
  // o mesmo vídeo num refresh (link assinado novo), a imagem NÃO troca nem
  // recarrega — só muda se a atual falhar ou se o vídeo do card mudar.
  const stableThumbRef = useRef<{ id: string | null; src: string | null }>({ id: null, src: null });
  if (stableThumbRef.current.id !== id) stableThumbRef.current = { id, src: null };
  const candidate = [thumbnailUrl, derivedThumb].find((s): s is string => !!s && !failedThumbs.includes(s)) ?? null;
  if (!stableThumbRef.current.src || failedThumbs.includes(stableThumbRef.current.src)) {
    stableThumbRef.current.src = candidate;
  }
  const thumb = stableThumbRef.current.src;
  const stop = (e: { preventDefault: () => void; stopPropagation: () => void }) => { e.preventDefault(); e.stopPropagation(); };
  const start = () => { setBlocked(false); setStalled(false); setPlayerLoaded(false); setAttempt((a) => a + 1); setPlaying(true); };
  const backToThumb = () => { setPlaying(false); setPlayerLoaded(false); setBlocked(false); setStalled(false); };
  const onPlayerLoad = (e: { currentTarget: HTMLIFrameElement }) => {
    let href: string | null = null;
    try { href = e.currentTarget.contentWindow?.location.href ?? null; } catch { href = null; }
    if (href && (href.startsWith("about:") || href.startsWith("chrome-error:"))) { setBlocked(true); setStalled(false); return; }
    setPlayerLoaded(true); setStalled(false);
  };
  return (
    <div className="w-full">
      <div className="relative aspect-video w-full overflow-hidden bg-[var(--surface2)]">
        {thumb
          ? <img src={thumb} alt={playing && !blocked ? "" : `Thumbnail de ${title}`} aria-hidden={(playing && !blocked) || undefined} className="absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" draggable={false} onError={() => setFailedThumbs((f) => [...f, thumb])} />
          : <div className="absolute inset-0 flex items-center justify-center text-[var(--dim)]"><Play size={40} /></div>}
        {playing && id && blocked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/45 px-4 text-center">
            <p className="text-sm font-bold text-white">O app bloqueou o player aqui dentro.</p>
            <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
              aria-label={`Assistir ${title} no YouTube`}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-base font-extrabold text-white shadow-[0_16px_32px_-10px_rgba(216,30,60,0.85)] transition hover:brightness-110">
              <Play size={18} fill="currentColor" /> Assistir no YouTube
            </a>
            <button type="button" onClick={(e) => { stop(e); start(); }}
              className="text-xs font-bold text-white/85 underline-offset-2 hover:underline">
              Tentar o player de novo
            </button>
            <button type="button"
              onClick={(e) => { stop(e); backToThumb(); }}
              aria-label={`Voltar à thumbnail de ${title}`}
              className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/45 px-3 py-1.5 backdrop-blur-xl text-xs font-extrabold text-white ring-1 ring-white/40 transition hover:bg-[var(--accent)]">
              <X size={14} /> Voltar à thumb
            </button>
          </div>
        ) : playing && id ? (
          <>
            <iframe
              ref={iframeRef}
              key={attempt}
              src={`https://www.youtube.com/embed/${id}?autoplay=1&rel=0&enablejsapi=1`}
              title={title}
              className="absolute inset-0 h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="eager"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={onPlayerLoad}
            />
            {!playerLoaded && !stalled && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 px-4 text-center text-white" role="status">
                <LoaderCircle size={28} className="animate-spin" />
                <span className="text-sm font-bold">Carregando o player…</span>
              </div>
            )}
            {stalled && !playerLoaded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/60 px-4 text-center">
                <p className="pointer-events-none text-sm font-bold text-white">O player está demorando para carregar aqui.</p>
                <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                  aria-label={`Assistir ${title} no YouTube`}
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-base font-extrabold text-white shadow-[0_16px_32px_-10px_rgba(216,30,60,0.85)] transition hover:brightness-110">
                  <Play size={18} fill="currentColor" /> Assistir no YouTube
                </a>
              </div>
            )}
            <button type="button"
              onClick={(e) => { stop(e); backToThumb(); }}
              aria-label={`Voltar à thumbnail de ${title}`}
              className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/45 px-3 py-1.5 backdrop-blur-xl text-xs font-extrabold text-white ring-1 ring-white/40 transition hover:bg-[var(--accent)]">
              <X size={14} /> Voltar à thumb
            </button>
          </>
        ) : (
          <>
            {id && (
              <button type="button"
                onClick={(e) => { stop(e); start(); }}
                aria-label={`Assistir ${title} no painel`}
                className="group absolute inset-0 flex items-center justify-center bg-black/10 transition hover:bg-black/30">
                <span className="flex h-14 w-20 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-[0_16px_32px_-10px_rgba(216,30,60,0.85)] transition group-hover:scale-105">
                  <Play size={28} fill="currentColor" />
                </span>
              </button>
            )}
            {badge}
          </>
        )}
      </div>
      {playing && id && !blocked && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-white/65 px-3.5 py-2 text-xs text-zinc-800 backdrop-blur-xl">
          <span className="font-medium text-zinc-600">Não carregou aqui dentro?</span>
          <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
            aria-label={`Assistir ${title} no YouTube`}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:brightness-110">
            <Play size={12} fill="currentColor" /> Assistir no YouTube <ExternalLink size={12} />
          </a>
        </div>
      )}
    </div>
  );
});

function Section({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-[var(--accent)] sm:text-3xl">{title}</h2>
          {hint && <p className={`mt-1.5 inline-block max-w-full rounded-2xl px-4 py-1.5 text-sm font-medium sm:rounded-full ${pillGlassCls}`}>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-[1.75rem] border border-dashed border-red-200/80 bg-white/50 p-6 text-center text-sm text-zinc-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl backdrop-saturate-150">{children}</div>;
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
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ring-1 ring-white/70 backdrop-blur-xl transition-[background-color,color] duration-300"
      style={{ background: hot ? "var(--accent)" : good ? "rgba(220,252,231,0.85)" : "rgba(255,255,255,0.65)", color: hot ? "#ffffff" : good ? "#166534" : "#3f3f46" }}>
      <span aria-hidden="true" className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        {status === "trabalhando" && <LoaderCircle size={12} className="animate-spin" />}
        {good && <Check size={12} />}
      </span>
      {map[status] ?? status}
    </span>
  );
}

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
      return api.getState({});
    },
    // Polling só acelera enquanto há pedido do agente rodando. Roda mesmo
    // com a página oculta/sem foco: aplicar dados novos é inofensivo (nada
    // remonta, rascunhos e foco são preservados) e o painel já está
    // atualizado quando o usuário volta.
    refetchInterval: (query) =>
      query.state.data?.requests.some((r) => r.status === "recebido" || r.status === "trabalhando") ? 6000 : 30000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    // Refetch nunca troca a tela por loading/vazio: o conteúdo atual fica
    // até o novo chegar, e só o que mudou é aplicado no lugar.
    placeholderData: keepPreviousData,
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
  const prevReqRef = useRef<Map<number, string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const prev = prevReqRef.current;
    if (prev) {
      for (const r of data.requests) {
        const before = prev.get(r.id);
        if (!before || before === r.status || (before !== "recebido" && before !== "trabalhando")) continue;
        if (r.status === "concluido") pushToast(`Pedido #${r.id} concluído — painel atualizado em segundo plano.`, "done");
        else if (r.status === "aguardando_confirmacao") pushToast(`Pedido #${r.id} aguardando sua confirmação.`);
        else if (r.status === "erro") pushToast(`Pedido #${r.id} falhou — veja em “Pedidos ao agente”.`, "error");
      }
    }
    prevReqRef.current = new Map(data.requests.map((r) => [r.id, r.status]));
  }, [data, pushToast]);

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
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const activeCount = data?.requests.filter((r) => r.status === "recebido" || r.status === "trabalhando").length ?? 0;
  const collapseSidebar = useCallback(() => setSidebarCollapsed(true), [setSidebarCollapsed]);
  const expandSidebar = useCallback(() => setSidebarCollapsed(false), [setSidebarCollapsed]);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    floatingBtnRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!drawerOpen) return;
    if (window.innerWidth < 1080) drawerCloseRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeDrawer(); };
    // Trava a rolagem do fundo só enquanto a gaveta cobre a tela estreita.
    const lock = () => { document.body.style.overflow = window.innerWidth < 1080 ? "hidden" : ""; };
    lock();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", lock);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", lock);
      document.body.style.overflow = "";
    };
  }, [drawerOpen, closeDrawer]);

  return (
    <div className="yt-grid-bg min-h-screen text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -right-14 top-20 flex h-24 w-32 rotate-12 items-center justify-center rounded-[2rem] bg-gradient-to-br from-[#ff3355] to-[#c4001d] shadow-[0_24px_44px_-16px_rgba(216,30,60,0.8)] sm:-right-8 sm:h-32 sm:w-44">
          <Play size={44} className="text-white" fill="currentColor" />
        </div>
        <div className="absolute -left-16 top-[62%] flex h-20 w-28 -rotate-12 items-center justify-center rounded-[1.75rem] bg-gradient-to-br from-[#ff3355] to-[#c4001d] opacity-90 shadow-[0_24px_44px_-16px_rgba(216,30,60,0.8)] sm:-left-10 sm:h-28 sm:w-40">
          <Play size={38} className="text-white" fill="currentColor" />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1500px] items-start gap-4 px-4">
      {/* @container: as grades respondem à largura real da coluna principal
          (com sidebar aberta, recolhida ou em gaveta), não à da janela. */}
      <main className="@container relative z-10 min-w-0 flex-1 pb-28 pt-4">
        <header className="relative mb-4">
          <div className="pr-28 sm:pr-44">
            <p className={`inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-4 text-sm font-bold ${pillGlassCls}`}>
              <span className="flex h-7 w-9 items-center justify-center rounded-full bg-[var(--accent)]"><Play size={14} fill="currentColor" /></span>
              {data?.settings.channelHandle ?? "@seucanal"}
            </p>
            <h1 className="mt-2 text-4xl font-black leading-none tracking-tight text-[var(--accent)] sm:text-6xl">O que gravar a seguir?</h1>
            <p className={`mt-2.5 inline-block max-w-full rounded-2xl px-4 py-1.5 text-sm font-medium sm:rounded-full ${pillGlassCls}`}>Tendências, lives, upload, SEO e engajamento — nada publica sem a sua confirmação.</p>
          </div>
          <span aria-hidden={pendingConfirm === 0 || undefined}
            className={`absolute right-0 top-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-extrabold text-white shadow-[0_12px_26px_-10px_rgba(216,30,60,0.9)] transition-opacity duration-300 sm:px-3.5 sm:text-sm ${pendingConfirm > 0 ? "opacity-100" : "pointer-events-none opacity-0"}`}>
            <CircleAlert size={14} /> {pendingConfirm || lastPendingRef.current} aguardando você
          </span>
        </header>

        {state.isPending && !data && <Empty>Carregando seu painel…</Empty>}
        {state.error && !data && <Empty>Não consegui carregar. <button type="button" className={ghostCls} onClick={() => state.refetch()}>Tentar de novo</button></Empty>}
        {data && (
          <>
            {/* Todas as abas ficam montadas (só ocultas): trocar de aba ou
                receber dados novos nunca apaga rascunho, player ou posição. */}
            <div className={activeTab === "ideias" ? "" : "hidden"}>
              <IdeiasPanel trends={data.trends} settings={data.settings} ideasCount={data.ideas.length} mut={mut} goQuadro={goQuadro} active={activeTab === "ideias"} transcriptions={data.transcriptions} requests={data.requests} />
            </div>
            <div className={activeTab === "quadro" ? "" : "hidden"}>
              <QuadroPanel ideas={data.ideas} requests={data.requests} mut={mut} />
            </div>
            <div className={activeTab === "lives" ? "" : "hidden"}>
              <LivesPanel lives={data.lives} mut={mut} />
            </div>
            <div className={activeTab === "painel" ? "" : "hidden"}>
              <PainelPanel channel={data.channel} settings={data.settings} mut={mut} goConexoes={goConexoes} active={activeTab === "painel"} />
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

      {sidebarCollapsed && (
        <div className="sticky top-4 z-10 mt-4 hidden shrink-0 min-[1080px]:block">
          <button type="button" onClick={expandSidebar}
            aria-label={`Expandir histórico de pedidos ao agente${activeCount ? ` (${activeCount} em andamento)` : ""}`}
            className={`relative flex w-11 flex-col items-center gap-2 rounded-full py-3.5 text-zinc-800 transition hover:bg-white/85 ${pillGlassCls}`}>
            <PanelRightOpen size={19} />
            <History size={19} className="text-[var(--accent)]" />
            <span aria-hidden="true" className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-black text-white transition-opacity duration-300 ${activeCount > 0 ? "opacity-100" : "opacity-0"}`}>{activeCount || "0"}</span>
          </button>
        </div>
      )}
      {/* Sidebar de pedidos: fixa/sticky com rolagem própria no desktop;
          abaixo de 1080px vira gaveta à direita (mesmo elemento, sem
          remontar — scroll e item expandido ficam intactos). */}
      <aside aria-label="Histórico de pedidos ao agente"
        className={`fixed right-0 top-0 bottom-safe-offset-3 z-40 w-[min(360px,92vw)] p-3 min-[1080px]:sticky min-[1080px]:top-4 min-[1080px]:bottom-auto min-[1080px]:z-10 min-[1080px]:mt-4 min-[1080px]:h-[calc(100dvh-7rem)] min-[1080px]:w-[340px] min-[1080px]:shrink-0 min-[1080px]:p-0 ${drawerOpen ? "block max-[1079px]:animate-[drawer-in_300ms_ease-out] motion-reduce:animate-none" : "hidden"} ${sidebarCollapsed ? "min-[1080px]:hidden" : "min-[1080px]:block"}`}>
        <RequestsPanel requests={data?.requests ?? []} loading={!data && state.isPending}
          onCollapse={collapseSidebar} onCloseDrawer={closeDrawer} closeRef={drawerCloseRef} />
      </aside>
      {drawerOpen && (
        <div aria-hidden="true" onClick={closeDrawer}
          className="fixed inset-0 z-[35] bg-zinc-900/35 backdrop-blur-[2px] min-[1080px]:hidden" />
      )}
      <button type="button" ref={floatingBtnRef} onClick={() => setDrawerOpen(true)}
        aria-label={`Abrir histórico de pedidos ao agente${activeCount ? ` (${activeCount} em andamento)` : ""}`}
        aria-haspopup="dialog" aria-expanded={drawerOpen}
        className="fixed right-4 bottom-safe-offset-24 z-30 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_16px_32px_-10px_rgba(216,30,60,0.85),inset_0_1px_0_rgba(255,255,255,0.45)] transition-[filter] duration-200 hover:brightness-110 min-[1080px]:hidden">
        <History size={17} />
        Pedidos
        <span aria-hidden="true" className={`absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-black text-[var(--accent)] shadow transition-opacity duration-300 ${activeCount > 0 ? "opacity-100" : "opacity-0"}`}>{activeCount || "0"}</span>
      </button>
      </div>

      {/* Indicador de segundo plano + toasts: fixos, sem empurrar o layout,
          sem roubar foco e sem bloquear a tela. */}
      <p role="status" aria-hidden={!activeReq || undefined}
        className={`pointer-events-none fixed left-4 bottom-safe-offset-24 z-30 inline-flex max-w-[min(26rem,calc(100vw-2rem))] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-[opacity,transform] duration-300 motion-reduce:transition-none ${pillGlassCls} ${activeReq ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <LoaderCircle size={16} className={`shrink-0 text-[var(--accent)] ${activeReq ? "animate-spin" : ""}`} />
        <span>Trabalhando em segundo plano: {(REQUEST_TYPE_LABELS[activeReq?.type ?? lastActiveTypeRef.current] ?? (activeReq?.type ?? lastActiveTypeRef.current).replace(/_/g, " ")).toLowerCase()}… pode continuar usando o painel.</span>
      </p>
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-safe-offset-40 z-30 flex flex-col items-end gap-2 min-[1080px]:bottom-safe-offset-24">
          {toasts.map((t) => (
            <div key={t.id} className={`pointer-events-auto flex max-w-[min(22rem,calc(100vw-2rem))] items-start gap-2 rounded-3xl px-4 py-2.5 text-sm font-medium ${t.leaving ? "toast-leaving" : "toast-enter"} ${pillGlassCls}`}>
              {t.kind === "done"
                ? <Check size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
                : t.kind === "error"
                  ? <CircleAlert size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                  : <Sparkles size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />}
              <span>{t.text}</span>
              <button type="button" aria-label="Fechar aviso" className="shrink-0 rounded-full p-0.5 text-zinc-500 transition-colors duration-200 hover:text-zinc-900"
                onClick={() => dismissToast(t.id)}>
                <X size={14} />
              </button>
            </div>
          ))}
      </div>

      <nav aria-label="Áreas do painel" className="fixed inset-x-0 bottom-0 z-20 border-t border-white/60 bg-white/55 pb-safe shadow-[0_-18px_40px_-28px_rgba(90,45,60,0.55),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl backdrop-saturate-150">
        <div className="mx-auto grid max-w-6xl grid-cols-8 gap-1 px-1.5 py-1.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => switchTab(id)} aria-current={activeTab === id ? "page" : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-[10px] font-bold transition sm:text-xs"
              style={{ background: activeTab === id ? "var(--accent)" : "transparent", color: activeTab === id ? "#ffffff" : "#5f5f6b" }}>
              <Icon size={20} />
              <span className="leading-none">{label}</span>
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
    <article className={`[contain:layout_style] overflow-hidden rounded-3xl border backdrop-blur-xl backdrop-saturate-150 transition-[background-color,border-color,box-shadow] duration-300 ${active ? "border-red-200/90 bg-white/85 shadow-[0_14px_30px_-18px_rgba(216,30,60,0.65),inset_0_1px_0_rgba(255,255,255,0.95)]" : "border-white/60 bg-white/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"}`}>
      <button type="button" onClick={() => onToggle(r.id)} aria-expanded={expanded}
        aria-controls={`pedido-${r.id}-detalhe`}
        aria-label={`Pedido ${r.id}, ${label}, ${expanded ? "recolher" : "expandir"} detalhes`}
        className="block w-full px-3.5 py-3 text-left transition hover:bg-white/45">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="text-sm font-extrabold text-zinc-900">#{r.id} {label}</span>
          <StatusPill status={r.status} />
          <ChevronDown size={16} aria-hidden="true"
            className={`ml-auto shrink-0 text-zinc-500 transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
        </span>
        <span className="mt-1 block text-xs font-medium text-[var(--dim)]">{fmtDateTime(r.createdAt)}</span>
        {!expanded && (
          <span className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[13px] leading-snug text-zinc-600">{summary || "\u00A0"}</span>
        )}
      </button>
      {expanded && (
        <div id={`pedido-${r.id}-detalhe`} className="space-y-2 border-t border-white/60 px-3.5 py-3">
          {r.progress && r.result && r.progress !== r.result && (
            <p className="whitespace-pre-wrap break-words text-[13px] font-medium italic leading-relaxed text-zinc-600">{r.progress}</p>
          )}
          {(r.result || r.progress)
            ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800">{r.result || r.progress}</p>
            : <p className="text-sm text-zinc-600">{active ? "O agente ainda está trabalhando neste pedido…" : "Sem resultado registrado."}</p>}
          {r.payload && (
            <details className="text-[13px] text-zinc-600">
              <summary className="cursor-pointer font-bold text-zinc-700">O que foi pedido</summary>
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
    <div className="flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-white/60 bg-gradient-to-b from-white/85 to-white/70 text-zinc-900 shadow-[0_24px_44px_-22px_rgba(90,45,60,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl backdrop-saturate-150 min-[1080px]:from-white/70 min-[1080px]:to-white/45">
      <div className="flex items-center gap-2 border-b border-white/60 px-4 pb-3 pt-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-[0_10px_22px_-8px_rgba(216,30,60,0.9)]">
          <History size={16} />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-lg font-black tracking-tight text-[var(--accent)]">Pedidos ao agente</h2>
        {requests.length > 0 && (
          <span className="shrink-0 rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-extrabold text-zinc-700 ring-1 ring-white/70">{requests.length}</span>
        )}
        <button type="button" onClick={onCollapse} aria-label="Recolher histórico de pedidos"
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-600 transition hover:bg-white/80 hover:text-zinc-900 min-[1080px]:inline-flex">
          <PanelRightClose size={18} />
        </button>
        <button type="button" ref={closeRef} onClick={onCloseDrawer} aria-label="Fechar histórico de pedidos"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-600 transition hover:bg-white/80 hover:text-zinc-900 min-[1080px]:hidden">
          <X size={18} />
        </button>
      </div>
      <p role="status" className={`flex h-9 items-center gap-2 border-b border-white/60 px-4 text-[13px] font-bold text-zinc-800 transition-[background-color] duration-300 ${activeCount > 0 ? "bg-red-50/70" : "bg-transparent"}`}>
        <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center">
          {activeCount > 0 && <LoaderCircle size={15} className="animate-spin text-[var(--accent)]" />}
        </span>
        <span className="truncate">{activeCount > 0
          ? (activeCount === 1 ? "1 pedido em andamento." : `${activeCount} pedidos em andamento.`)
          : "Nenhum pedido em andamento."}</span>
      </p>
      <div ref={listRef} onScroll={onListScroll}
        className="sidebar-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-3">
        {loading
          ? <p className="px-1.5 py-2 text-sm text-zinc-600">Carregando o histórico…</p>
          : ordered.length === 0
            ? <p className="px-1.5 py-2 text-sm leading-relaxed text-zinc-600">Nenhum pedido ainda. Quando você buscar tendências, comentários ou métricas, o andamento e o resultado ficam registrados aqui.</p>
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
 *   sob demanda), análise, roteiro recriado e "Salvar como ideia" (quadro,
 *   status roteiro);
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
              ? <>Não deu para transcrever: <span className="font-medium text-zinc-700">{errorMessage || "motivo não registrado — veja o pedido na sidebar."}</span></>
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
    <div className="space-y-2 rounded-2xl bg-white/65 px-3.5 py-3 ring-1 ring-white/70">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 font-extrabold text-zinc-900"><FileText size={15} className="text-[var(--accent)]" /> Transcrição pronta</span>
        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold text-zinc-700 ring-1 ring-white/70">
          Fonte: {transcriptionSourceLabel(tr.source)}
        </span>
        {working && <span className="inline-flex items-center gap-1 text-xs font-bold text-zinc-700" role="status"><LoaderCircle size={13} className="animate-spin text-[var(--accent)]" /> Refazendo em segundo plano…</span>}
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
            ? <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/85 px-3 py-1.5 text-xs font-extrabold text-emerald-800 ring-1 ring-white/70"><Check size={13} /> Salva no quadro (roteiro)</span>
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
          <div className="sidebar-scroll max-h-80 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded-2xl bg-white/70 px-3.5 py-3 text-sm leading-relaxed text-zinc-800 ring-1 ring-white/70">
            {fullTranscript.data?.transcript ?? (fullTranscript.isPending ? `${tr.transcriptPreview}…\n\nCarregando a transcrição completa…` : tr.transcriptPreview)}
          </div>
          <CopyButton label="Copiar transcrição" ariaLabel={`Copiar transcrição completa de ${title}`}
            getText={async () => (await api.getTranscription({ id: tr.id })).transcript} />
        </div>
      )}
      {expanded === "script" && tr.recreatedScript && (
        <div className="space-y-2">
          {tr.analysis && (
            <div className="whitespace-pre-wrap break-words rounded-2xl bg-white/70 px-3.5 py-3 text-sm leading-relaxed text-zinc-800 ring-1 ring-white/70">
              <strong className="text-[var(--accent)]">Por que funciona (estrutura):</strong>{"\n"}{tr.analysis}
            </div>
          )}
          <div className="sidebar-scroll max-h-96 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded-2xl bg-white/70 px-3.5 py-3 text-sm leading-relaxed text-zinc-800 ring-1 ring-white/70">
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
        <div className="rounded-2xl bg-red-100/70 p-3 text-sm ring-1 ring-white/70">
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

function TrendCard({ t, mut, active, transcription, transcribeStatus, transcribeError }: {
  t: Trend; mut: Mut; active: boolean;
  transcription: Transcription | null; transcribeStatus: "none" | "working" | "error"; transcribeError: string;
}) {
  const act = mut((a: "salvar" | "descartar" | "projeto") => api.trendAction({ id: t.id, action: a }));
  return (
    <article className={`${cardCls} flex flex-col gap-3 p-0 overflow-hidden`}>
      <VideoPlayer title={t.title} url={t.url} thumbnailUrl={t.thumbnailUrl} suspended={!active} badge={<>
        <span className="absolute right-2 top-2 rounded-full bg-[var(--accent)] px-3 py-1 text-sm font-black text-white shadow-[0_10px_22px_-8px_rgba(216,30,60,0.95)]" aria-label={`Score de oportunidade ${t.score} de 100`}>
          {t.score}
        </span>
        {t.state === "salva" && <span className="absolute left-2 top-2 rounded-full bg-white px-2.5 py-1 text-xs font-extrabold text-black">Salva no quadro</span>}
      </>} />
      <div className="flex flex-1 flex-col gap-2 px-4 pb-4">
        <h3 className="font-bold leading-snug">{t.title}</h3>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--dim)]">
          {t.channel && <span>{t.channel}</span>}
          {t.views && <span className="inline-flex items-center gap-1"><Eye size={14} /> {fmtViews(t.views)}</span>}
          {t.publishedAt && <span>{fmtDate(t.publishedAt)}</span>}
        </p>
        {t.why && <p className="text-sm"><strong>Por que está em alta:</strong> {t.why}</p>}
        {t.adaptedIdea && <p className="rounded-2xl bg-white/65 px-3.5 py-2.5 text-sm text-zinc-900 ring-1 ring-white/70"><strong className="text-[var(--accent)]">Sua versão:</strong> {t.adaptedIdea}</p>}
        <TranscriptionBlock url={t.url} title={t.title} channel={t.channel}
          tr={transcription} status={transcribeStatus} errorMessage={transcribeError} mut={mut} />
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <button type="button" className={btnCls} disabled={act.isPending} onClick={() => act.mutate("projeto")}><Rocket size={15} /> Virar projeto</button>
          <button type="button" className={ghostCls} disabled={act.isPending} onClick={() => act.mutate("salvar")}><Bookmark size={15} /> Salvar ideia</button>
          <button type="button" className={ghostCls} disabled={act.isPending} onClick={() => act.mutate("descartar")} aria-label={`Descartar ${t.title}`}><X size={15} /></button>
          {t.url && <a className={ghostCls} href={t.url} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={14} /></a>}
        </div>
        {t.source && <p className="text-xs text-[var(--dim)]">Fonte: {t.source} · coletado em {fmtDateTime(t.fetchedAt)}</p>}
      </div>
    </article>
  );
}

const TrendSearchForm = memo(function TrendSearchForm({ niche, mut }: { niche: string; mut: Mut }) {
  const [keyword, setKeyword] = useDraftState("ideias-palavra-chave", "");
  const [period, setPeriod] = useDraftState("ideias-periodo", "7 dias");
  const refresh = mut(() => api.refreshTrends({ keyword: keyword.trim(), period }));
  return (
    <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); refresh.mutate(undefined as never); }}>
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
      <button type="submit" className={btnCls} disabled={refresh.isPending}>
        {refresh.isPending ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />} Buscar tendências com a IA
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
      {error && <p className="text-sm text-[var(--accent)]">{error}</p>}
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

function Ideias({ trends, settings, ideasCount, mut, goQuadro, active, transcriptions, requests }: {
  trends: State["trends"]; settings: State["settings"]; ideasCount: number; mut: Mut;
  goQuadro: () => void; active: boolean;
  transcriptions: State["transcriptions"]; requests: State["requests"];
}) {
  const [filter, setFilter] = useDraftState("ideias-filtro", "");
  const visible = useMemo(() => trends.filter((t) => t.state !== "descartada"
    && (!filter || `${t.title} ${t.channel} ${t.keyword}`.toLowerCase().includes(filter.toLowerCase()))), [trends, filter]);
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
  return (
    <Section title="Vídeos em alta no seu nicho" hint={`Nicho: ${settings.niche} · região ${settings.region}. O score estima a oportunidade para o seu canal.`}
      action={<button type="button" className={ghostCls} onClick={goQuadro}><LayoutGrid size={15} /> Quadro de ideias ({ideasCount})</button>}>
      <TrendSearchForm niche={settings.niche} mut={mut} />
      <TranscribeUrlForm mut={mut} />
      {trends.length > 0 && (
        <label className="block">
          <span className="sr-only">Filtrar tendências exibidas</span>
          <input data-focus-key="ideias-filtro" className={inputCls} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar os cards exibidos…" />
        </label>
      )}
      {visible.length === 0
        ? <Empty>{trends.length ? "Nenhum card bate com o filtro." : <>Ainda não há tendências coletadas. Toque em <strong>Buscar tendências com a IA</strong> — o agente procura os vídeos em alta do nicho (pela API oficial do YouTube quando o Google estiver conectado) e os cards aparecem aqui. A busca também roda todo dia automaticamente.</>}</Empty>
        : <div className="grid gap-4 @xl:grid-cols-2 @3xl:grid-cols-3 @7xl:grid-cols-4">{visible.map((t) => {
            const vid = youtubeId(t.url);
            const st = transcribeStateFor(vid, requests);
            return <TrendCardPanel key={t.url || `id-${t.id}`} t={t} mut={mut} active={active}
              transcription={(vid && byVideoId.get(vid)) || null}
              transcribeStatus={st.status} transcribeError={st.error} />;
          })}</div>}
      {orphanRequests.length > 0 && (
        <div className="grid items-start gap-4 @xl:grid-cols-2 @3xl:grid-cols-3">
          {orphanRequests.map((o) => (
            <article key={o.videoId} className={`${cardCls} space-y-2`}>
              <h4 className="font-bold leading-snug">{o.title}</h4>
              <p className="text-sm text-[var(--dim)]">
                <a className="inline-flex items-center gap-1 font-bold text-[#c91836]" href={`https://www.youtube.com/watch?v=${o.videoId}`} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={13} /></a>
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
            <h3 className="text-xl font-black tracking-tight text-[var(--accent)]">Transcrições e roteiros salvos</h3>
            <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-extrabold text-zinc-700 ring-1 ring-white/70">{library.length}</span>
            <span className="text-sm font-medium text-zinc-700">Vídeos transcritos fora do lote atual de tendências.</span>
          </div>
          <div className="grid items-start gap-4 @xl:grid-cols-2 @3xl:grid-cols-3">
            {library.map((tr) => {
              const st = transcribeStateFor(tr.videoId, requests);
              return (
                <article key={tr.id} className={`${cardCls} space-y-2`}>
                  <h4 className="font-bold leading-snug">{tr.title || tr.scriptTitle || "Vídeo transcrito"}</h4>
                  <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--dim)]">
                    {tr.channel && <span>{tr.channel}</span>}
                    <span>{fmtDateTime(tr.updatedAt)}</span>
                    {tr.url && <a className="inline-flex items-center gap-1 font-bold text-[#c91836]" href={tr.url} target="_blank" rel="noreferrer">Ver no YouTube <ExternalLink size={13} /></a>}
                  </p>
                  <TranscriptionBlock url={tr.url} title={tr.title || "vídeo transcrito"} channel={tr.channel}
                    tr={tr} status={st.status} errorMessage={st.error} mut={mut} />
                </article>
              );
            })}
          </div>
        </div>
      )}
    </Section>
  );
}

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
const IdeaCard = memo(function IdeaCard({ idea, effectiveStatus, onStatusChange, scriptStatus, scriptError, lingering, fading, mut }: {
  idea: Idea; effectiveStatus: string;
  onStatusChange: (id: number, status: string) => void;
  scriptStatus: "none" | "working" | "error"; scriptError: string;
  lingering: boolean; fading: boolean; mut: Mut;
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
        ? "inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--on-accent)] shadow-[0_10px_22px_-10px_rgba(216,30,60,0.8),inset_0_1px_0_rgba(255,255,255,0.45)] transition-[filter,opacity] duration-200 hover:brightness-110 disabled:opacity-60"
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
            <span className="inline-flex items-center gap-1 rounded-full bg-white/65 px-2.5 py-1 text-xs font-bold text-zinc-700 ring-1 ring-white/70">
              <Sparkles size={12} className="text-[var(--accent)]" /> {isGeneratedScript ? "Roteiro pronto para gravar" : "Roteiro recriado"}
            </span>
          )}
          {lingering && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/85 px-2.5 py-1 text-xs font-extrabold text-emerald-800 ring-1 ring-white/70">
              <Check size={12} /> Vai para Publicadas / histórico
            </span>
          )}
          {idea.sourceUrl && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/65 px-2.5 py-1 text-xs font-bold text-zinc-700 ring-1 ring-white/70">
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
        <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-extrabold text-[#c91836]">
          {expanded ? "Recolher conteúdo" : "Ver conteúdo completo"}
          <ChevronDown size={13} aria-hidden="true"
            className={`transition-transform duration-300 motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
        </span>
      </button>
      {!expanded && showScriptAction && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {scriptButton}
          {working && (
            <span className="text-xs font-medium text-[var(--dim)]" role="status">
              Escrevendo em segundo plano — acompanhe na sidebar de pedidos.
            </span>
          )}
          {!working && scriptErrorVisible && (
            <span className="text-xs font-medium text-zinc-700">Não deu para gerar — tente de novo.</span>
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
              {idea.sourceUrl && (
                <a className={chipBtnCls} href={idea.sourceUrl} target="_blank" rel="noreferrer"
                  aria-label={`Abrir vídeo de referência de ${idea.title}`}>
                  Vídeo de referência <ExternalLink size={13} />
                </a>
              )}
              <label className="inline-flex items-center gap-1.5 text-sm font-medium">Status
                <select aria-label={`Status de ${idea.title}`}
                  className="rounded-full border border-white/70 bg-white/60 px-2.5 py-1.5 font-semibold text-zinc-800 backdrop-blur-xl"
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
                Não deu para gerar o roteiro: <span className="font-medium text-zinc-700">{scriptError || "motivo não registrado — veja o pedido na sidebar."}</span>
              </p>
            )}
            {!working && !scriptErrorVisible && canRefazer && (
              <p className="text-xs leading-snug text-[var(--dim)]">
                Roteiro completo salvo nesta ideia, status aprovada — é só ler e gravar. “Refazer roteiro” gera uma versão nova a partir do conteúdo original.
              </p>
            )}
            {idea.notes && (
              <div className="whitespace-pre-wrap break-words rounded-2xl bg-white/70 px-3.5 py-3 text-sm leading-relaxed text-zinc-800 ring-1 ring-white/70">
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
    </article>
  );
});

function Quadro({ ideas, requests, mut }: { ideas: State["ideas"]; requests: State["requests"]; mut: Mut }) {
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
  const renderCard = ({ idea, effective }: { idea: Idea; effective: string }) => {
    const st = ideaScriptStateFor(idea.id, requests);
    return (
      <IdeaCard key={idea.id} idea={idea} mut={mut}
        effectiveStatus={effective}
        onStatusChange={onStatusChange}
        scriptStatus={st.status} scriptError={st.error}
        lingering={lingering.has(idea.id)} fading={fading.has(idea.id)} />
    );
  };
  const gridCls = "grid items-start gap-3 @xl:grid-cols-2 @3xl:grid-cols-3";

  return (
    <Section title="Quadro de ideias" hint="Em aberto para gravar: nova → aprovada → roteiro → gravando. Ideia nova ganha o botão Gerar roteiro; publicadas vão para o histórico no fim da página.">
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
            <input {...FIELDS.addIdea.title} data-focus-key="quadro-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Testei [tema do seu nicho] por 7 dias" />
          </label>
          <label className="block text-sm font-medium">Notas
            <textarea {...FIELDS.addIdea.notes} data-focus-key="quadro-notas" className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Gancho, referências, o que mostrar…" />
          </label>
          {error && <p className="text-sm text-[var(--accent)]">{error}</p>}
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
                  <h3 className="flex items-center gap-2 font-bold"><StatusPill status={status} /> <span className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-extrabold text-zinc-700 ring-1 ring-white/70">{col.length}</span></h3>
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
        <label className="text-sm font-medium">Título da live
          <input {...FIELDS.addLive.title} data-focus-key="live-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Live de perguntas e respostas do canal" />
        </label>
        <label className="text-sm font-medium">Data e hora
          <input className={inputCls} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="text-sm font-medium sm:col-span-2">Roteiro — tópicos (um por linha)
          <textarea {...FIELDS.addLive.topics} data-focus-key="live-topicos" className={inputCls} rows={3} value={topics} onChange={(e) => setTopics(e.target.value)} placeholder={"Abertura e gancho\nDemo ao vivo\nPerguntas do chat"} />
        </label>
        {error && <p className="text-sm text-[var(--accent)] sm:col-span-2">{error}</p>}
        <div><button type="submit" className={btnCls} disabled={add.isPending}><Plus size={15} /> Planejar live</button></div>
      </form>
      {lives.length === 0 && <Empty>Nenhuma live planejada. Crie a primeira acima ou peça ideias à IA a partir das tendências.</Empty>}
      <div className="grid gap-4 @2xl:grid-cols-2">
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
                      <label key={i} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-white/60">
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
  ultimos28Dias?: { periodo?: string; views?: number; minutosAssistidos?: number; duracaoMediaSegundos?: number; inscritosGanhos?: number; inscritosPerdidos?: number; likes?: number; comentarios?: number; compartilhamentos?: number };
};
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
    <div className="rounded-3xl border border-white/60 bg-white/50 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_14px_28px_-20px_rgba(90,45,60,0.5)] backdrop-blur-xl backdrop-saturate-150">
      <p className="text-[11px] font-bold uppercase leading-tight tracking-wide text-[var(--dim)]">{label}</p>
      <p className="mt-0.5 whitespace-nowrap text-xl font-black tracking-tight text-zinc-900 sm:text-2xl">{value}</p>
      {sub && <p className="text-xs font-medium text-[var(--dim)]">{sub}</p>}
    </div>
  );
}

/** Métricas do canal: gravadas como JSON pelo agente, renderizadas de verdade. Nunca mostra JSON cru. */
function ChannelMetrics({ raw, updatedAt, connected, handle }: { raw: string; updatedAt: string | null; connected: boolean; handle: string }) {
  let parsed: ChannelMetricsData | null = null;
  try {
    const v: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (v && typeof v === "object") parsed = v as ChannelMetricsData;
  } catch { parsed = null; }
  if (!parsed || (!parsed.canal && !parsed.ultimos28Dias)) {
    // Texto simples do agente é legível; JSON quebrado vira aviso amigável.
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
          <h3 className="text-xl font-black tracking-tight text-zinc-900">{canal.titulo || handle}</h3>
          <p className="text-sm font-medium text-[var(--dim)]">{canal.handle || handle}{atualizado ? ` · atualizado em ${atualizado}` : ""}</p>
        </div>
        {connected && (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-100/85 px-3 py-1 text-xs font-extrabold text-emerald-800 ring-1 ring-white/70 backdrop-blur-xl">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Google conectado
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <MetricCard label="Inscritos" value={fmtNum(canal.inscritos)} />
        <MetricCard label="Views totais" value={fmtNum(canal.viewsTotais)} />
        <MetricCard label="Vídeos" value={fmtNum(canal.videos)} />
      </div>
      {parsed.ultimos28Dias && (
        <div className="space-y-2.5">
          <h4 className="font-black tracking-tight text-[var(--accent)]">Últimos 28 dias{fmtPeriod(u.periodo)}</h4>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <MetricCard label="Views" value={fmtNum(u.views)} />
            <MetricCard label="Minutos assistidos" value={fmtNum(u.minutosAssistidos)} />
            <MetricCard label="Duração média" value={fmtDuration(u.duracaoMediaSegundos)} />
            <MetricCard label="Inscritos no período"
              value={saldo !== undefined ? `${saldo >= 0 ? "+" : "−"}${fmtNum(Math.abs(saldo))}` : "—"}
              sub={ganhos !== undefined || perdidos !== undefined ? `+${fmtNum(ganhos)} novos · −${fmtNum(perdidos)} saíram` : undefined} />
            <MetricCard label="Likes" value={fmtNum(u.likes)} />
            <MetricCard label="Comentários" value={fmtNum(u.comentarios)} />
            <MetricCard label="Compartilhamentos" value={fmtNum(u.compartilhamentos)} />
          </div>
        </div>
      )}
      {parsed.fonte && <p className="text-xs text-[var(--dim)]">Fonte: {parsed.fonte}</p>}
    </div>
  );
}

function Painel({ channel, settings, mut, goConexoes, active }: { channel: State["channel"]; settings: State["settings"]; mut: Mut; goConexoes: () => void; active: boolean }) {
  const refresh = mut(() => api.createRequest({ type: "painel_canal", payload: `Atualize métricas e vídeos recentes do canal ${settings.channelHandle} pelas APIs oficiais.` }));
  let videos: { title: string; views?: string; publishedAt?: string; url?: string; thumbnailUrl?: string | null }[] = [];
  try { videos = JSON.parse(channel.videos) as typeof videos; } catch { videos = []; }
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
                <h3 className="text-lg font-black tracking-tight text-[var(--accent)]">Vídeos recentes</h3>
                <p className="text-sm font-medium">Toque na thumbnail para assistir aqui no painel.</p>
                <div className="grid gap-4 @xl:grid-cols-2 @3xl:grid-cols-3 @7xl:grid-cols-4">
                  {videos.map((v, i) => (
                    <article key={v.url || i} className={`${cardCls} flex flex-col gap-3 overflow-hidden p-0`}>
                      <VideoPlayer title={v.title} url={v.url ?? ""} thumbnailUrl={v.thumbnailUrl} suspended={!active} />
                      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4">
                        <h4 className="font-bold leading-snug">{v.title}</h4>
                        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--dim)]">
                          {v.views && <span className="inline-flex items-center gap-1"><Eye size={14} /> {fmtViews(v.views)}</span>}
                          {v.publishedAt && <span>{fmtDate(v.publishedAt)}</span>}
                        </p>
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
        <label className="text-sm font-medium sm:col-span-2">Título ({title.length}/100)
          <input {...FIELDS.addUpload.title} data-focus-key="upload-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título do vídeo" />
        </label>
        <label className="text-sm font-medium sm:col-span-2">Descrição
          <textarea {...FIELDS.addUpload.description} data-focus-key="upload-descricao" className={inputCls} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Gancho, capítulos, links, hashtags…" />
        </label>
        <label className="text-sm font-medium">Tags (separadas por vírgula)
          <input {...FIELDS.addUpload.tags} className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="tema principal, shorts, tutorial" />
        </label>
        <label className="text-sm font-medium">Privacidade
          <select className={inputCls} value={privacy} onChange={(e) => setPrivacy(e.target.value as typeof privacy)}>
            <option value="privado">Privado</option><option value="nao_listado">Não listado</option><option value="publico">Público</option>
          </select>
        </label>
        <label className="text-sm font-medium">Agendar para (opcional)
          <input className={inputCls} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="text-sm font-medium">Arquivo de vídeo (onde está)
          <input {...FIELDS.addUpload.fileNote} className={inputCls} value={fileNote} onChange={(e) => setFileNote(e.target.value)} placeholder="Ex.: pasta do projeto / nome do MP4" />
        </label>
        {error && <p className="text-sm text-[var(--accent)] sm:col-span-2">{error}</p>}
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
            {u.resultUrl && <a className="inline-flex items-center gap-1 text-sm font-bold text-[#c91836]" href={u.resultUrl} target="_blank" rel="noreferrer">Ver vídeo publicado <ExternalLink size={14} /></a>}
            {u.status === "aguardando_confirmacao" && (
              confirming === u.id ? (
                <div className="rounded-xl p-3 text-sm" style={{ background: "color-mix(in srgb, var(--amber) 14%, transparent)" }}>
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
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-black ring-1 backdrop-blur-xl transition-[background-color,color] duration-300 ${s.score === 100 ? "bg-emerald-500 text-white shadow-[0_10px_22px_-8px_rgba(16,185,129,0.9)] ring-emerald-200" : s.score >= 75 ? "bg-emerald-100/85 text-emerald-800 ring-white/70" : s.score >= 50 ? "bg-amber-100/85 text-amber-800 ring-white/70" : "bg-red-100/85 text-red-800 ring-white/70"}`}
          aria-label={`Score ${s.score} de 100${s.score === 100 ? ", score máximo" : ""}`}>
          {s.score === 100 && <Check size={14} />} Score {s.score}
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--dim)]">
        {s.keyword && <span className="rounded-full bg-white/65 px-2.5 py-0.5 font-bold text-zinc-800 ring-1 ring-white/70">{s.keyword}</span>}
        <span>Salva em {fmtDateTime(s.updatedAt)}</span>
      </p>
      {s.description && <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-zinc-700">{s.description}</p>}
      {s.tags && <p className="break-words text-xs text-[var(--dim)]"><strong className="text-zinc-700">Tags:</strong> {s.tags}</p>}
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
        <div className="rounded-2xl bg-amber-100/70 p-3 text-sm ring-1 ring-white/70">
          <p className="mb-2">O formulário tem conteúdo diferente. <strong>Substituir</strong> pelo desta SEO salva?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} onClick={() => { setConfirmingOpen(false); onLoad(s); }}>Sim, carregar esta SEO</button>
            <button type="button" className={ghostCls} onClick={() => setConfirmingOpen(false)}>Manter o formulário</button>
          </div>
        </div>
      )}
      {confirmingDelete && (
        <div className="rounded-2xl bg-red-100/70 p-3 text-sm ring-1 ring-white/70">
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

const SeoResultCard = memo(function SeoResultCard({ r }: { r: State["seoResults"][number] }) {
  return (
    <article className={`${cardCls} space-y-2`}>
      <h3 className="font-bold">{r.inputTitle}</h3>
      <p className="text-xs text-[var(--dim)]">Gerado em {fmtDateTime(r.createdAt)}</p>
      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{r.result}</pre>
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
        <label className="text-sm font-medium">Palavra-chave principal
          <input {...FIELDS.generateSeo.keyword} className={inputCls} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Ex.: palavra-chave do seu nicho" />
        </label>
        <label className="text-sm font-medium">Título ({title.length}/100)
          <input {...FIELDS.generateSeo.title} data-focus-key="seo-titulo" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título que você está avaliando" />
        </label>
        <label className="text-sm font-medium sm:col-span-2">Descrição ({description.length}/5000)
          <textarea {...FIELDS.generateSeo.description} data-focus-key="seo-descricao" className={inputCls} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cole a descrição aqui…" />
        </label>
        <label className="text-sm font-medium sm:col-span-2">Tags ({tags.length}/500)
          <input {...FIELDS.generateSeo.tags} className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="tag 1, tag 2, tag 3…" />
        </label>
        {error && <p className="text-sm text-[var(--accent)] sm:col-span-2">{error}</p>}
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
        <p className="mb-2 flex items-center gap-3"><span className="text-3xl font-extrabold" style={{ color: score >= 75 ? "var(--green)" : score >= 50 ? "var(--amber)" : "var(--accent)" }}>{score}</span>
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
          <h3 className="text-xl font-black tracking-tight text-[var(--accent)]">SEOs salvas</h3>
          <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-extrabold text-zinc-700 ring-1 ring-white/70">{seoSaved.length}</span>
          <span className="text-sm font-medium text-zinc-700">Guardadas para copiar na hora de publicar.</span>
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
              <div className="grid items-stretch gap-4 @2xl:grid-cols-2">
                {visibleSaved.map((saved) => (
                  <SavedSeoCard key={saved.id} s={saved} onLoad={loadSeo} formDiffersFrom={formDiffersFrom}
                    setNotice={setNotice} invalidate={invalidate} />
                ))}
              </div>
            )}
      </div>
      {seoResults.length > 0 && <h3 className="text-xl font-black tracking-tight text-[var(--accent)]">Variantes geradas pela IA</h3>}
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
      <p className="whitespace-pre-wrap break-words rounded-2xl bg-white/65 px-3.5 py-2.5 text-sm font-medium text-zinc-900 ring-1 ring-white/70">“{e.comment}”</p>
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
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-700"><Trash2 size={15} /> Tarefa apagada.</span>
                <button type="button" className={ghostCls} onClick={closeTombstone}>Fechar</button>
              </>
            ) : phase === "ignorado" ? (
              <>
                <span className="text-sm font-bold text-zinc-700">Comentário ignorado.</span>
                <button type="button" className={ghostCls} disabled={setStatus.isPending} onClick={() => {
                  onUndoIgnore(e.id);
                  setStatus.mutate({ id: e.id, status: e.draft ? "rascunho_pronto" : "pendente" }, { onError: () => onIgnore(e.id) });
                }}>Desfazer</button>
              </>
            ) : sending ? (
              <span role="status" className="inline-flex items-center gap-2 text-sm font-bold text-zinc-800">
                <LoaderCircle size={16} className="animate-spin text-[var(--accent)]" /> Enviando pela API oficial…
              </span>
            ) : done ? (
              <span role="status" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800">
                <Check size={16} style={{ color: "var(--green)" }} /> Resposta enviada ao YouTube.
              </span>
            ) : (
              <>
                <span className="text-sm font-bold text-zinc-800">Apagar esta tarefa?</span>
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
      <label className="text-sm font-medium">Autor
        <input {...FIELDS.addEngagement.author} className={inputCls} value={author} onChange={(ev) => setAuthor(ev.target.value)} placeholder="@espectador" />
      </label>
      <label className="text-sm font-medium">Vídeo
        <input {...FIELDS.addEngagement.videoTitle} className={inputCls} value={videoTitle} onChange={(ev) => setVideoTitle(ev.target.value)} placeholder="Título do vídeo (opcional)" />
      </label>
      <label className="text-sm font-medium sm:col-span-2">Comentário
        <textarea {...FIELDS.addEngagement.comment} data-focus-key="engajamento-comentario" className={inputCls} rows={2} value={comment} onChange={(ev) => setComment(ev.target.value)} placeholder="Cole o comentário aqui…" />
      </label>
      {error && <p className="text-sm text-[var(--accent)] sm:col-span-2">{error}</p>}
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
    <div className="[contain:layout_style] overflow-hidden rounded-[1.75rem] border border-white/60 bg-gradient-to-b from-white/60 to-white/40 text-zinc-900 shadow-[0_24px_44px_-22px_rgba(90,45,60,0.4),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl backdrop-saturate-150">
      <button type="button" aria-expanded={open} aria-controls={contentId} onClick={onToggle}
        aria-label={`${open ? "Recolher" : "Ver"} ${title.toLowerCase()} (${count})`}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-base font-black tracking-tight sm:text-lg">
            {title}
            <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-white/70 px-2 py-0.5 text-xs font-extrabold text-zinc-700 ring-1 ring-white/70">{count}</span>
          </span>
          <span className="mt-0.5 block text-xs font-medium text-[var(--dim)]">{hint}</span>
        </span>
        <span className="hidden shrink-0 text-xs font-extrabold text-[#c91836] sm:inline">{open ? "Recolher" : "Ver"}</span>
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
  const gridCls = "grid items-stretch gap-4 @xl:grid-cols-2 @3xl:grid-cols-3";

  return (
    <Section title="Engajamento" hint="Não respondidos no topo; respondidos no accordion no fim da página. Nada é enviado sem a sua aprovação explícita."
      action={<FetchCommentsButton mut={mut} />}>
      <div ref={rootRef} className="space-y-4">
        <div className="space-y-3">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-black tracking-tight text-zinc-900 sm:text-xl">
            Não respondidos
            <span className="inline-flex min-w-7 items-center justify-center rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-extrabold text-[var(--on-accent)]">{naoRespondidos.length}</span>
          </h3>
          {top.length === 0 ? (
            items.length === 0
              ? <Empty>Nenhum comentário na caixa. Busque com a IA (após conectar o Google) ou cole um comentário no formulário abaixo.</Empty>
              : (
                <div className="rounded-[1.75rem] border border-dashed border-emerald-300/80 bg-white/50 p-6 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl backdrop-saturate-150">
                  <p className="inline-flex items-center gap-2 text-base font-extrabold text-emerald-800">
                    <Check size={18} style={{ color: "var(--green)" }} /> Tudo respondido por aqui.
                  </p>
                  <p className="mt-1 text-sm text-zinc-600">Nenhum comentário aguardando você. Os já respondidos estão no accordion no fim da página.</p>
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
    "Em “Google Auth Platform”, configure o branding (nome do app, e-mail de suporte, página inicial e política de privacidade — modelo no repositório, em branding/) e os escopos: youtube.force-ssl, youtube.readonly e yt-analytics.readonly. Publique o app em produção ou adicione sua conta como testadora em Audience → Test users (sem isso dá 403 access_denied).",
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
        <p className="flex items-start gap-2 rounded-2xl bg-[var(--surface2)] px-3.5 py-2.5 text-sm ring-1 ring-white/70">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" style={{ color: "var(--green)" }} />
          Sem a conexão, o painel continua útil: tendências vêm de busca web rotulada como tal, e upload/respostas ficam aguardando — nada é publicado nem respondido sem a sua confirmação e sem a API oficial.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnCls} disabled={save.isPending} onClick={() => save.mutate("credenciais_entregues", { onSuccess: markSaved })}>Já conectei na tela segura do Muse</button>
          <button type="button" className={ghostCls} disabled={save.isPending} onClick={() => save.mutate("nao_conectado", { onSuccess: markSaved })}>Marcar como não conectado</button>
        </div>
      </div>
      <form className={`${cardCls} grid gap-2 sm:grid-cols-3`} onSubmit={(e) => { e.preventDefault(); save.mutate(settings.connectionStatus, { onSuccess: markSaved }); }}>
        <label className="text-sm font-medium">Canal
          <input {...FIELDS.saveSettings.channelHandle} data-focus-key="conexao-canal" className={inputCls} value={channelHandle} onChange={(e) => { typedRef.current = true; setChannelHandle(e.target.value); }} />
        </label>
        <label className="text-sm font-medium">Nicho
          <input {...FIELDS.saveSettings.niche} data-focus-key="conexao-nicho" className={inputCls} value={niche} onChange={(e) => { typedRef.current = true; setNiche(e.target.value); }} />
        </label>
        <label className="text-sm font-medium">Região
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
