import { cursorFetch, jsonError } from "@/lib/cursorApi";

export async function GET() {
  try {
    return Response.json(await cursorFetch("/v1/models"));
  } catch (error) {
    return jsonError(error);
  }
}
