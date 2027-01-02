import { store } from "jods"; import { serve } from "jods/live/server";
const board = store({ tasks: [] }); (window as any).connect = (socket: any) => serve(board, socket);
