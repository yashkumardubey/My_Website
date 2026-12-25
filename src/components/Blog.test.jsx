import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Blog from './Blog'

vi.mock('./Analytics', () => ({ trackEvent: vi.fn() }))

afterEach(() => window.history.replaceState(null, '', '/'))

describe('blog loader validates URL hashes', () => {
  it('opens a real build-time MDX post through its deep link', async () => {
    window.history.replaceState(null, '', '/#blog-github-actions-cicd')
    render(<Blog />)
    expect(await screen.findByRole('heading', { name: 'Building a CI/CD Pipeline with GitHub Actions' })).toBeInTheDocument()
  })

  it.each(['constructor', '__proto__', 'toString', 'not-a-real-post'])(
    'rejects invalid post slug %s without invoking a dynamic method', async slug => {
      window.history.replaceState(null, '', '/#blog-' + slug)
      render(<Blog />)
      expect(await screen.findByRole('heading', { name: 'Post not found' })).toBeInTheDocument()
    }
  )
})
