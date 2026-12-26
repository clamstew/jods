import { page } from "jods";

const counter = { count: 0 };
const add = (by: number) => (counter.count += by);

page({ counter, add });
