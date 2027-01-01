import React from 'react'
import { FiGithub, FiUsers, FiServer, FiMapPin } from 'react-icons/fi'
import { featuredProjects } from '../data/projects'
import { personalProjects } from '../config/site'
import './SuccessStories.css'

// Personal software and infrastructure project showcase
const projectShowcase = {
  name: personalProjects.name,
  tagline: 'Independent development and hands-on engineering',
  description: personalProjects.description,
  areas: [
    'Software Development',
    'DevOps & Automation',
    'Cloud Infrastructure',
    'CI/CD',
    'Infrastructure as Code',
    'Monitoring & Observability',
    'IT Operations',
    'Business Management Tools',
  ],
  github: personalProjects.github,
}

const products = featuredProjects.filter((project) => project.highlights)

export default function SuccessStories() {
  return (
    <section className="success-stories" id="success-stories">
      <div className="container">
        <h2 className="section-title">Project Highlights</h2>
        <p className="section-subtitle">
          Technical highlights, experiments and milestones from my personal projects.
        </p>

        {/* Personal project spotlight */}
        <article className="vy-spotlight">
          <div className="vy-spotlight-main">
            <h3 className="vy-name">{projectShowcase.name}</h3>
            <p className="vy-tagline">{projectShowcase.tagline}</p>
            <p className="vy-description">{projectShowcase.description}</p>
            <div className="vy-links">
              <a
                className="vy-link-btn"
                href={projectShowcase.github}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FiGithub size={16} aria-hidden="true" /> Browse personal projects on GitHub
              </a>
            </div>
          </div>
          <div className="vy-areas" aria-label="Personal project areas">
            {projectShowcase.areas.map((area) => (
              <span className="vy-area-chip" key={area}>
                {area}
              </span>
            ))}
          </div>
        </article>

        {/* Product Stories */}
        <div className="product-showcase">
          {products.map((product) => (
            <article className="product-card" key={product.id}>
              <header className="product-header">
                <span className="product-icon" aria-hidden="true">
                  {product.id === 'hrms' ? <FiUsers size={22} /> : <FiServer size={22} />}
                </span>
                <div>
                  <h3 className="product-name">{product.title}</h3>
                  <p className="product-repo">
                    <FiMapPin size={13} aria-hidden="true" /> {product.privateRepo ? 'Private repository' : product.repo}
                  </p>
                </div>
                <span
                  className={`product-status ${product.statusKind === 'live' ? 'status-live' : ''}`}
                >
                  {product.status}
                </span>
              </header>

              <p className="product-description">{product.description}</p>

              <ul className="product-highlights">
                {product.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>

              <div className="product-tags" aria-label="Tech stack">
                {product.tech.map((tag) => (
                  <span className="product-tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>

              {!product.privateRepo && (
                <a
                  className="product-link"
                  href={product.github}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FiGithub size={15} aria-hidden="true" /> View on GitHub
                </a>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
