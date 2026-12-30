import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { metadata } from "./public-site.mjs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const manifestPath = resolve(projectRoot, "dist/.openai/hosting.json");

const source = await readFile(workerPath, "utf8");
const localManifest = await readFile(resolve(projectRoot, ".openai/hosting.json"), "utf8")
  .catch(error => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
if (localManifest !== null) {
  JSON.parse(localManifest);
  assert.equal(await readFile(manifestPath, "utf8"), localManifest);
}

// A data URL forces ESM parsing even though the generated output has no package.json.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

// Exercise the packaged Worker without connecting to a deployment, a database or an account.
const origin = "https://resumematch.example";
const home = await workerModule.default.fetch(new Request(origin + "/"), {});
assert.equal(home.status, 200);
assert.match(home.headers.get("content-type") ?? "", /^text\/html/);
const hosted = await home.text();
const standalone = await readFile(resolve(projectRoot, "standalone/ResumeMatch.html"), "utf8");
const web = await readFile(resolve(projectRoot, "index.html"), "utf8");
const reader = await readFile(resolve(projectRoot, "pdf-reader.json"), "utf8");
const tools = await readFile(resolve(projectRoot, "career-tools.json"), "utf8");
const digest = data => "sha256-" + createHash("sha256").update(data).digest("base64");
const integrity = digest(reader);
assert.ok(web.includes(metadata(web)) && web.includes(JSON.stringify({integrity})),
  "Public page must identify the site and pin the PDF reader.");
assert.ok(web.replace(metadata(web), "").replace(JSON.stringify({integrity}), () => reader)
  .replace(JSON.stringify({integrity: digest(tools)}), () => tools) === standalone,
  "Public and portable app code differ. Rebuild both editions.");
assert.ok(standalone.includes("const HOSTED=false,V="), "Standalone build must use local mode");
assert.ok(hosted === standalone.replace("const HOSTED=false,V=", "const HOSTED=true,V="),
  "Worker and standalone UI differ. Rebuild both editions.");
assert.ok(!hosted.includes('<meta name="resumematch-local"'), "Python must be enabled only by the loopback server");
const localOnly = await workerModule.default.fetch(new Request(origin + "/api/related-experience", {method: "POST"}), {});
assert.equal(localOnly.status, 404, "Local analysis must stay off the hosted Worker");

console.log("Verified the Worker response, GitHub Pages and standalone UI parity and local-only Python route.");
