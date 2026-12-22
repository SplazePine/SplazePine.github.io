// Not a book file. Level Maker v1 (vendored so weight-impact.js's relative
// import resolves) imports node:fs, node:path, and node:zlib. Those specifiers
// are not URLs. This module throws on evaluation so the import fails inside
// weight-impact.js's try/catch, and the browser never requests the node: scheme.
throw new Error("node builtin unavailable in the browser");
