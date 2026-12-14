import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sourceRoot = fileURLToPath(new URL("../src", import.meta.url));
const modulesRoot = path.join(sourceRoot, "modules");
const expectedModules = [
    "identity-access",
    "patients",
    "scheduling",
    "clinical-care",
    "branches-resources",
    "billing",
    "notifications",
    "reporting",
];

async function collectJavaScriptFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map(async (entry) => {
        const fullPath = path.join(directory, entry.name);
        if (entry.isDirectory()) return collectJavaScriptFiles(fullPath);
        return entry.isFile() && entry.name.endsWith(".js") ? [fullPath] : [];
    }));
    return nested.flat();
}

describe("límites entre módulos", () => {
    it("mantiene el catálogo de dominios previsto", async () => {
        const actual = (await readdir(modulesRoot, { withFileTypes: true }))
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name)
            .sort();

        assert.deepEqual(actual, [...expectedModules].sort());
    });

    it("evita imports relativos directos entre módulos", async () => {
        const moduleFiles = await Promise.all(expectedModules.map(async (moduleName) => {
            const moduleRoot = path.join(modulesRoot, moduleName);
            return (await collectJavaScriptFiles(moduleRoot)).map((filePath) => ({ moduleName, filePath }));
        }));
        const violations = [];

        for (const { moduleName, filePath } of moduleFiles.flat()) {
            const source = await readFile(filePath, "utf8");
            const imports = source.matchAll(/(?:from\s*|import\s*\()\s*["']([^"']+)["']/g);

            for (const [, specifier] of imports) {
                if (!specifier.startsWith(".")) continue;
                const targetPath = path.resolve(path.dirname(filePath), specifier);
                const relativeTarget = path.relative(modulesRoot, targetPath);
                const targetModule = relativeTarget.split(path.sep)[0];

                if (expectedModules.includes(targetModule) && targetModule !== moduleName) {
                    violations.push(`${path.relative(sourceRoot, filePath)} -> ${specifier}`);
                }

                if (specifier.includes("config/prisma") && !filePath.includes(`${path.sep}infrastructure${path.sep}`)) {
                    violations.push(`${path.relative(sourceRoot, filePath)} importa Prisma fuera de infrastructure/`);
                }
            }
        }

        assert.deepEqual(violations, []);
    });
});
