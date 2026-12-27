import { Database } from "bun:sqlite";
import { copyFile, mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";

/**
 * Leitura dos bytes de um blob de pose/referência de thumbnail.
 *
 * A URL que ctx.blobs.getUrl devolve é relativa ao painel (./blobs/...),
 * então a ação não consegue buscar os bytes por fetch — e o agente precisa
 * do arquivo da pose para usar como referência de identidade na geração.
 * Este handler roda no host e lê o objeto guardado a partir do diretório
 * do próprio painel (ctx.spaceDir). No sandbox de build/auditoria os blobs
 * vivem numa cópia em .space-build/data-workspaces/<sessão>/blobs, por
 * isso, se a chave não estiver no diretório principal, ele procura nas
 * cópias do próprio painel (chave aleatória, só pose/referência). Escopo
 * mínimo: só leitura, nada é escrito no painel.
 */
export const privileged = definePrivilegedContracts({
  readThumbBlob: {
    request: z.object({ spaceDir: z.string().min(1), blobKey: z.string().min(1).max(200) }),
    response: z.object({ dataBase64: z.string() }),
    capabilities: ["fs.read"],
    timeoutMs: 30000,
  },
});

/** object_id da chave neste diretório de blobs, ou null se não estiver aqui. */
async function lookupObjectId(blobsDir: string, blobKey: string): Promise<string | null> {
  const query = (indexPath: string): string | null => {
    const db = new Database(indexPath, { readonly: true });
    try {
      const row = db.query("SELECT object_id FROM blobs WHERE key = ?").get(blobKey) as
        | { object_id: string | null }
        | null;
      return row?.object_id ?? null;
    } finally {
      db.close();
    }
  };
  try {
    return query(join(blobsDir, "index.sqlite"));
  } catch {
    // Índice em WAL pode recusar abertura somente-leitura; copia índice +
    // WAL para um temporário e lê de lá, sem tocar no original.
    let tmp: string | null = null;
    try {
      tmp = await mkdtemp(join(tmpdir(), "thumb-blob-index-"));
      for (const suffix of ["", "-wal", "-shm"]) {
        await copyFile(join(blobsDir, `index.sqlite${suffix}`), join(tmp, `index.sqlite${suffix}`))
          .catch(() => undefined);
      }
      return query(join(tmp, "index.sqlite"));
    } catch {
      return null;
    } finally {
      if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

async function readFromBlobsDir(blobsDir: string, blobKey: string): Promise<Buffer | null> {
  const objectId = await lookupObjectId(blobsDir, blobKey);
  if (!objectId || !/^[a-f0-9]{16,}$/i.test(objectId)) return null;
  return readFile(join(blobsDir, "objects", objectId.slice(0, 2), objectId)).catch(() => null);
}

export const privilegedHandlers = definePrivilegedHandlers(privileged, {
  async readThumbBlob({ spaceDir, blobKey }) {
    if (!blobKey.startsWith("thumb-pose-") && !blobKey.startsWith("thumb-ref-")) {
      throw new Error("Só poses e referências de thumbnail podem ser lidas por aqui.");
    }
    const main = await readFromBlobsDir(join(spaceDir, "blobs"), blobKey);
    if (main) return { dataBase64: main.toString("base64") };
    // Cópias de dados do próprio painel (sandbox de build/auditoria).
    const workspacesDir = join(spaceDir, ".space-build", "data-workspaces");
    const entries = await readdir(workspacesDir).catch(() => [] as string[]);
    const dirs: { path: string; mtime: number }[] = [];
    for (const entry of entries) {
      const path = join(workspacesDir, entry, "blobs");
      const info = await stat(path).catch(() => null);
      if (info?.isDirectory()) dirs.push({ path, mtime: info.mtimeMs });
    }
    dirs.sort((a, b) => b.mtime - a.mtime);
    for (const dir of dirs) {
      const bytes = await readFromBlobsDir(dir.path, blobKey);
      if (bytes) return { dataBase64: bytes.toString("base64") };
    }
    throw new Error("Imagem não encontrada no armazenamento do painel.");
  },
});
