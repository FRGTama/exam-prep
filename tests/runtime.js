// In-process adapter for Node 22.13+. No external accounts, network or Worker needed.
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compileFunction } from 'node:vm'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)

// Run the actual TypeScript modules, resolving the app alias and injecting only
// platform boundaries. Never load code or file names from an uploaded document.
export function loader(mocks) {
  const cache = new Map()
  function load(id, from = root) {
    if (Object.hasOwn(mocks, id)) return mocks[id]
    if (!id.startsWith('@/') && !id.startsWith('.')) return require(id)
    const file = (id.startsWith('@/') ? resolve(root,id.slice(2)) : resolve(from,id)) + '.ts'
    if (cache.has(file)) return cache.get(file)
    const { outputText } = ts.transpileModule(readFileSync(file,'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    })
    const exports = {}
    cache.set(file, exports)
    compileFunction(outputText, ['exports', 'require'], { filename: file })(
      exports, dep => load(dep, dirname(file))
    )
    return exports
  }
  return load
}

function localDatabase(sqlite) {
  const path = resolve(root,'drizzle')
  for (const migration of readdirSync(path).filter(s => s.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(resolve(path,migration),'utf8'))
  }
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql)
      return {
        bind(...values) {
          return {
            async run() { return {meta: stmt.run(...values)} },
            async first() { return stmt.get(...values) ?? null },
            async all() { return {results: stmt.all(...values)} },
          }
        }
      }
    },
    async batch(statements) {
      sqlite.exec('BEGIN')
      try {
        const rows = []
        for (const s of statements) rows.push(await s.run())
        sqlite.exec('COMMIT')
        return rows
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
    }
  }
}

export function runtime(t) {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  t.after(() => sqlite.close())
  const blobs = new Map()
  const env = {
    DB: localDatabase(sqlite),
    BUCKET: {
      async put(key, data) { blobs.set(key, await new Response(data).arrayBuffer()) },
      async get(key) { return blobs.has(key) ? new Response(blobs.get(key)) : null },
      async delete(keys) { for (const key of [keys].flat()) blobs.delete(key) }
    }
  }
  // Each session gets a fresh module cache. Only the storage is shared.
  function session(userId) {
    const load = loader({
      'cloudflare:workers': { env },
      // Substitute only Vite's ?url wrapper, keeping the real PDF.js worker.
      'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url': { default: pathToFileURL(
        require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs')
      ).href },
      '@/app/chatgpt-auth': {
        async getChatGPTUser() {
          return userId ? {userId, displayName:userId, email:userId+'@example.test'} : null
        }
      }
    })
    const workspace = load('@/app/api/workspace/route')
    const files = load('@/app/api/files/route')
    const origin = 'https://study.example.test'
    const request = (path, method, body) => new Request(origin + path, {method,body,headers:{origin}})
    const upload = (path, init) => files.POST(request(path, 'POST', init.body))
    return {
      get: () => workspace.GET(),
      change: data => workspace.POST(request('/api/workspace','POST', JSON.stringify(data))),
      read: (id, page) => files.GET(request('/api/files?id='+id+(page===undefined?'':'&page='+page),'GET')),
      remove: id => files.DELETE(request('/api/files?id='+id,'DELETE')),
      async upload(file) {
        const realFetch = globalThis.fetch
        try {
          globalThis.fetch = upload
          return await load('@/lib/files').uploadFile(file)
        } finally {
          globalThis.fetch = realFetch
        }
      }
    }
  }
  return { session, blobs, env, sqlite }
}
