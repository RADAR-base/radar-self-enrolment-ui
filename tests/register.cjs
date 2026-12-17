// Lets `node --test` load the app's TypeScript: compiles .ts/.tsx on require and resolves "@/".
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')

const root = path.join(__dirname, '..')
const stubs = new Map()

const resolve = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
  return resolve.call(this, request.startsWith('@/') ? path.join(root, request.slice(2)) : request, ...rest)
}

const load = Module._load
Module._load = function (request, ...rest) {
  return stubs.has(request) ? stubs.get(request) : load.call(this, request, ...rest)
}

for (const extension of ['.ts', '.tsx']) {
  Module._extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    })
    module._compile(outputText, filename)
  }
}

/** Replaces a module, named exactly as the app imports it. Call before loading the code under test. */
exports.stub = (request, exported) => stubs.set(request, { __esModule: true, ...exported })
