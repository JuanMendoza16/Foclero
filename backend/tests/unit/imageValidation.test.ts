import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/domain/errors.js';
import {
  MAX_IMAGE_BYTES,
  validateImageFile,
} from '../../src/domain/imageValidation.js';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_HEADER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('Image Validation (T-08 / RN-14)', () => {
  it('accepts valid PNG, JPEG, and WEBP within 2 MB', () => {
    expect(
      validateImageFile({
        buffer: PNG_HEADER,
        mimetype: 'image/png',
        size: PNG_HEADER.length,
        originalname: 'diagram.png',
      }),
    ).toBe('image/png');

    expect(
      validateImageFile({
        buffer: JPEG_HEADER,
        mimetype: 'image/jpeg',
        size: JPEG_HEADER.length,
        originalname: 'photo.jpg',
      }),
    ).toBe('image/jpeg');

    expect(
      validateImageFile({
        buffer: WEBP_HEADER,
        mimetype: 'image/webp',
        size: WEBP_HEADER.length,
        originalname: 'sketch.webp',
      }),
    ).toBe('image/webp');
  });

  it('rejects unsupported MIME types (e.g. SVG, GIF, text)', () => {
    expect(() =>
      validateImageFile({
        buffer: Buffer.from('<svg></svg>'),
        mimetype: 'image/svg+xml',
        size: 11,
        originalname: 'xss.svg',
      }),
    ).toThrow(ValidationError);
  });

  it('rejects spoofed MIME type whose magic bytes do not match', () => {
    expect(() =>
      validateImageFile({
        buffer: Buffer.from('not really a png'),
        mimetype: 'image/png',
        size: 16,
        originalname: 'fake.png',
      }),
    ).toThrow(ValidationError);
  });

  it('rejects images larger than 2 MB', () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0);
    PNG_HEADER.copy(oversized, 0);

    expect(() =>
      validateImageFile({
        buffer: oversized,
        mimetype: 'image/png',
        size: oversized.length,
        originalname: 'huge.png',
      }),
    ).toThrow(ValidationError);
  });
});
