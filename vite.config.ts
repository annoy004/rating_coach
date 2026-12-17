import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Serves the serverless functions in /api during `npm run dev`, so the frontend and the backend start
 * together. In production Vercel runs the same files. Each file exports handlers named after HTTP
 * methods, e.g. `export async function POST(request: Request): Promise<Response>`.
 */
function apiFunctions(): Plugin {
  return {
    name: 'api-functions',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = req.url?.match(/^\/api\/([a-z0-9-]+)(?:\?.*)?$/)
        if (!match) return next()
        res.setHeader('Content-Type', 'application/json')
        try {
          const mod = await server.ssrLoadModule(`/api/${match[1]}.ts`).catch(() => null)
          if (!mod) {
            res.statusCode = 404
            return res.end(JSON.stringify({ error: 'Not found' }))
          }
          const handler = mod[req.method ?? 'GET'] as ((r: Request) => Response | Promise<Response>) | undefined
          if (!handler) {
            res.statusCode = 405
            return res.end(JSON.stringify({ error: 'Method not allowed' }))
          }

          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, {
            method: req.method,
            headers,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          })

          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          server.ssrFixStacktrace(e as Error)
          console.error(e)
          res.statusCode = 500
          res.end(JSON.stringify({ error: 'Internal error' }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Make server-only secrets from .env.local (GROQ_API_KEY, GEMINI_API_KEY, AI_MODEL) visible to /api
  // locally. Only VITE_-prefixed variables ever reach the browser bundle.
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['GROQ_API_KEY', 'GEMINI_API_KEY', 'AI_MODEL']) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }

  return {
    plugins: [react(), tailwindcss(), apiFunctions()],
  }
})
