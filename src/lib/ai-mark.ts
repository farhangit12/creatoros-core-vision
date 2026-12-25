/**
 * Writes "made by AI" into a picture file, where other programs can read it: the IPTC "digital source type"
 * inside an XMP block. The EU AI Act (Article 50) asks for a machine-readable mark, and India's IT Rules for
 * lasting metadata. Sites that re-save pictures may drop it, which is what the
 * second mark is for (ai-watermark.ts).
 */
const XMP = new TextEncoder().encode(
  '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>' +
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"' +
    ' xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmp:CreatorTool="CreatorOS AI"' +
    ' Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/>' +
    '</rdf:RDF></x:xmpmeta><?xpacket end="w"?>',
);
const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const startsWith = (bytes: Uint8Array, text: string, at = 0) =>
  ascii(text).every((value, i) => bytes[at + i] === value);

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

const number = (value: number, size: number, littleEndian = false) => {
  const bytes = Uint8Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 255);
  return littleEndian ? bytes : bytes.reverse();
};

function markJpeg(bytes: Uint8Array) {
  const body = join(ascii("http://ns.adobe.com/xap/1.0/\0"), XMP);
  // The JFIF block, when there is one, has to stay first.
  const at = bytes[2] === 0xff && bytes[3] === 0xe0 ? 4 + bytes[4]! * 256 + bytes[5]! : 2;
  const block = join(Uint8Array.of(0xff, 0xe1), number(body.length + 2, 2), body);
  return join(bytes.subarray(0, at), block, bytes.subarray(at));
}

function markPng(bytes: Uint8Array) {
  const body = join(ascii("iTXtXML:com.adobe.xmp\0\0\0\0\0"), XMP);
  const chunk = join(number(body.length - 4, 4), body, number(crc32(body), 4));
  const at = 33; // Straight after the header, which is always this long.
  return join(bytes.subarray(0, at), chunk, bytes.subarray(at));
}

function markWebp(bytes: Uint8Array) {
  const chunk = (name: string, body: Uint8Array) =>
    join(ascii(name), number(body.length, 4, true), body, new Uint8Array(body.length % 2));
  let rest = bytes.slice(12);
  if (startsWith(rest, "VP8X")) {
    rest[8]! |= 4;
  } else {
    // A simple file has no room for metadata, so it gets the longer header first.
    const lossless = startsWith(rest, "VP8L");
    const size = lossless
      ? rest[9]! | (rest[10]! << 8) | (rest[11]! << 16) | (rest[12]! << 24)
      : (rest[14]! | (rest[15]! << 8) | (rest[16]! << 16) | (rest[17]! << 24)) & 0x3fff3fff;
    const width = size & 0x3fff;
    const height = lossless ? (size >>> 14) & 0x3fff : size >>> 16;
    const alpha = lossless && (size >>> 28) & 1 ? 16 : 0;
    const header = join(
      Uint8Array.of(4 | alpha, 0, 0, 0),
      number(lossless ? width : width - 1, 3, true),
      number(lossless ? height : height - 1, 3, true),
    );
    rest = join(chunk("VP8X", header), rest);
  }
  const body = join(ascii("WEBP"), rest, chunk("XMP ", XMP));
  return join(ascii("RIFF"), number(body.length, 4, true), body);
}

/** Returns the picture with the mark in it, or the same bytes when it is another kind of file. */
export function markAsAi(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return markJpeg(bytes);
  if (startsWith(bytes, "PNG", 1)) return markPng(bytes);
  if (startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8)) return markWebp(bytes);
  return bytes;
}

/** Does the file say it was made by AI, by us or by another tool that writes the same note? */
export const saysMadeByAi = (bytes: Uint8Array) =>
  /trainedAlgorithmicMedia/i.test(new TextDecoder("latin1").decode(bytes));
