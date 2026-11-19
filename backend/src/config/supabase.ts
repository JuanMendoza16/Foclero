import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ImageStorage, UploadedImage } from '../domain/types.js';

const MIME_TO_EXT: Record<'image/png' | 'image/jpeg' | 'image/webp', string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export class SupabaseImageStorage implements ImageStorage {
  private readonly client: SupabaseClient;
  private readonly bucket: string;

  constructor(url: string, serviceRoleKey: string, bucket: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.bucket = bucket;
  }

  async upload(params: {
    buffer: Buffer;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    originalName: string;
  }): Promise<UploadedImage> {
    const ext = MIME_TO_EXT[params.mimeType];
    const storagePath = `ideas/${crypto.randomUUID()}.${ext}`;

    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(storagePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }

    const { data } = this.client.storage.from(this.bucket).getPublicUrl(storagePath);
    return {
      url: data.publicUrl,
      storagePath,
    };
  }

  async delete(storagePath: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([storagePath]);
    if (error) {
      throw new Error(`Supabase Storage delete failed: ${error.message}`);
    }
  }
}
