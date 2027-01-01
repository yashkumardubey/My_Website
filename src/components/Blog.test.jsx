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

  it('lists the new recovery article first by publication date', async () => {
    render(<Blog />)
    const heading = await screen.findByRole('heading', { name: 'Green CI Is Not Enough: Testing Rollback, Restart Recovery, and Signed Releases' })
    expect(screen.getAllByRole('article')[0]).toContainElement(heading)
  })

  it('opens the release recovery article through its deep link', async () => {
    window.history.replaceState(null, '', '/#blog-reliable-releases-ci-rollback-recovery')
    render(<Blog />)
    expect(await screen.findByRole('heading', { name: 'Green CI Is Not Enough: Testing Rollback, Restart Recovery, and Signed Releases' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '3. Build a realistic acceptance matrix' })).toBeInTheDocument()
  })

  it.each(['constructor', '__proto__', 'toString', 'not-a-real-post'])(
    'rejects invalid post slug %s without invoking a dynamic method', async slug => {
      window.history.replaceState(null, '', '/#blog-' + slug)
      render(<Blog />)
      expect(await screen.findByRole('heading', { name: 'Post not found' })).toBeInTheDocument()
    }
  )
})
