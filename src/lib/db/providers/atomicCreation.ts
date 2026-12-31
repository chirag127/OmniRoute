import { resolveProviderId } from "@/shared/constants/providers";
import { getDbInstance } from "../core";

type JsonRecord = Record<string, unknown>;

interface AtomicWriteDb {
  prepare: <TRow = unknown>(sql: string) => { all: () => TRow[] };
  immediate: (fn: () => void) => void;
}

/** sql.js keeps private process images and cannot serialize competing file writers. */
export function supportsAtomicProviderCreation(): boolean {
  const { driver } = getDbInstance();
  return driver === "better-sqlite3" || driver === "node:sqlite" || driver === "bun:sqlite";
}

export function isProviderAlreadyExistsError(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === "PROVIDER_ALREADY_EXISTS"
  );
}

export function prepareCreateProviderConnection(data: JsonRecord): {
  createIfProviderAbsent: boolean;
  data: JsonRecord;
} {
  const { createIfProviderAbsent, ...connectionData } = data;
  if (createIfProviderAbsent !== undefined && typeof createIfProviderAbsent !== "boolean") {
    throw new Error("createIfProviderAbsent must be a boolean");
  }
  if (!createIfProviderAbsent) return { createIfProviderAbsent: false, data: connectionData };
  if (!supportsAtomicProviderCreation()) {
    throw Object.assign(
      new Error("Atomic provider creation is unsupported by this database driver"),
      { code: "ATOMIC_PROVIDER_CREATION_UNSUPPORTED" }
    );
  }
  return {
    createIfProviderAbsent: true,
    data: { ...connectionData, provider: resolveProviderId(String(connectionData.provider)) },
  };
}

export function insertAtomicProviderConnection(
  db: AtomicWriteDb,
  providerId: string | null,
  insertRow: () => void
): void {
  // Acquire SQLite's write lock BEFORE reading, including across DB connections.
  // The absence check and insert are synchronous in the same transaction.
  db.immediate(() => {
    // Legacy imports may have stored aliases. Compare canonical identities without
    // decrypting, updating, or reordering any existing connection.
    const storedProviders = db
      .prepare<{ provider: string }>("SELECT DISTINCT provider FROM provider_connections")
      .all();
    if (storedProviders.some((row) => resolveProviderId(row.provider) === providerId)) {
      throw Object.assign(new Error("A connection for this provider already exists"), {
        code: "PROVIDER_ALREADY_EXISTS",
      });
    }
    insertRow();
  });
}
