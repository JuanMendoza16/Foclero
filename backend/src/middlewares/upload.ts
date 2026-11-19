import multer from 'multer';
import { MAX_IMAGE_BYTES } from '../domain/imageValidation.js';

// Always keep uploads in memory; never write user images to local disk (RN-14).
export const uploadSingleImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
}).single('image');
