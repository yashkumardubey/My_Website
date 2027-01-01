import React, { useState, useMemo } from 'react'
import { FiGithub, FiExternalLink } from 'react-icons/fi'
import TechInfo from './TechInfo'
import { featuredProjects } from '../data/projects'
import './Projects.css'

const FILTERS = ['All', 'DevOps & Automation', 'Enterprise Apps', 'Web Apps']

export default function Projects() {
  const [selectedTech, setSelectedTech] = useState(null)
  const [activeFilter, setActiveFilter] = useState('All')

  const visibleProjects = useMemo(
    () =>
      activeFilter === 'All'
        ? featuredProjects
        : featuredProjects.filter((project) => project.category === activeFilter),
    [activeFilter]
  )

  return (
    <>
      <section className="projects" id="projects">
        <div className="container">
          <h2 className="section-title">Featured Personal Projects</h2>

          <div className="projects-filter">
            <div className="filter-tabs" role="group" aria-label="Filter projects by category">
              {FILTERS.map((filter) => (
                <button
                  key={filter}
                  className={`filter-tab${activeFilter === filter ? ' active' : ''}`}
                  aria-pressed={activeFilter === filter}
                  onClick={() => setActiveFilter(filter)}
                >
                  {filter}
                </button>
              ))}
            </div>
            <span className="filter-count" aria-live="polite">
              Showing {visibleProjects.length} {visibleProjects.length === 1 ? 'project' : 'projects'}
            </span>
          </div>

          <div className="projects-grid">
            {visibleProjects.map((project) => (
              <div key={project.id} className="project-card">
                <div className="project-header">
                  <h3>{project.title}</h3>
                  <span className={`project-status status-${project.statusKind}`}>
                    {project.status}
                  </span>
                </div>
                <p className="project-description">{project.description}</p>
                <div className="project-tech">
                  {project.tech.map((tech, i) => (
                    <button
                      key={i}
                      className="tech-badge"
                      onClick={() => setSelectedTech(tech)}
                      title="Click to learn more"
                    >
                      {tech}
                    </button>
                  ))}
                </div>
                <div className="project-links">
                  {project.privateRepo ? (
                    <span className="project-repo-note">Private GitHub repository</span>
                  ) : (
                    <a href={project.github} className="project-link" title="GitHub" aria-label={`View ${project.title} on GitHub`} target="_blank" rel="noopener noreferrer">
                      <FiGithub size={18} />
                    </a>
                  )}
                  {project.link && project.link !== project.github && (
                    <a href={project.link} className="project-link" title="View Project" aria-label={`Visit ${project.title}`} target="_blank" rel="noopener noreferrer">
                      <FiExternalLink size={18} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {selectedTech && <TechInfo tech={selectedTech} onClose={() => setSelectedTech(null)} />}
    </>
  )
}
