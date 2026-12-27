import { saveCatalogue } from "@/lib/admin/catalogue-save";
import { getAdmin } from "@/lib/auth/admin";
import { catalogueBodyMaxBytes, cataloguePdfLimitMessage } from "@/lib/media/catalogue-media";

function reply(message: string, status: number) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  if (origin !== `${protocol}://${host}`) return reply("Reload the admin page and submit from the same site.", 403);

  const admin = await getAdmin();
  if (!admin) return reply("Sign in again before saving the catalogue.", 401);
  const contentType = request.headers.get("content-type");
  if (!contentType || !/^multipart\/form-data\s*;/i.test(contentType) || !request.body) {
    return reply("The catalogue form could not be read. Reload and try again.", 400);
  }
  if (Number(request.headers.get("content-length")) > catalogueBodyMaxBytes) {
    return reply(cataloguePdfLimitMessage, 413);
  }

  const reader = request.body.getReader();
  let form: FormData;
  try {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > catalogueBodyMaxBytes) {
        await reader.cancel().catch(() => undefined);
        return reply(cataloguePdfLimitMessage, 413);
      }
      chunks.push(Uint8Array.from(value));
    }
    form = await new Response(new Blob(chunks), { headers: { "Content-Type": contentType } }).formData();
  } catch {
    return reply("The upload could not be read. Check your connection and try again.", 400);
  } finally {
    reader.releaseLock();
  }

  const result = await saveCatalogue(admin.client, form);
  return Response.json(result, { status: result.success ? 200 : 422, headers: { "Cache-Control": "private, no-store" } });
}
