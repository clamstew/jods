import type { Op } from "./changes";

/**
 * hi: says hello. A page says which start of the server it knows, and all up to which number.
 * all: here is everything. ops: changes. sure: those that the server has, of: since this start. at: who knew all up to the number `from` and got this, knows all up to here. In a message with `all`, what was deleted up to `from` may be forgotten. to: in here is nothing newer than this.
 * now: the time of the server. ahead: how far the clock of this device is ahead of that, see clock(). done: in its file, see `right()` there.
 * ok: the oldest message without an answer has arrived. no: but not these of its changes. fix: and these have another number.
 * out: changes the server refused, so other tabs and a later load drop them too.
 */
export interface Message { hi?: string | 1; all?: 1; ops?: Op[]; sure?: Op[]; of?: string; from?: number; at?: number; to?: number; now?: number; ahead?: number; ok?: 1; no?: number[]; fix?: [index: number, n: number][]; done?: [who: string, n: number][]; out?: Op[]; }

export const text = JSON.stringify;
export const read = (data: any): Message => JSON.parse(data, (k, v) => (k === "__proto__" ? undefined : v));
