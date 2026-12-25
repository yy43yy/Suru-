import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, extname } from "node:path";
import ts from "typescript";

const appRoot = fileURLToPath(new URL("../../", import.meta.url));

// Execute the real handlers and local helpers with a fake database boundary.
// Unrecognized imports fail closed so these tests cannot connect to Neon.
export function loadHandler(relativePath, sql, { createResponse } = {}) {
  const cache = new Map();

  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const loadedModule = { exports: {} };
    cache.set(filename, loadedModule);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });

    function localRequire(specifier) {
      if (specifier === "@neondatabase/serverless") return { neon: () => sql };
      if (specifier === "next/server") return { connection: async () => {} };
      if (specifier === "openai" && typeof createResponse === "function") {
        return { __esModule: true, default: class MockOpenAI {
          constructor() { this.responses = { create: createResponse }; }
        } };
      }
      if (specifier.startsWith("@/") || specifier.startsWith(".")) {
        const target = specifier.startsWith("@/")
          ? resolve(appRoot, specifier.slice(2))
          : resolve(dirname(filename), specifier);
        return load(extname(target) ? target : `${target}.ts`);
      }
      throw new Error(`Unexpected dependency in isolated handler test: ${specifier}`);
    }

    new Function("exports", "require", "module", outputText)(loadedModule.exports, localRequire, loadedModule);
    return loadedModule.exports;
  }

  return load(resolve(appRoot, relativePath));
}

