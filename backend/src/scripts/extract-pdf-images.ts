import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream, PDFDict, PDFArray } from 'pdf-lib';

const pdfPath = path.resolve(process.cwd(), '../RATE LIST.pdf');
const outDir = path.resolve(process.cwd(), 'extracted-images');

interface ImageEntry {
  page: number;
  file: string;
  width: number;
  height: number;
  filter: string;
}

function getFilterName(dict: PDFDict): string {
  const filter = dict.get(PDFName.of('Filter'));
  if (!filter) return 'none';
  if (filter instanceof PDFName) return filter.asString();
  if (filter instanceof PDFArray) {
    return filter.asArray().map((f) => f.toString()).join(',');
  }
  return filter.toString();
}

function buildPng(width: number, height: number, rawPixels: Buffer, channels: number): Buffer {
  // Minimal uncompressed/zlib PNG encoder for RGB/Grayscale FlateDecode images
  const colorType = channels === 1 ? 0 : channels === 3 ? 2 : 6;
  const stride = width * channels;
  const scanlines = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    scanlines[y * (stride + 1)] = 0; // filter type 0
    rawPixels.copy(scanlines, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(scanlines);

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF not found at ${pdfPath}`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  console.log(`Loaded RATE LIST.pdf: ${pages.length} pages`);

  const manifest: ImageEntry[] = [];
  const seenRefs = new Set<string>();

  for (let p = 0; p < pages.length; p++) {
    const pageNum = p + 1;
    const page = pages[p];
    const resources = page.node.Resources();
    if (!resources) continue;
    const xObject = resources.lookup(PDFName.of('XObject'));
    if (!(xObject instanceof PDFDict)) continue;

    let imgIdx = 0;
    for (const [key, ref] of xObject.entries()) {
      const obj = doc.context.lookup(ref);
      if (!(obj instanceof PDFRawStream)) continue;
      const subtype = obj.dict.get(PDFName.of('Subtype'));
      if (subtype?.toString() !== '/Image') continue;

      const width = Number(obj.dict.get(PDFName.of('Width'))?.toString() || 0);
      const height = Number(obj.dict.get(PDFName.of('Height'))?.toString() || 0);
      // Skip tiny icons/spacers
      if (width < 40 || height < 40) continue;

      const refKey = `${ref.toString()}`;
      const filter = getFilterName(obj.dict);
      imgIdx++;
      const pageDir = path.join(outDir, `page-${String(pageNum).padStart(2, '0')}`);
      fs.mkdirSync(pageDir, { recursive: true });

      const raw = Buffer.from(obj.contents);
      let fileName = `img-${String(imgIdx).padStart(2, '0')}`;

      if (filter.includes('DCTDecode')) {
        fileName += '.jpg';
        fs.writeFileSync(path.join(pageDir, fileName), raw);
      } else if (filter.includes('FlateDecode')) {
        try {
          const inflated = zlib.inflateSync(raw);
          const cs = obj.dict.get(PDFName.of('ColorSpace'))?.toString() || '';
          const channels = cs.includes('Gray') ? 1 : cs.includes('CMYK') ? 4 : 3;
          // Skip 1-channel grayscale SMask/alpha silhouettes
          if (channels === 3) {
            if (inflated.length >= width * height * channels) {
              fileName += '.png';
              const png = buildPng(width, height, inflated.subarray(0, width * height * channels), channels);
              fs.writeFileSync(path.join(pageDir, fileName), png);
            } else {
              continue;
            }
          } else {
            continue;
          }
        } catch {
          continue;
        }
      } else {
        continue;
      }

      if (!seenRefs.has(refKey)) seenRefs.add(refKey);
      manifest.push({
        page: pageNum,
        file: `page-${String(pageNum).padStart(2, '0')}/${fileName}`,
        width,
        height,
        filter,
      });
    }
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Extracted ${manifest.length} images across ${pages.length} pages into ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
