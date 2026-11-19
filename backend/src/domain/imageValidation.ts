import { ValidationError } from './errors.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB (RN-14)

export type AllowedImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

const ALLOWED_MIMES = new Set<string>(['image/png', 'image/jpeg', 'image/webp']);

export interface UploadedFileInput {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

export function detectMimeFromMagicBytes(buffer: Buffer): AllowedImageMime | null {
  if (buffer.length >= 8) {
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    if (isPng) {
      return 'image/png';
    }
  }

  if (buffer.length >= 3) {
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (isJpeg) {
      return 'image/jpeg';
    }
  }

  if (buffer.length >= 12) {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (riff === 'RIFF' && webp === 'WEBP') {
      return 'image/webp';
    }
  }

  return null;
}

export function validateImageFile(file: UploadedFileInput): AllowedImageMime {
  if (!file.buffer || file.buffer.length === 0) {
    throw new ValidationError('Image file cannot be empty');
  }

  if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
    throw new ValidationError('Image exceeds maximum allowed size of 2 MB');
  }

  if (!ALLOWED_MIMES.has(file.mimetype)) {
    throw new ValidationError(
      'Unsupported image MIME type. Allowed: image/png, image/jpeg, image/webp',
    );
  }

  const detected = detectMimeFromMagicBytes(file.buffer);
  if (!detected || detected !== file.mimetype) {
    throw new ValidationError('Image content does not match declared MIME type');
  }

  return detected;
}
