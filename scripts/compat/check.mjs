import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const [manager, tarball, ...flags] = process.argv.slice(2);
if (!["npm", "yarn", "pnpm", "bun", "deno"].includes(manager) || !tarball)
  throw new Error(
    "Usage: node scripts/compat/check.mjs <manager> <tarball> [--live]",
  );
const root = await mkdtemp(join(tmpdir(), "gnani-consumer-")),
  tgz = await readFile(resolve(tarball));
const metadata = JSON.parse(
  await readFile(new URL("../../package.json", import.meta.url), "utf8"),
);
const adkVersion =
  process.env.ADK_VERSION ?? metadata.devDependencies["@google/adk"];
function run(cmd, args, env = process.env) {
  return new Promise((ok, fail) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: "inherit" });
    child.once("error", fail);
    child.once("exit", (code, signal) =>
      code === 0 ? ok() : fail(new Error(cmd + " failed: " + (signal ?? code))),
    );
  });
}
// Deno treats a file: tarball as a directory. Serve the packed bytes using
// npm's registry protocol, letting Deno resolve its own dependency tree.
let registry;
try {
  let spec = "file:./package.tgz";
  if (manager === "deno") {
    registry = createServer((req, res) => {
      const pathname = new URL(req.url, "http://localhost").pathname;
      if (pathname === "/package.tgz") {
        res.end(tgz);
        return;
      }
      if (pathname !== "/gnani-adk") {
        res.writeHead(302, {
          location: "https://registry.npmjs.org" + pathname,
        });
        res.end();
        return;
      }
      const pkg = {
        ...metadata,
        dist: {
          tarball:
            "http://127.0.0.1:" + registry.address().port + "/package.tgz",
          shasum: createHash("sha1").update(tgz).digest("hex"),
          integrity:
            "sha512-" + createHash("sha512").update(tgz).digest("base64"),
        },
      };
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          name: pkg.name,
          "dist-tags": { latest: pkg.version },
          versions: { [pkg.version]: pkg },
        }),
      );
    });
    await new Promise((ok) => registry.listen(0, "127.0.0.1", ok));
    await writeFile(
      join(root, ".npmrc"),
      "registry=http://127.0.0.1:" + registry.address().port + "/\n",
    );
    // Exercise the exact ADK peer on release day in this temporary project.
    await writeFile(
      join(root, "deno.json"),
      JSON.stringify({
        minimumDependencyAge: { age: "P1D", exclude: ["npm:@google/adk"] },
      }),
    );
    spec = metadata.version;
  } else await writeFile(join(root, "package.tgz"), tgz);
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      name: "gnani-consumer",
      version: "1.0.0",
      private: true,
      type: "module",
      dependencies: { "gnani-adk": spec, "@google/adk": adkVersion },
    }),
  );
  await copyFile(
    new URL("./consumer.mjs", import.meta.url),
    join(root, "consumer.mjs"),
  );
  const types =
    'import {Gnani,Prisma,Timbre} from "gnani-adk"; import {LlmAgent} from "@google/adk"; new LlmAgent({name:"typed",model:new Gnani()}); const check = (p:Prisma,t:Timbre) => [p.transcribe(new Blob(),{model:"prisma-v3.0"}),t.synthesize("hi",{model:"timbre-v3.0"})];';
  await writeFile(join(root, "consumer.mts"), types);
  await writeFile(join(root, "consumer.cts"), types);
  const env = { ...process.env };
  delete env.GNANI_API_KEY;
  const install = {
    npm: ["install", "--no-audit", "--no-fund"],
    yarn: [
      "install",
      "--registry",
      "https://registry.npmjs.org",
      "--non-interactive",
    ],
    pnpm: ["install", "--ignore-scripts"],
    bun: ["install"],
    deno: ["install", "--node-modules-dir=auto"],
  };
  await run(manager, install[manager], env);
  await run(
    process.execPath,
    [
      fileURLToPath(
        new URL("../../node_modules/typescript/bin/tsc", import.meta.url),
      ),
      "--noEmit",
      "--strict",
      "--skipLibCheck",
      "--target",
      "es2022",
      "--module",
      "nodenext",
      "consumer.mts",
      "consumer.cts",
    ],
    env,
  );
  if (manager === "deno") {
    // ADK/OTel inspect environment and operating-system metadata on import.
    const scoped = Object.fromEntries(
      ["PATH", "HOME", "DENO_DIR", "TMPDIR", "GNANI_API_KEY"]
        .filter((k) => process.env[k])
        .map((k) => [k, process.env[k]]),
    );
    await run(
      "deno",
      [
        "run",
        "--node-modules-dir=manual",
        "--allow-env",
        "--allow-sys",
        "--allow-read=" + root,
        "--allow-net=api.vachana.ai",
        "consumer.mjs",
        ...flags,
      ],
      scoped,
    );
  } else {
    const runtime = manager === "bun" ? "bun" : "node";
    await run(runtime, ["consumer.mjs", ...flags]);
    if (runtime === "node")
      await run(
        "node",
        [
          "-e",
          'const {Gnani}=require("gnani-adk");if(new Gnani().model!=="evon-v3.5")process.exit(1);',
        ],
        env,
      );
  }
} finally {
  registry?.close();
  await rm(root, { recursive: true, force: true });
}
