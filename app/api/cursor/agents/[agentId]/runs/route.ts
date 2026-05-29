import { cursorFetch, jsonError, type CreateRunRequest } from "@/lib/cursorApi";

type Params = { params: Promise<{ agentId: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const { agentId } = await params;
    const { searchParams } = new URL(request.url);
    return Response.json(
      await cursorFetch(`/v1/agents/${agentId}/runs`, {}, {
        limit: searchParams.get("limit") ?? "20",
        cursor: searchParams.get("cursor") ?? undefined,
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const { agentId } = await params;
    const body = (await request.json()) as CreateRunRequest;
    return Response.json(
      await cursorFetch(`/v1/agents/${agentId}/runs`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
