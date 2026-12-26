import { persist as small } from "./persist-small";
import { persist as real } from "./persist-real";
export const persist: typeof real = true ? real : (small as any);
