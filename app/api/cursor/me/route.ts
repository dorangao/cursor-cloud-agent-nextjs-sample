import { cursorFetch, jsonError } from "@/lib/cursorApi";

export async function GET() {
  try {
    return Response.json(await cursorFetch("/v1/me"));
  } catch (error) {
    return jsonError(error);
  }
}
