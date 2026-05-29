import { cursorFetch, jsonError } from "@/lib/cursorApi";

type Params = { params: Promise<{ agentId: string; runId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { agentId, runId } = await params;
    return Response.json(await cursorFetch(`/v1/agents/${agentId}/runs/${runId}`));
  } catch (error) {
    return jsonError(error);
  }
}
