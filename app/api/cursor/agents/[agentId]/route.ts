import { cursorFetch, jsonError } from "@/lib/cursorApi";

type Params = { params: Promise<{ agentId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { agentId } = await params;
    return Response.json(await cursorFetch(`/v1/agents/${agentId}`));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { agentId } = await params;
    return Response.json(await cursorFetch(`/v1/agents/${agentId}`, { method: "DELETE" }));
  } catch (error) {
    return jsonError(error);
  }
}
