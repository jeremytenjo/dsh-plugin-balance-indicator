/**
 * One plugin for the three account balances.
 *
 * Each route is served by its own module and keeps its own credential scope;
 * this entry only composes them for a single install and a single bundle.
 */

import {apply as deepseek} from './deepseek.js';
import {apply as chatgpt} from './chatgpt.js';
import {apply as claude} from './claude.js';

export const name = 'dsh-plugin-balance-indicator';
export const inject = ['webServer', 'deepseekAccount', 'authorization', 'credentials'];

export function apply(ctx) {
  deepseek(ctx);
  chatgpt(ctx);
  claude(ctx);
}
