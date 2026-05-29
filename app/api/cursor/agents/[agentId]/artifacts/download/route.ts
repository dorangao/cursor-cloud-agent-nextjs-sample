import { cursorFetch, jsonError } from "@/lib/cursorApi";
import { downloadArtifactWithCurl } from "@/lib/artifactDownload";

type Params = { params: Promise<{ agentId: string }> };

type ArtifactDownloadResponse = {
  url: string;
  expiresAt?: string;
};

export async function GET(request: Request, { params }: Params) {
  try {
    const { agentId } = await params;
    const { searchParams } = new URL(request.url);
    const path = searchParams.get("path");

    if (!path) {
      return Response.json({ error: "Missing required query parameter: path" }, { status: 400 });
    }

    const artifact = await cursorFetch<ArtifactDownloadResponse>(
      `/v1/agents/${agentId}/artifacts/download`,
      {},
      { path },
    );

    const payload = await downloadArtifactWithCurl(artifact.url);
    const fileName = path.split("/").pop() || "artifact.bin";
    const responseBytes = Uint8Array.from(payload.bytes);
    return new Response(responseBytes, {
      status: 200,
      headers: {
        "Content-Type": payload.contentType ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
