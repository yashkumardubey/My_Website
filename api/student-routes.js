// Student Resources API Routes
// Optional Express router for standalone hosting.

import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { studentMaterials } from './data/materials.js';
import { successStories } from './data/stories.js';

const router = express.Router();
const resourcesRoot = fileURLToPath(new URL('../public/downloads/resources/', import.meta.url));

// Protect the router even when mounted by another Express application.
router.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
}));

// Get all student resources
router.get('/student-resources', (req, res) => {
  try {
    res.json(studentMaterials);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch resources' });
  }
});

// Get student resources by category
router.get('/student-resources/:category', (req, res) => {
  try {
    const category = req.params.category;
    if (category === 'all') {
      return res.json(studentMaterials);
    }
    const filtered = studentMaterials.filter(m => m.category === category);
    res.json(filtered);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch resources' });
  }
});

// Get all success stories
router.get('/success-stories', (req, res) => {
  try {
    res.json(successStories);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stories' });
  }
});

// Get single success story
router.get('/success-stories/:id', (req, res) => {
  try {
    const story = successStories.find(s => s.id === parseInt(req.params.id));
    if (!story) {
      return res.status(404).json({ error: 'Story not found' });
    }
    res.json(story);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch story' });
  }
});

// Download file endpoint
router.get('/download/:filename', (req, res) => {
  try {
    const filename = req.params.filename;
    // Only a single non-hidden filename is accepted; never a path.
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._ -]*$/.test(filename) ||
        path.basename(filename) !== filename) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    res.download(filename, { root: resourcesRoot, dotfiles: 'deny' }, (err) => {
      if (err) {
        if (!res.headersSent) {
          res.status(404).json({ error: 'File not found' });
        }
      }
    });
  } catch (error) {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Download failed' });
    }
  }
});

export default router;
