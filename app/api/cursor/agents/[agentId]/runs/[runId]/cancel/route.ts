import { cursorFetch, jsonError } from "@/lib/cursorApi";

type Params = { params: Promise<{ agentId: string; runId: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    const { agentId, runId } = await params;
    return Response.json(
      await cursorFetch(`/v1/agents/${agentId}/runs/${runId}/cancel`, { method: "POST" }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
