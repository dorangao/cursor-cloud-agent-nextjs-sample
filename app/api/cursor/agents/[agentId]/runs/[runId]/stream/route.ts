import { jsonError, proxyCursorStream } from "@/lib/cursorApi";

type Params = { params: Promise<{ agentId: string; runId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { agentId, runId } = await params;
    return await proxyCursorStream(agentId, runId);
  } catch (error) {
    return jsonError(error);
  }
}
