import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TakeoffResult } from '../types';

/** The invented demo job. Tests never use real job files. */
export function demoText(): string {
  return readFileSync(resolve(__dirname, '../../public/demo/demo-job.json'), 'utf8');
}
export function demoJob(): TakeoffResult {
  return JSON.parse(demoText());
}
