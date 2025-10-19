import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.join(__dirname, '../public/uploads');

export const saveFileToUploadDir = async (file) => {
  const fileExt = path.extname(file.originalname);
  const timestamp = Date.now();
  const newFileName = `${timestamp}${fileExt}`;
  const destPath = path.join(UPLOAD_DIR, newFileName);

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.rename(file.path, destPath);

  return `/uploads/${newFileName}`;
};
