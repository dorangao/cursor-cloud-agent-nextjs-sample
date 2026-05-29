export const runtime = "nodejs";

const API_BASE_URL = process.env.CURSOR_API_BASE_URL ?? "https://api.cursor.com";

export type RunStatus = "CREATING" | "RUNNING" | "FINISHED" | "ERROR" | "CANCELLED" | "EXPIRED";

export type PromptImage =
  | { url: string }
  | { data: string; mimeType: "image/png" | "image/jpeg" | "image/gif" | "image/webp" };

export type Prompt = {
  text: string;
  images?: PromptImage[];
};

export type ModelSelection = {
  id: string;
  params?: Array<{ id: string; value: string }>;
};

export type RepoConfig = {
  url: string;
  startingRef?: string;
  prUrl?: string;
};

export type McpServer =
  | {
      name: string;
      type?: "http" | "sse";
      url: string;
      headers?: Record<string, string>;
    }
  | {
      name: string;
      type?: "stdio";
      command: string;
      args?: string[];
      env?: Record<string, string>;
    };

export type CreateAgentRequest = {
  prompt: Prompt;
  name?: string;
  model?: ModelSelection;
  repos?: RepoConfig[];
  workOnCurrentBranch?: boolean;
  autoCreatePR?: boolean;
  skipReviewerRequest?: boolean;
  envVars?: Record<string, string>;
  mcpServers?: McpServer[];
  mode?: "agent" | "plan";
  agentId?: string;
};

export type CreateRunRequest = {
  prompt: Prompt;
  mcpServers?: McpServer[];
  mode?: "agent" | "plan";
};

export type Agent = {
  id: string;
  name: string;
  status: string;
  url: string;
  latestRunId?: string;
  createdAt: string;
  updatedAt: string;
  repos?: RepoConfig[];
  workOnCurrentBranch?: boolean;
  autoCreatePR?: boolean;
};

export type Run = {
  id: string;
  agentId: string;
  status: RunStatus | string;
  createdAt: string;
  updatedAt: string;
  durationMs?: number;
  result?: string;
  git?: {
    branches?: Array<{ repoUrl: string; branch?: string; prUrl?: string }>;
  };
};

export class CursorApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "CursorApiError";
  }
}

function getApiKey(): string {
  const apiKey = process.env.CURSOR_API_KEY;
  if (!apiKey) {
    throw new CursorApiError(500, "Missing CURSOR_API_KEY in .env.local");
  }
  return apiKey;
}

function buildUrl(path: string, query?: Record<string, string | number | boolean | undefined>) {
  const url = new URL(path, API_BASE_URL);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  return url;
}

export async function cursorFetch<T>(
  path: string,
  init: RequestInit = {},
  query?: Record<string, string | number | boolean | undefined>,
): Promise<T> {
  const response = await fetch(buildUrl(path, query), {
    ...init,
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json")
    ? await response.json().catch(() => undefined)
    : await response.text().catch(() => undefined);

  if (!response.ok) {
    const message =
      typeof body === "object" && body && "message" in body
        ? String((body as { message: unknown }).message)
        : `Cursor API request failed with ${response.status}`;
    throw new CursorApiError(response.status, message, body);
  }

  return body as T;
}

export function jsonError(error: unknown) {
  if (error instanceof CursorApiError) {
    return Response.json(
      { error: error.message, status: error.status, details: error.details },
      { status: error.status },
    );
  }

  return Response.json(
    { error: error instanceof Error ? error.message : "Unknown error" },
    { status: 500 },
  );
}

export async function proxyCursorStream(agentId: string, runId: string) {
  const response = await fetch(
    buildUrl(`/v1/agents/${agentId}/runs/${runId}/stream`),
    {
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        Accept: "text/event-stream",
      },
      cache: "no-store",
    },
  );

  if (!response.ok || !response.body) {
    const text = await response.text().catch(() => "");
    throw new CursorApiError(response.status, text || "Failed to open Cursor stream");
  }

  return new Response(response.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
