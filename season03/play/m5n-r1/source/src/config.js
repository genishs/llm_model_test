import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT는 0~65535 사이의 정수여야 합니다.');
  }
  const dataDir = path.resolve(env.DATA_DIR ?? './data');
  return {
    port,
    dataDir,
    dbPath: path.join(dataDir, 'minihompy.db'),
    uploadsDir: path.join(dataDir, 'uploads'),
    publicDir: path.join(rootDir, 'public'),
    sessionCookie: 'jw_session',
    sessionTtlMs: 8 * 60 * 60 * 1000,
  };
}
