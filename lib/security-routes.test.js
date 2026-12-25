// Integration tests use real HTTP, not the global fetch mock.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import http from 'node:http'
import { mkdtemp, copyFile, symlink, rm } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function request(port, url, { method = 'GET', body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port, path: url, method,
      headers: { ...headers, ...(body ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      } : {}) },
    }, res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => resolve({
        status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }))
      res.on('error', reject)
    })
    req.setTimeout(5000, () => req.destroy(new Error('Request timed out')))
    req.on('error', reject)
    req.end(body)
  })
}

async function withServer(script, test, cwd = process.cwd()) {
  // Test processes intentionally do not inherit mail or CMS credentials.
  const child = spawn(process.execPath, Array.isArray(script) ? script : [path.join(cwd, script)], {
    cwd, env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: '0', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  const exited = once(child, 'exit')
  try {
    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server startup timed out: ' + output)), 15000)
      child.stdout.on('data', data => {
        output += data
        const match = output.match(/Server running at http:\/\/(?:localhost|0\.0\.0\.0):(\d+)\//)
        if (match) {
          clearTimeout(timer)
          resolve(Number(match[1]))
        }
      })
      child.stderr.on('data', data => { output += data })
      child.once('error', error => { clearTimeout(timer); reject(error) })
      child.once('exit', () => { clearTimeout(timer); reject(new Error('Server exited: ' + output)) })
    })
    await test(port)
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill()
    await exited
  }
}

describe('standalone HTTP security', () => {
  for (const script of ['dev-server.js', 'prod-server.js']) {
    it(`${script} limits API and public requests before handlers, including spoofed forwarding headers`, async () => {
      await withServer(script, async port => {
        expect((await request(port, '/api/owner-documents')).status).toBe(404)

        for (let n = 0; n < 5; n++) {
          const response = await request(port, '/api/send-email', {
            method: 'POST', body: '{}', headers: { 'X-Forwarded-For': `198.51.100.${n + 1}` },
          })
          expect(response.status).toBe(400)
        }
        const denied = await request(port, '/api/send-email', {
          method: 'POST', body: '{}', headers: { 'X-Forwarded-For': '203.0.113.9' },
        })
        expect(denied.status).toBe(429)
        expect(Number(denied.headers['retry-after'])).toBeGreaterThan(0)

        // Seven API requests have already reached the server-wide API limiter.
        for (let n = 0; n < 53; n++) expect((await request(port, '/api/resources')).status).toBe(200)
        expect((await request(port, '/api/resources')).status).toBe(429)

        // The server-wide limiter has counted 61 requests so far.
        // The revoked document path must never return a PDF.
        for (let n = 0; n < 239; n++) {
          expect((await request(port, '/Yash_Kumar_Dubey_Resume.pdf')).status).toBe(410)
        }
        const blocked = await request(port, '/Yash_Kumar_Dubey_Resume.pdf')
        expect(blocked.status).toBe(429)
        expect(blocked.headers['content-type']).toContain('application/json')
      })
    }, 30000)
  }

  it('returns only a generic plain-text error when Vite page rendering fails', async () => {
    // Run a copy of the entrypoint with no index.html to force the error
    // path without changing the real website or simulating an exploit.
    const dir = await mkdtemp(path.join(process.cwd(), '.security-test-'))
    try {
      await copyFile('dev-server.js', path.join(dir, 'dev-server.js'))
      await symlink(path.resolve('api'), path.join(dir, 'api'), 'dir')
      await withServer('dev-server.js', async port => {
        const response = await request(port, '/')
        expect(response.status).toBe(500)
        expect(response.headers['content-type']).toContain('text/plain')
        expect(response.body).toBe('Internal server error.')
      }, dir)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }, 30000)

  it('limits the student router, serves legitimate resources and rejects path components', async () => {
    // Import the real ESM router in Node, not the browser-transformed
    // import.meta.url provided by the jsdom test environment.
    await withServer(['--input-type=module', '--eval', `
      import express from 'express'
      import router from './api/student-routes.js'
      const app = express()
      app.use(router)
      const server = app.listen(0, '127.0.0.1', () => {
        console.log('Server running at http://localhost:' + server.address().port + '/')
      })
    `], async port => {
      const pdf = await request(port, '/download/linux-essentials.pdf', { method: 'HEAD' })
      expect(pdf.status).toBe(200)
      expect(pdf.headers['content-disposition']).toContain('attachment')
      for (const filename of ['..%2foutside.pdf', '..%5coutside.pdf', '%2eenv']) {
        expect((await request(port, '/download/' + filename)).status).toBe(403)
      }
      for (let i = 0; i < 56; i++) {
        expect((await request(port, '/student-resources')).status).toBe(200)
      }
      const blocked = await request(port, '/download/linux-essentials.pdf')
      expect(blocked.status).toBe(429)
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
    })
  }, 15000)
})
