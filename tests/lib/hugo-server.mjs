// Starts a temporary `hugo server` for incremental rebuild and watch tests.
import net from "node:net";
import { spawn } from "node:child_process";
import { findHugo } from "./site.mjs";

function freePort() {
    return new Promise((resolve, reject) => {
        const socket = net.createServer();
        socket.once("error", reject);
        socket.listen(0, "127.0.0.1", () => {
            const address = socket.address();
            const port = typeof address === "object" && address ? address.port : 0;
            socket.close(() => resolve(port));
        });
    });
}

function configArg(args, flag, fallback) {
    const index = args.indexOf(flag);
    return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
}

function sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function startHugoServer(site, { basePath = "/" } = {}) {
    const port = await freePort();
    const hugo = findHugo();
    const config = configArg(site.args, "--config", "hugo.toml");
    const environment = configArg(site.args, "--environment", "production");
    const baseURL = `http://127.0.0.1:${port}${basePath}`;
    const args = [
        "server",
        "--source",
        site.siteDir,
        "--config",
        config,
        "--baseURL",
        baseURL,
        "--environment",
        environment,
        "--bind",
        "127.0.0.1",
        "--port",
        String(port),
        "--logLevel",
        "warn",
    ];
    const child = spawn(hugo, args, {
        cwd: site.siteDir,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
        output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
        output += chunk.toString();
    });

    function urlFor(relativePath) {
        return new URL(relativePath.replace(/^\/+/, ""), baseURL).toString();
    }

    async function waitFor(relativePath, predicate = () => true, timeout = 60_000) {
        const deadline = Date.now() + timeout;
        let lastError = null;
        while (Date.now() < deadline) {
            if (child.exitCode !== null) {
                throw new Error(`hugo server exited (${child.exitCode}):\n${output}`);
            }
            try {
                const response = await fetch(urlFor(relativePath));
                if (response.ok) {
                    const text = await response.text();
                    if (predicate(text)) return text;
                } else {
                    lastError = new Error(`HTTP ${response.status} for ${relativePath}`);
                }
            } catch (error) {
                lastError = error;
            }
            await sleep(150);
        }
        throw new Error(
            `timed out waiting for ${urlFor(relativePath)}: ${lastError?.message ?? "predicate"}\n${output}`,
        );
    }

    async function close() {
        if (child.exitCode !== null) return;
        await new Promise((resolve) => {
            const timer = setTimeout(() => {
                child.kill();
                resolve();
            }, 5_000);
            child.once("exit", () => {
                clearTimeout(timer);
                resolve();
            });
            child.kill();
        });
    }

    await waitFor("", (text) => text.includes("<html"), 60_000);
    return {
        baseURL,
        args,
        output: () => output,
        urlFor,
        waitFor,
        close,
    };
}
