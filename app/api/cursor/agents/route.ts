import { cursorFetch, jsonError, type CreateAgentRequest } from "@/lib/cursorApi";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    return Response.json(
      await cursorFetch("/v1/agents", {}, {
        limit: searchParams.get("limit") ?? "20",
        cursor: searchParams.get("cursor") ?? undefined,
        prUrl: searchParams.get("prUrl") ?? undefined,
        includeArchived: searchParams.get("includeArchived") ?? undefined,
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateAgentRequest;
    return Response.json(
      await cursorFetch("/v1/agents", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
