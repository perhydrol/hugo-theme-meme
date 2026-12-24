// Fetch npm packages into tests/.cache for local browser fixtures (CDN-free tests).

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { repoRoot } from "./site.mjs";

export async function ensurePackage(name, version) {
    const cacheRoot = path.join(repoRoot, "tests", ".cache", "packages");
    const dir = path.join(cacheRoot, `${name}-${version}`);
    const packageDir = path.join(dir, "package");
    if (fs.existsSync(packageDir)) return packageDir;

    fs.mkdirSync(dir, { recursive: true });
    const metadataResponse = await fetch(
        `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`,
    );
    if (!metadataResponse.ok) {
        throw new Error(`npm metadata request failed: ${metadataResponse.status} ${name}@${version}`);
    }
    const metadata = await metadataResponse.json();
    const tarballResponse = await fetch(metadata.dist.tarball);
    if (!tarballResponse.ok) {
        throw new Error(`npm tarball request failed: ${tarballResponse.status} ${name}@${version}`);
    }
    const tarball = path.join(dir, "package.tgz");
    fs.writeFileSync(tarball, Buffer.from(await tarballResponse.arrayBuffer()));
    const result = spawnSync("tar", ["-xzf", tarball, "-C", dir], { encoding: "utf8" });
    if (result.status !== 0) {
        throw new Error(`Could not extract ${name}@${version}: ${result.stderr}`);
    }
    fs.rmSync(tarball, { force: true });
    return packageDir;
}
