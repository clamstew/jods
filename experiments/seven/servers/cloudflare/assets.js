// Only here: at Cloudflare the files of the page come from their own service
const types = { html: "text/html", js: "text/javascript", css: "text/css" };
export default {
  async fetch(request, { FILES }) {
    const name = new URL(request.url).pathname.replace(/^\/$/, "/index.html"), file = await FILES.fetch("http://files" + name);
    return new Response(file.body, { status: file.status, headers: { "content-type": types[name.split(".").at(-1)] ?? "application/octet-stream" } });
  },
};
