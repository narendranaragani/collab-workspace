import path from 'node:path';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface AllowedType {
  mime: string;
  extensions: string[];
  image: boolean;
}

const ALLOWED: Record<string, AllowedType> = {
  png: { mime: 'image/png', extensions: ['.png'], image: true },
  jpeg: { mime: 'image/jpeg', extensions: ['.jpg', '.jpeg'], image: true },
  gif: { mime: 'image/gif', extensions: ['.gif'], image: true },
  webp: { mime: 'image/webp', extensions: ['.webp'], image: true },
  pdf: { mime: 'application/pdf', extensions: ['.pdf'], image: false },
  zip: { mime: 'application/zip', extensions: ['.zip'], image: false },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extensions: ['.docx'],
    image: false,
  },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extensions: ['.xlsx'],
    image: false,
  },
  pptx: {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    extensions: ['.pptx'],
    image: false,
  },
  txt: { mime: 'text/plain', extensions: ['.txt', '.md', '.log'], image: false },
  csv: { mime: 'text/csv', extensions: ['.csv'], image: false },
};

export interface DetectedFile {
  mimeType: string;
  extension: string;
  isImage: boolean;
}

const startsWith = (buf: Buffer, bytes: number[], offset = 0): boolean =>
  buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b);

const sniff = (buf: Buffer): string | null => {
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(buf, [0x47, 0x49, 0x46, 0x38])) return 'gif';
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'webp';
  }
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) return 'zip';
  return null;
};

const looksLikeText = (buf: Buffer): boolean => {
  if (buf.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
};

/**
 * Validates an upload by content (magic bytes), not by the client-supplied MIME type,
 * and requires the file extension to agree with the detected content.
 * Returns null when the file is not an allowed type.
 */
export const detectAllowedFile = (buffer: Buffer, originalName: string): DetectedFile | null => {
  const ext = path.extname(originalName).toLowerCase();
  const sniffed = sniff(buffer);

  if (sniffed === 'zip') {
    // Office documents are zip containers: trust the extension only among the zip family.
    const family = (['docx', 'xlsx', 'pptx', 'zip'] as const).find((key) =>
      ALLOWED[key].extensions.includes(ext)
    );
    if (!family) return null;
    const type = ALLOWED[family];
    return { mimeType: type.mime, extension: ext, isImage: false };
  }

  if (sniffed) {
    const type = ALLOWED[sniffed];
    if (!type.extensions.includes(ext)) return null;
    return { mimeType: type.mime, extension: ext, isImage: type.image };
  }

  for (const key of ['txt', 'csv'] as const) {
    if (ALLOWED[key].extensions.includes(ext) && looksLikeText(buffer)) {
      return { mimeType: ALLOWED[key].mime, extension: ext, isImage: false };
    }
  }

  return null;
};

/** Strips path components and control characters from a user-supplied file name. */
export const sanitizeFileName = (name: string): string => {
  // eslint-disable-next-line no-control-regex
  const base = path.basename(name.replace(/\\/g, '/')).replace(/[\u0000-\u001f"<>|:*?]/g, '_');
  return base.trim().slice(0, 150) || 'file';
};
