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
    const contentType = payload.contentType ?? "text/plain";
    const content = payload.bytes.toString("utf8");
    return Response.json({ path, contentType, content });
  } catch (error) {
    return jsonError(error);
  }
}
