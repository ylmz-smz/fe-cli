import fs from 'fs-extra';
import path from 'node:path';

/** Read JSON without treating malformed content as a missing file. */
export async function readJsonSafe<T = unknown>(
  filePath: string,
): Promise<T | undefined> {
  try {
    return (await fs.readJson(filePath)) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw new Error(`Invalid JSON in ${filePath}`, { cause: error });
  }
}

/** Write JSON with consistent formatting. Creates parent dirs as needed. */
export async function writeJsonSafe(
  filePath: string,
  data: unknown,
): Promise<void> {
  await fs.ensureDir(path.dirname(filePath));
  await fs.writeJson(filePath, data, { spaces: 2 });
}
