import express from 'express';
import rateLimit from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { handleSendEmail } from './api/send-email-handler.js';
import handleOwnerDocuments from './api/owner-documents.js';
import { handleGetResources } from './api/resources-handler.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Bound expensive request handling before JSON parsing, rendering and file I/O.
// Keep Express's default trust proxy=false: arbitrary forwarded headers cannot
// select a new quota. A reverse proxy needs an explicitly trusted topology.
const rateLimitOptions = {
  windowMs: 60 * 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
};
app.use(rateLimit({ ...rateLimitOptions, limit: 300 }));
app.use('/api', rateLimit({ ...rateLimitOptions, limit: 60 }));
app.use('/api/send-email', rateLimit({
  ...rateLimitOptions,
  windowMs: 15 * 60 * 1000,
  limit: 5,
}));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes - MUST be before Vite middleware
app.post('/api/send-email', handleSendEmail);
app.all('/api/owner-documents', handleOwnerDocuments);
app.get('/Yash_Kumar_Dubey_Resume.pdf', (_req, res) => res.status(410).send('This document is no longer publicly available.'));

// Student resources (CMS-backed with static fallback)
app.get('/api/resources', handleGetResources);

// Initialize Vite in middleware mode and add after API routes
let vite;
async function setupVite() {
  vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'custom' // The Express fallback below owns HTML rendering.
  });
  
  // Use Vite middleware
  app.use(vite.middlewares);
  
  // SPA fallback - only for HTML requests
  app.use(async (req, res, next) => {
    // Do not reinterpret API or non-HTML requests as SPA navigation.
    if (req.path === '/api' || req.path.startsWith('/api/') ||
        !['GET', 'HEAD'].includes(req.method) || !req.accepts('html')) {
      return next();
    }
    
    try {
      const url = req.originalUrl;
      let template = fs.readFileSync(
        path.resolve(__dirname, 'index.html'),
        'utf-8'
      );
      
      template = await vite.transformIndexHtml(url, template);
      res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      console.error('Vite page rendering failed', e);
      res.status(500).type('text/plain').send('Internal server error.');
    }
  });
}

// Start server
async function start() {
  await setupVite();
  
  const port = process.env.PORT || 5173;
  const server = app.listen(port, () => {
    const boundPort = server.address().port;
    console.log(`\n✓ Server running at http://localhost:${boundPort}/`);
    console.log(`✓ API endpoint: http://localhost:${boundPort}/api/send-email`);
  });
}

start().catch(console.error);
