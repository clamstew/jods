import { store } from "jods";
const read = () => {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const [page = "", id = ""] = path.split("/");
  return { page, id, query: Object.fromEntries(new URLSearchParams(query)) };
};
export const nav = store(read());
addEventListener("hashchange", () => Object.assign(nav, read()));
export const go = (path, query = {}) => { location.hash = link(path, query); };
export const link = (path, query = {}) => {
  const text = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== "" && v != null)).toString();
  return `#/${path}${text ? `?${text}` : ""}`;
};
