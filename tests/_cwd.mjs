// Tests read files relative to the parent folder; this makes them work from any folder.
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
