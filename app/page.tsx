"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

type ApiState = {
  agentId?: string;
  runId?: string;
  output?: unknown;
  streamText: string;
  loading: boolean;
};

type AgentSummary = {
  id: string;
  name?: string;
  status?: string;
  latestRunId?: string;
};

type RunSummary = {
  id: string;
  status?: string;
};

type ArtifactSummary = {
  path: string;
  sizeBytes?: number;
  updatedAt?: string;
  runId?: string;
};

type ListResponse<T> = {
  items?: T[];
};

const ACTIVE_RUN_STATUSES = new Set(["CREATING", "RUNNING"]);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed: ${response.status}`);
  return body as T;
}

function JsonBlock({ value }: { value: unknown }) {
  return <pre>{JSON.stringify(value, null, 2)}</pre>;
}

export default function Home() {
  const [repoUrl, setRepoUrl] = useState("https://github.com/your-org/your-repo");
  const [startingRef, setStartingRef] = useState("main");
  const [modelId, setModelId] = useState("");
  const [prompt, setPrompt] = useState("Add a README section explaining local setup and common troubleshooting steps.");
  const [followUpPrompt, setFollowUpPrompt] = useState("Also add a short FAQ section.");
  const [autoCreatePR, setAutoCreatePR] = useState(true);
  const [mode, setMode] = useState<"agent" | "plan">("agent");
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactSummary[]>([]);
  const [artifactFilterNote, setArtifactFilterNote] = useState("");
  const [selectedMarkdownPath, setSelectedMarkdownPath] = useState<string>();
  const [markdownContent, setMarkdownContent] = useState("");
  const [markdownLoading, setMarkdownLoading] = useState(false);
  const [state, setState] = useState<ApiState>({ streamText: "", loading: false });

  const canUseRun = useMemo(() => Boolean(state.agentId && state.runId), [state.agentId, state.runId]);

  function setOutput(output: unknown) {
    setState((current) => ({ ...current, output, loading: false }));
  }

  function clearArtifactPreview() {
    setArtifacts([]);
    setArtifactFilterNote("");
    setSelectedMarkdownPath(undefined);
    setMarkdownContent("");
    setMarkdownLoading(false);
  }

  function isMarkdownArtifact(path: string) {
    return /\.(md|markdown|mdx)$/i.test(path);
  }

  function isExternalHref(href: string) {
    return /^(https?:|mailto:|tel:)/i.test(href);
  }

  function resolveArtifactPathFromHref(href: string) {
    const cleanHref = href.split("#")[0]?.split("?")[0]?.trim();
    if (!cleanHref) return undefined;

    if (cleanHref.startsWith("artifacts/")) return cleanHref;

    const absolutePath = cleanHref.startsWith("/");
    const baseDir = selectedMarkdownPath?.includes("/")
      ? selectedMarkdownPath.slice(0, selectedMarkdownPath.lastIndexOf("/") + 1)
      : "artifacts/";
    const joinedPath = absolutePath
      ? cleanHref.replace(/^\/+/, "")
      : new URL(cleanHref, `https://artifact.local/${baseDir}`).pathname.replace(/^\/+/, "");

    if (joinedPath.startsWith("artifacts/")) return joinedPath;
    return `artifacts/${joinedPath}`;
  }

  async function checkKey() {
    setState((s) => ({ ...s, loading: true }));
    try {
      setOutput(await api("/api/cursor/me"));
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function listModels() {
    setState((s) => ({ ...s, loading: true }));
    try {
      setOutput(await api("/api/cursor/models"));
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function listAgents() {
    setState((s) => ({ ...s, loading: true }));
    try {
      const result = await api<ListResponse<AgentSummary>>("/api/cursor/agents?limit=50&includeArchived=false");
      const nextAgents = result.items ?? [];
      const hasCurrentAgent = state.agentId ? nextAgents.some((agent) => agent.id === state.agentId) : false;
      const selectedAgentId = hasCurrentAgent ? state.agentId : nextAgents[0]?.id;
      setAgents(nextAgents);
      setState((s) => {
        return {
          ...s,
          agentId: selectedAgentId,
          runId: hasCurrentAgent ? s.runId : undefined,
          output: result,
          loading: false,
        };
      });
      if (!selectedAgentId) clearArtifactPreview();
      if (selectedAgentId) await listRunsForAgent(selectedAgentId);
      return;
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function listRunsForAgent(agentId: string) {
    const result = await api<ListResponse<RunSummary>>(`/api/cursor/agents/${agentId}/runs?limit=20`);
    const nextRuns = result.items ?? [];
    setRuns(nextRuns);
    setState((s) => {
      const hasCurrentRun = s.runId ? nextRuns.some((run) => run.id === s.runId) : false;
      const activeRun = nextRuns.find((run) => ACTIVE_RUN_STATUSES.has(String(run.status ?? "").toUpperCase()));
      const nextRunId = hasCurrentRun ? s.runId : activeRun?.id ?? nextRuns[0]?.id;
      return { ...s, agentId, runId: nextRunId };
    });
    return result;
  }

  async function selectAgent(agentId: string) {
    setState((s) => ({ ...s, loading: true, agentId, runId: undefined, streamText: "" }));
    clearArtifactPreview();
    try {
      const result = await listRunsForAgent(agentId);
      setOutput(result);
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function createAgent(event: FormEvent) {
    event.preventDefault();
    setState((s) => ({ ...s, loading: true, streamText: "" }));
    try {
      const body = {
        prompt: { text: prompt },
        ...(modelId.trim() ? { model: { id: modelId.trim() } } : {}),
        repos: repoUrl.trim() ? [{ url: repoUrl.trim(), startingRef: startingRef.trim() || undefined }] : undefined,
        autoCreatePR,
        mode,
      };
      const result = await api<{ agent: { id: string }; run: { id: string } }>("/api/cursor/agents", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setState((s) => ({ ...s, agentId: result.agent.id, runId: result.run.id, output: result, loading: false }));
      await listAgents();
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function createRun() {
    if (!state.agentId) return;
    setState((s) => ({ ...s, loading: true, streamText: "" }));
    try {
      const result = await api<{ run: { id: string } }>(`/api/cursor/agents/${state.agentId}/runs`, {
        method: "POST",
        body: JSON.stringify({ prompt: { text: followUpPrompt }, mode }),
      });
      setState((s) => ({ ...s, runId: result.run.id, output: result, loading: false }));
      clearArtifactPreview();
      await listRunsForAgent(state.agentId);
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function checkRun() {
    if (!state.agentId || !state.runId) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      setOutput(await api(`/api/cursor/agents/${state.agentId}/runs/${state.runId}`));
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function cancelRun() {
    if (!state.agentId || !state.runId) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      setOutput(await api(`/api/cursor/agents/${state.agentId}/runs/${state.runId}/cancel`, { method: "POST" }));
      await listRunsForAgent(state.agentId);
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function stopAgent() {
    if (!state.agentId) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const runsResult = await listRunsForAgent(state.agentId);
      const activeRun = (runsResult.items ?? []).find((run) =>
        ACTIVE_RUN_STATUSES.has(String(run.status ?? "").toUpperCase()),
      );
      if (!activeRun) {
        setOutput({ message: "No active run found for this agent." });
        return;
      }
      setState((s) => ({ ...s, runId: activeRun.id }));
      setOutput(await api(`/api/cursor/agents/${state.agentId}/runs/${activeRun.id}/cancel`, { method: "POST" }));
      clearArtifactPreview();
      await listRunsForAgent(state.agentId);
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function deleteAgent() {
    if (!state.agentId) return;
    const deletingAgentId = state.agentId;
    const confirmed = window.confirm(`Delete agent ${deletingAgentId}? This action cannot be undone.`);
    if (!confirmed) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const result = await api(`/api/cursor/agents/${deletingAgentId}`, { method: "DELETE" });
      const nextAgentsResult = await api<ListResponse<AgentSummary>>("/api/cursor/agents?limit=50&includeArchived=false");
      const nextAgents = nextAgentsResult.items ?? [];
      setAgents(nextAgents);
      const nextAgentId = nextAgents.find((agent) => agent.id !== deletingAgentId)?.id;
      setRuns([]);
      clearArtifactPreview();
      setState((s) => ({ ...s, agentId: nextAgentId, runId: undefined, output: result, loading: false }));
      if (nextAgentId) await listRunsForAgent(nextAgentId);
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  useEffect(() => {
    void listAgents();
  }, []);

  async function listArtifacts() {
    if (!state.agentId) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const result = await api<ListResponse<ArtifactSummary>>(`/api/cursor/agents/${state.agentId}/artifacts`);
      const allArtifacts = result.items ?? [];
      const selectedRunId = state.runId;
      const filteredArtifacts = selectedRunId
        ? allArtifacts.filter(
            (artifact) =>
              artifact.runId === selectedRunId ||
              artifact.path.toLowerCase().includes(selectedRunId.toLowerCase()),
          )
        : allArtifacts;
      const showAllArtifacts = Boolean(selectedRunId && filteredArtifacts.length === 0 && allArtifacts.length > 0);
      const visibleArtifacts = showAllArtifacts ? allArtifacts : filteredArtifacts;
      setArtifacts(visibleArtifacts);
      setArtifactFilterNote(
        showAllArtifacts
          ? `No artifacts matched run ${selectedRunId}. Showing all ${allArtifacts.length} agent artifacts so you can download/view them.`
          : "",
      );
      if (selectedMarkdownPath && !visibleArtifacts.some((artifact) => artifact.path === selectedMarkdownPath)) {
        setSelectedMarkdownPath(undefined);
        setMarkdownContent("");
      }
      setOutput({
        ...result,
        totalItems: allArtifacts.length,
        filteredItems: filteredArtifacts.length,
        visibleItems: visibleArtifacts.length,
        filteredByRunId: selectedRunId ?? null,
        fallbackToAgentArtifacts: showAllArtifacts,
      });
    } catch (error) {
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    }
  }

  function artifactDownloadHref(path: string) {
    if (!state.agentId) return "#";
    return `/api/cursor/agents/${state.agentId}/artifacts/download?path=${encodeURIComponent(path)}`;
  }

  async function loadMarkdownArtifact(path: string) {
    if (!state.agentId) return;
    setMarkdownLoading(true);
    setSelectedMarkdownPath(path);
    try {
      const result = await api<{ path: string; content: string; contentType?: string }>(
        `/api/cursor/agents/${state.agentId}/artifacts/content?path=${encodeURIComponent(path)}`,
      );
      setMarkdownContent(result.content);
      setOutput({ markdownPath: result.path, contentType: result.contentType, contentLength: result.content.length });
    } catch (error) {
      setMarkdownContent("");
      setOutput({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      setMarkdownLoading(false);
    }
  }

  function streamRun() {
    if (!state.agentId || !state.runId) return;
    setState((s) => ({ ...s, streamText: "" }));
    const events = new EventSource(`/api/cursor/agents/${state.agentId}/runs/${state.runId}/stream`);

    const append = (line: string) => setState((s) => ({ ...s, streamText: s.streamText + line + "\n" }));
    for (const eventName of ["status", "assistant", "thinking", "tool_call", "result", "error", "done"]) {
      events.addEventListener(eventName, (event) => {
        append(`${eventName}: ${(event as MessageEvent).data}`);
        if (eventName === "done" || eventName === "error" || eventName === "result") events.close();
      });
    }
    events.onerror = () => {
      append("stream connection error");
      events.close();
    };
  }

  return (
    <main>
      <h1>Cursor Cloud Agent API Sample</h1>
      <p className="small">
        Server-side Next.js routes proxy Cursor API calls so your API key stays in <code>.env.local</code>.
      </p>

      <section className="card">
        <h2>1. Verify setup</h2>
        <div className="row">
          <button onClick={checkKey} disabled={state.loading}>Check API key</button>
          <button className="secondary" onClick={listModels} disabled={state.loading}>List models</button>
          <button className="secondary" onClick={listAgents} disabled={state.loading}>List agents</button>
        </div>
      </section>

      <form className="card" onSubmit={createAgent}>
        <h2>2. Create an agent and initial run</h2>
        <div className="grid">
          <div>
            <label>Repository URL</label>
            <input value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} />
          </div>
          <div>
            <label>Starting ref</label>
            <input value={startingRef} onChange={(e) => setStartingRef(e.target.value)} />
          </div>
          <div>
            <label>Model ID (optional)</label>
            <input value={modelId} onChange={(e) => setModelId(e.target.value)} placeholder="composer-2" />
          </div>
          <div>
            <label>Mode</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as "agent" | "plan")}>
              <option value="agent">agent</option>
              <option value="plan">plan</option>
            </select>
          </div>
        </div>
        <label>Prompt</label>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <label className="row">
          <input style={{ width: "auto" }} type="checkbox" checked={autoCreatePR} onChange={(e) => setAutoCreatePR(e.target.checked)} />
          Auto-create PR when the run completes
        </label>
        <button type="submit" disabled={state.loading}>Create agent</button>
      </form>

      <section className="card">
        <h2>3. Trigger and check runs</h2>
        <div className="grid">
          <div>
            <label>Pick agent</label>
            <select
              value={state.agentId ?? ""}
              onChange={(e) => {
                const agentId = e.target.value;
                if (agentId) void selectAgent(agentId);
              }}
            >
              <option value="" disabled>
                {agents.length ? "Select an agent" : "No agents found"}
              </option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name || "untitled"} ({agent.status ?? "unknown"}) - {agent.id}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Pick run</label>
            <select
              value={state.runId ?? ""}
              onChange={(e) => setState((s) => ({ ...s, runId: e.target.value || undefined }))}
              disabled={!state.agentId}
            >
              <option value="" disabled>
                {runs.length ? "Select a run" : "No runs found"}
              </option>
              {runs.map((run) => (
                <option key={run.id} value={run.id}>
                  {run.status ?? "unknown"} - {run.id}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="small">
          Current agent: <span className="badge">{state.agentId ?? "none"}</span> Current run: <span className="badge">{state.runId ?? "none"}</span>
        </p>
        <label>Follow-up prompt</label>
        <textarea value={followUpPrompt} onChange={(e) => setFollowUpPrompt(e.target.value)} />
        <div className="row">
          <button className="secondary" onClick={listAgents} disabled={state.loading}>Refresh agents</button>
          <button className="secondary" onClick={() => state.agentId && void listRunsForAgent(state.agentId)} disabled={!state.agentId || state.loading}>Refresh runs</button>
          <button className="secondary" onClick={listArtifacts} disabled={!state.agentId || state.loading}>List artifacts</button>
          <button onClick={createRun} disabled={!state.agentId || state.loading}>Trigger follow-up run</button>
          <button className="secondary" onClick={checkRun} disabled={!canUseRun || state.loading}>Check run</button>
          <button className="secondary" onClick={streamRun} disabled={!canUseRun}>Stream run</button>
          <button className="danger" onClick={cancelRun} disabled={!canUseRun || state.loading}>Cancel run</button>
          <button className="danger" onClick={stopAgent} disabled={!state.agentId || state.loading}>Stop active run</button>
          <button className="danger" onClick={deleteAgent} disabled={!state.agentId || state.loading}>Delete agent</button>
        </div>
      </section>

      <section className="card">
        <h2>4. Artifacts</h2>
        <p className="small">
          Artifacts are agent-scoped by API. When a run is selected, this view tries to filter to matching artifact paths for that run.
        </p>
        {artifactFilterNote ? <p className="small">{artifactFilterNote}</p> : null}
        {artifacts.length ? (
          <div className="grid">
            {artifacts.map((artifact) => (
              <div className="card" key={artifact.path}>
                <div className="small"><strong>Path:</strong> {artifact.path}</div>
                <div className="small"><strong>Size:</strong> {artifact.sizeBytes ?? "unknown"} bytes</div>
                <div className="small"><strong>Updated:</strong> {artifact.updatedAt ?? "unknown"}</div>
                <div className="row">
                  <a href={artifactDownloadHref(artifact.path)} download>
                    Download
                  </a>
                  {isMarkdownArtifact(artifact.path) && (
                    <button
                      className="secondary"
                      onClick={() => void loadMarkdownArtifact(artifact.path)}
                      disabled={!state.agentId || markdownLoading}
                    >
                      View markdown
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="small">No artifacts loaded yet. Click "List artifacts" after selecting an agent/run.</p>
        )}
      </section>

      <section className="card">
        <h2>5. Markdown viewer</h2>
        {selectedMarkdownPath ? (
          <>
            <p className="small">
              Showing: <span className="badge">{selectedMarkdownPath}</span>
            </p>
            {markdownLoading ? (
              <p className="small">Loading markdown artifact...</p>
            ) : (
              <div className="markdown-viewer">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a({ href, children }) {
                      if (!href) return <>{children}</>;
                      if (isExternalHref(href)) {
                        return (
                          <a href={href} target="_blank" rel="noreferrer">
                            {children}
                          </a>
                        );
                      }
                      const resolvedPath = resolveArtifactPathFromHref(href);
                      if (!resolvedPath || !state.agentId) {
                        return <span>{children}</span>;
                      }
                      return (
                        <a href={artifactDownloadHref(resolvedPath)} download title={`Download ${resolvedPath}`}>
                          {children}
                        </a>
                      );
                    },
                    code({ className, children, ...props }) {
                      const match = /language-(\w+)/.exec(className || "");
                      const inlineCode = !className;
                      if (!inlineCode && match) {
                        return (
                          <SyntaxHighlighter
                            style={oneDark}
                            language={match[1]}
                            PreTag="div"
                          >
                            {String(children).replace(/\n$/, "")}
                          </SyntaxHighlighter>
                        );
                      }
                      return (
                        <code className={className} {...props}>
                          {children}
                        </code>
                      );
                    },
                  }}
                >
                  {markdownContent || "_No markdown content loaded_"}
                </ReactMarkdown>
              </div>
            )}
          </>
        ) : (
          <p className="small">Pick a markdown artifact and click "View markdown".</p>
        )}
      </section>

      <section className="card">
        <h2>Response</h2>
        {state.output ? <JsonBlock value={state.output} /> : <p className="small">No response yet.</p>}
      </section>

      <section className="card">
        <h2>Stream output</h2>
        <pre>{state.streamText || "No stream yet."}</pre>
      </section>
    </main>
  );
}
