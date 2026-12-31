using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "main", worker = .main),
    (name = "assets", worker = .assets),
    (name = "files", disk = "public"),
    (name = "data", disk = (path = "data", writable = true)),
  ],
  sockets = [(name = "http", address = "localhost:3000", http = (), service = "main")]
);
const main :Workerd.Worker = (
  modules = [(name = "worker.js", esModule = embed "bundle.js")],
  compatibilityDate = "2026-12-01",
  compatibilityFlags = ["nodejs_compat"],
  durableObjectNamespaces = [(className = "List", uniqueKey = "list", enableSql = true)],
  durableObjectStorage = (localDisk = "data"),
  bindings = [(name = "LIST", durableObjectNamespace = "List"), (name = "ASSETS", service = "assets")],
);
const assets :Workerd.Worker = (
  modules = [(name = "assets.js", esModule = embed "assets.js")],
  compatibilityDate = "2026-12-01",
  bindings = [(name = "FILES", service = "files")],
);
