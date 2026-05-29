import { promisify } from "node:util";
import { execFile } from "node:child_process";

const execFileAsync = promisify(execFile);

export type ArtifactPayload = {
  bytes: Buffer;
  contentType?: string;
};

function parseContentTypeFromHeaders(headersText: string): string | undefined {
  const lines = headersText.split(/\r?\n/);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    if (line.toLowerCase().startsWith("content-type:")) {
      return line.slice("content-type:".length).trim();
    }
  }
  return undefined;
}

export async function downloadArtifactWithCurl(url: string): Promise<ArtifactPayload> {
  const headers = await execFileAsync("curl", ["-sSIL", url], { encoding: "utf8", maxBuffer: 1024 * 1024 });
  const body = await execFileAsync("curl", ["-sSLf", url], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });

  const bytes = body.stdout as Buffer;
  const contentType = parseContentTypeFromHeaders(headers.stdout);
  return { bytes, contentType };
}
