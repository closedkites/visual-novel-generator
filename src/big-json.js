// JSON for projects larger than one JavaScript string.
//
// A browser string holds at most about 512 million characters (V8), and a
// project with a few 100-200 MB GLB models embedded as base64 data URLs goes
// past that: JSON.stringify(project) throws "Invalid string length", and so
// does file.text() on the exported file. Here the long strings (the embedded
// files) travel as separate pieces of a Blob when writing, and are cut out of
// the byte stream before JSON.parse when reading. The file stays ordinary
// JSON, readable by older versions as long as it fits in one string.

const BIG = 1 << 20; // strings from 1 MB up are handled on their own
const token = (n) => "\u0001vnbig" + n + "\u0001";
const TOKEN = /^\u0001vnbig(\d+)\u0001$/;

// The JSON text of a string, without building a second copy when it needs
// no escaping (base64 data URLs never do).
function quoted(s) {
  return /["\\\u0000-\u001f\u2028\u2029]/.test(s) ? JSON.stringify(s) : '"' + s + '"';
}

/** Pieces whose concatenation is JSON.stringify(value), for new Blob(parts). */
export function jsonParts(value, { escapeLt = false } = {}) {
  const big = [];
  const text = JSON.stringify(value, (k, v) => {
    if (typeof v === "string" && v.length >= BIG) {
      big.push(v);
      return token(big.length - 1);
    }
    return v;
  });
  if (text === undefined) return [];
  const lt = (s) => (escapeLt ? s.replace(/</g, "\\u003c") : s);
  if (!big.length) return [lt(text)];
  const parts = [];
  // JSON.stringify writes \u0001 as the escape \u0001.
  const marker = /"\\u0001vnbig(\d+)\\u0001"/g;
  let at = 0;
  for (let m; (m = marker.exec(text)); ) {
    parts.push(lt(text.slice(at, m.index)));
    parts.push(lt(quoted(big[+m[1]])));
    at = m.index + m[0].length;
  }
  parts.push(lt(text.slice(at)));
  return parts;
}

export const jsonBlob = (value, type = "application/json") => new Blob(jsonParts(value), { type });

const QUOTE = 0x22,
  SLASH = 0x5c;

/**
 * Parse JSON from a Blob or File of any size. Long string literals are read
 * out of the bytes separately, so neither the whole text nor JSON.parse ever
 * sees more than the small structure around them.
 */
export async function parseJsonBlob(blob, streamFrom = 64 * 1024 * 1024) {
  if (blob.size < streamFrom) return JSON.parse(await blob.text());
  const small = []; // byte chunks of the JSON without the long strings
  const big = []; // [chunks] of each long string's raw bytes, quotes excluded
  let inString = false,
    escaped = false,
    current = []; // bytes of the string being read
  let currentSize = 0,
    bigString = null;
  const reader = blob.stream().getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    let i = 0;
    const n = value.length;
    while (i < n) {
      if (!inString) {
        const q = value.indexOf(QUOTE, i);
        const end = q < 0 ? n : q + 1;
        small.push(value.subarray(i, end));
        i = end;
        if (q >= 0) {
          inString = true;
          escaped = false;
          current = [];
          currentSize = 0;
          bigString = null;
        }
        continue;
      }
      // Inside a string: find the closing quote that is not escaped.
      let j = i;
      let close = -1;
      while (j < n) {
        if (escaped) {
          escaped = false;
          j++;
          continue;
        }
        const q = value.indexOf(QUOTE, j);
        const s = value.indexOf(SLASH, j);
        if (q < 0 && s < 0) {
          j = n;
          break;
        }
        if (s >= 0 && (q < 0 || s < q)) {
          escaped = true;
          j = s + 1;
          continue;
        }
        close = q;
        break;
      }
      const piece = value.subarray(i, close < 0 ? n : close);
      if (bigString) bigString.push(piece);
      else {
        current.push(piece);
        currentSize += piece.length;
        if (currentSize >= BIG) {
          bigString = current;
          current = null;
        }
      }
      if (close < 0) {
        i = n;
        continue;
      }
      // String ends here.
      if (bigString) {
        big.push(bigString);
        small.push(new TextEncoder().encode(token(big.length - 1).replace(/\u0001/g, "\\u0001") + '"'));
      } else {
        for (const c of current) small.push(c);
        small.push(value.subarray(close, close + 1));
      }
      inString = false;
      bigString = null;
      current = [];
      i = close + 1;
    }
  }
  if (inString) throw Error("Tệp JSON bị cắt cụt.");
  const strings = await Promise.all(
    big.map(async (chunks) => {
      const text = await new Blob(chunks).text();
      return text.includes("\\") ? JSON.parse('"' + text + '"') : text;
    }),
  );
  const structure = await new Blob(small).text();
  return JSON.parse(structure, (k, v) => {
    if (typeof v !== "string") return v;
    const m = TOKEN.exec(v);
    return m ? strings[+m[1]] : v;
  });
}
