/** Import this first in a test to let it import `.ts` sources (see `ts-hooks.mjs`). */
import { register } from 'node:module';

register('./ts-hooks.mjs', import.meta.url);
