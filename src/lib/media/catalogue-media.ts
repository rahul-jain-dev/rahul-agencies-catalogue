export const cataloguePdfMaxBytes = 10 * 1024 * 1024;
export const cataloguePdfLimitMessage = "Use a PDF up to 10 MB, or use an external HTTPS link for a larger file.";
export const catalogueImage = { maxDimension: 1400, maxBytes: 350_000, filename: "catalogue.webp" };
export const catalogueCover = { maxDimension: 800, maxBytes: 150_000, filename: "cover.webp" };
export const catalogueBodyMaxBytes = cataloguePdfMaxBytes + catalogueCover.maxBytes + 64 * 1024;

export function isCataloguePdf(buffer: ArrayBuffer) {
  if (buffer.byteLength < 32 || buffer.byteLength > cataloguePdfMaxBytes) return false;
  const bytes = new Uint8Array(buffer);
  const text = new TextDecoder("ascii", { ignoreBOM: true });
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text.decode(bytes.subarray(0, 10)))) return false;

  const tail = text.decode(bytes.subarray(Math.max(0, bytes.length - 4096)));
  const end = /(?:^|[\r\n])startxref[\r\n]+([0-9]{1,10})[\r\n]+%%EOF[\t\f\r\n ]*$/.exec(tail);
  if (!end) return false;
  const offset = Number(end[1]);
  if (offset <= 8 || offset >= bytes.length - tail.length + end.index) return false;

  // Old PDFs use a cross-reference table. Modern PDFs may use a cross-reference stream.
  const index = text.decode(bytes.subarray(offset, offset + 8192));
  if (/^xref[\r\n]+\d+[\t ]+\d+[\r\n]+\d{10}[\t ]+\d{5}[\t ]+[fn][\t \r\n]/.test(index)) return true;
  const stream = /^\d+\s+\d+\s+obj\s*<<([\s\S]*?)>>\s*stream[\r\n]/.exec(index);
  return Boolean(stream && /\/Type\s*\/XRef(?=[\s/<>\[\]()])/.test(stream[1]));
}
