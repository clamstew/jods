declare const __PERSIST__: boolean;
import { persist as small } from "./persist-small";
import { persist as real } from "./persist-real";
export const persist: typeof real = __PERSIST__ ? real : (small as any);
