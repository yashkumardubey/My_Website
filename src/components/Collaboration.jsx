import React, { useState } from 'react'
import { FiSend, FiCheckCircle, FiCpu, FiServer, FiCode, FiSmartphone, FiBookOpen, FiBriefcase, FiTool, FiUsers, FiMail, FiLinkedin } from 'react-icons/fi'
import { SiPython } from 'react-icons/si'
import CountUp from './CountUp'
import { getExperience } from '../utils/experience'
import { owner, socials, personalProjects } from '../config/site'
import './Collaboration.css'

export default function Collaboration() {
  const experience = getExperience()
  const [formData, setFormData] = useState({
    companyName: '',
    name: '',
    email: '',
    requestType: 'collaboration',
    briefDetail: '',
    services: [],
    preferredTech: [],
    budget: ''
  })
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [expandedCategories, setExpandedCategories] = useState([])
  const [expandedTechCategories, setExpandedTechCategories] = useState([])

  const serviceCategories = {
    devops: {
      title: 'DevOps & Automation',
      icon: <FiCpu />,
      services: [
        { id: 'cicd', label: 'CI/CD Pipeline Design & Implementation' },
        { id: 'devops', label: 'DevOps Engineering & Automation' },
        { id: 'monitoring', label: 'Monitoring & Observability Setup' },
        { id: 'security', label: 'DevSecOps & Security Implementation' },
        { id: 'docker', label: 'Docker' },
        { id: 'kubernetes', label: 'Kubernetes' }
      ]
    },
    infrastructure: {
      title: 'Infrastructure & Configuration',
      icon: <FiServer />,
      services: [
        { id: 'aws', label: 'AWS' },
        { id: 'azure', label: 'Azure' },
        { id: 'gcp', label: 'Google Cloud' },
        { id: 'terraform', label: 'Terraform' },
        { id: 'ansible', label: 'Ansible' },
        { id: 'cloud-architecture', label: 'Cloud Architecture & Design' },
        { id: 'linux-config', label: 'Linux Server Configuration' },
        { id: 'database-config', label: 'Database Setup & Optimization' },
        { id: 'migration', label: 'Cloud Migration & Optimization' },
        { id: 'backup', label: 'Backup & Disaster Recovery' }
      ]
    },
    webDevelopment: {
      title: 'Web Application Development',
      icon: <FiCode />,
      services: [
        { id: 'web-fullstack', label: 'Full-Stack Web Development' },
        { id: 'web-frontend', label: 'Frontend Development (React, Vue, Angular)' },
        { id: 'web-backend', label: 'Backend Development (Node.js, Django, Flask)' },
        { id: 'web-api', label: 'API Design & Development' },
        { id: 'web-performance', label: 'Web Performance Optimization' }
      ]
    },
    pythonDevelopment: {
      title: 'Python Development',
      icon: <SiPython />,
      services: [
        { id: 'python-automation', label: 'Python Automation & Scripting' },
        { id: 'python-data', label: 'Data Analysis & Machine Learning' },
        { id: 'python-web', label: 'Python Web Frameworks (Django, Flask, FastAPI)' },
        { id: 'python-devops', label: 'Python DevOps Tools' }
      ]
    },
    mobileDevelopment: {
      title: 'Mobile Development',
      icon: <FiSmartphone />,
      services: [
        { id: 'mobile-react-native', label: 'React Native Development' },
        { id: 'mobile-flutter', label: 'Flutter Development' },
        { id: 'mobile-native', label: 'Native iOS/Android Development' }
      ]
    },
    consulting: {
      title: 'Consulting & Training',
      icon: <FiBookOpen />,
      services: [
        { id: 'performance', label: 'Performance Tuning & Optimization' },
        { id: 'consultation', label: 'Technical Consultation' },
        { id: 'training', label: 'Team Training & Knowledge Transfer' },
        { id: 'architecture-review', label: 'Architecture Review & Best Practices' }
      ]
    }
  }

  const techStackCategories = {
    languages: {
      title: 'Programming Languages',
      items: [
        { id: 'javascript', label: 'JavaScript/TypeScript' },
        { id: 'python', label: 'Python' },
        { id: 'java', label: 'Java' },
        { id: 'go', label: 'Go' },
        { id: 'rust', label: 'Rust' },
        { id: 'php', label: 'PHP' },
        { id: 'ruby', label: 'Ruby' },
        { id: 'csharp', label: 'C#/.NET' }
      ]
    },
    frontend: {
      title: 'Frontend Frameworks',
      items: [
        { id: 'react', label: 'React' },
        { id: 'vue', label: 'Vue.js' },
        { id: 'angular', label: 'Angular' },
        { id: 'svelte', label: 'Svelte' },
        { id: 'next', label: 'Next.js' }
      ]
    },
    backend: {
      title: 'Backend Frameworks',
      items: [
        { id: 'node', label: 'Node.js/Express' },
        { id: 'django', label: 'Django' },
        { id: 'flask', label: 'Flask' },
        { id: 'fastapi', label: 'FastAPI' },
        { id: 'spring', label: 'Spring Boot' },
        { id: 'dotnet', label: '.NET Core' }
      ]
    },
    databases: {
      title: 'Databases',
      items: [
        { id: 'postgresql', label: 'PostgreSQL' },
        { id: 'mysql', label: 'MySQL' },
        { id: 'mongodb', label: 'MongoDB' },
        { id: 'redis', label: 'Redis' },
        { id: 'elasticsearch', label: 'Elasticsearch' }
      ]
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const toggleCategory = (categoryKey) => {
    setExpandedCategories(prev => 
      prev.includes(categoryKey)
        ? prev.filter(key => key !== categoryKey)
        : [...prev, categoryKey]
    )
  }

  const toggleTechCategory = (categoryKey) => {
    setExpandedTechCategories(prev => 
      prev.includes(categoryKey)
        ? prev.filter(key => key !== categoryKey)
        : [...prev, categoryKey]
    )
  }

  const handleServiceChange = (serviceId) => {
    setFormData(prev => ({
      ...prev,
      services: prev.services.includes(serviceId)
        ? prev.services.filter(id => id !== serviceId)
        : [...prev.services, serviceId]
    }))
  }

  const handleTechChange = (techId) => {
    setFormData(prev => ({
      ...prev,
      preferredTech: prev.preferredTech.includes(techId)
        ? prev.preferredTech.filter(id => id !== techId)
        : [...prev.preferredTech, techId]
    }))
  }

  const getAllServices = () => {
    return Object.values(serviceCategories).flatMap(category => category.services)
  }

  const getSelectedServicesCount = (categoryKey) => {
    const categoryServices = serviceCategories[categoryKey].services.map(s => s.id)
    return formData.services.filter(id => categoryServices.includes(id)).length
  }

  const getSelectedTechCount = (categoryKey) => {
    const categoryTech = techStackCategories[categoryKey].items.map(t => t.id)
    return formData.preferredTech.filter(id => categoryTech.includes(id)).length
  }

  const buildMailtoLink = () => {
    const subject = `Collaboration Request - ${formData.companyName || 'Company'} (${formData.requestType})`
    const allServices = getAllServices()
    const allTech = Object.values(techStackCategories).flatMap(category => category.items)
    
    const servicesText = formData.services.length
      ? formData.services.map(id => allServices.find(s => s.id === id)?.label || id).join(', ')
      : 'N/A'
    const techText = formData.preferredTech.length
      ? formData.preferredTech.map(id => allTech.find(t => t.id === id)?.label || id).join(', ')
      : 'N/A'

    const body = [
      `Company Name: ${formData.companyName}`,
      `Name: ${formData.name}`,
      `Email: ${formData.email}`,
      `Request Type: ${formData.requestType}`,
      `Services Interested In: ${servicesText}`,
      `Preferred Technologies: ${techText}`,
      `Budget Range: ${formData.budget || 'N/A'}`,
      '',
      'Brief Details:',
      formData.briefDetail
    ].join('\n')

    return `mailto:${owner.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (formData.services.length === 0) {
      alert('Please select at least one service')
      return
    }

    setLoading(true)

    try {
      const requestPayload = {
        type: 'collaboration',
        companyName: formData.companyName,
        name: formData.name,
        email: formData.email,
        requestType: formData.requestType,
        briefDetail: formData.briefDetail,
        services: formData.services,
        preferredTech: formData.preferredTech,
        budget: formData.budget
      }

      console.log('Sending collaboration request:', requestPayload)

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 15000)

      const response = await fetch('/api/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestPayload),
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      const responseData = await response.json()
      console.log('Response:', responseData)

      if (response.ok) {
        setSubmitted(true)
        setFormData({
          companyName: '',
          name: '',
          email: '',
          requestType: 'collaboration',
          briefDetail: '',
          services: [],
          preferredTech: [],
          budget: ''
        })
        setTimeout(() => setSubmitted(false), 3000)
      } else {
        const details = Array.isArray(responseData?.details) ? responseData.details : [];
        const errorMsg = [responseData?.error || 'Failed to send collaboration request', ...details].join('\n');
        throw new Error(errorMsg);
      }
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'Request timed out. Opening your email client instead.'
        : `Error: ${error.message}. Opening your email client instead.`;
      console.error('Error sending collaboration request:', error);
      console.error('API response:', error);
      alert(message);
      window.location.href = buildMailtoLink();
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="collaboration" id="collaboration">
      <div className="container">
        <span className="collab-badge">Open for Opportunities</span>
        <h2 className="section-title">Let's Collaborate</h2>
        <p className="section-subtitle">Have a project, issue to solve, or want to collaborate? I'm here to help!</p>

        <div className="collaboration-notice" role="status" aria-live="polite">
          <span className="notice-dot" aria-hidden="true"></span>
          <div className="notice-text">
            <strong>Available for new projects</strong> — explore my{' '}
            <a href={personalProjects.github} target="_blank" rel="noopener noreferrer">
              personal project repositories
            </a>
          </div>
        </div>

        <div className="collab-bento">
          {/* How it works — connected timeline band */}
          <div className="bento-timeline">
            <div className="timeline-step">
              <span className="step-node" aria-hidden="true">01</span>
              <div className="step-copy">
                <h3>Share the brief</h3>
                <p>Tell me about the project, your stack, or the issue you're stuck on.</p>
              </div>
            </div>
            <div className="timeline-step">
              <span className="step-node" aria-hidden="true">02</span>
              <div className="step-copy">
                <h3>Scope &amp; reply</h3>
                <p>I respond within 24 hours with questions, an approach, and a rough timeline.</p>
              </div>
            </div>
            <div className="timeline-step">
              <span className="step-node" aria-hidden="true">03</span>
              <div className="step-copy">
                <h3>Kick off &amp; ship</h3>
                <p>We align on scope and get to work — infrastructure, pipelines, or fixes.</p>
              </div>
            </div>
          </div>

          {/* Bento tiles */}
          <article className="bento-tile bento-featured">
            <span className="tile-chip">Most requested</span>
            <div className="tile-icon" aria-hidden="true"><FiBriefcase size={24} /></div>
            <h3>New Projects</h3>
            <p>Looking to build or scale your infrastructure? I can help you design and implement scalable solutions.</p>
            <div className="tile-tags" aria-hidden="true">
              <span>Kubernetes</span>
              <span>Terraform</span>
              <span>AWS</span>
              <span>CI/CD</span>
            </div>
            <span className="tile-watermark" aria-hidden="true"><FiBriefcase size={150} /></span>
          </article>

          <article className="bento-tile bento-issues">
            <div className="tile-icon" aria-hidden="true"><FiTool size={24} /></div>
            <h3>Issue Resolution</h3>
            <p>Facing DevOps or infrastructure challenges? Share the details and I'll help you find the right solution.</p>
            <div className="tile-tags" aria-hidden="true">
              <span>Pipelines</span>
              <span>Clusters</span>
              <span>Cloud</span>
            </div>
            <span className="tile-watermark" aria-hidden="true"><FiTool size={120} /></span>
          </article>

          <article className="bento-tile bento-partner">
            <div className="tile-icon" aria-hidden="true"><FiUsers size={24} /></div>
            <h3>Partnership</h3>
            <p>Interested in long-term collaboration? Let's discuss how we can work together to achieve your goals.</p>
            <div className="tile-tags" aria-hidden="true">
              <span>Retainers</span>
              <span>Open source</span>
              <span>Personal projects</span>
            </div>
            <span className="tile-watermark" aria-hidden="true"><FiUsers size={120} /></span>
          </article>

          <div className="bento-stats" aria-label="Key highlights">
            <div className="collab-stat">
              <strong><CountUp value={experience.label} /></strong>
              <span>Years Experience</span>
            </div>
            <div className="collab-stat">
              <strong><CountUp value="99.99%" /></strong>
              <span>Uptime Delivered</span>
            </div>
            <div className="collab-stat">
              <strong><CountUp value="10+" /></strong>
              <span>Projects Shipped</span>
            </div>
          </div>

          <div className="bento-quick">
            <a className="collab-quick-link" href={`mailto:${owner.email}`}>
              <FiMail size={16} aria-hidden="true" /> Email me
            </a>
            <a
              className="collab-quick-link"
              href={socials.linkedin}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FiLinkedin size={16} aria-hidden="true" /> LinkedIn
            </a>
          </div>

          <div className="bento-services" aria-label="Service areas">
            <h3>What I can help with</h3>
            <div className="service-tags">
              {Object.values(serviceCategories).map((category) => (
                <span key={category.title}>{category.title}</span>
              ))}
            </div>
          </div>

          <form className="collaboration-form" onSubmit={handleSubmit}>
            <div className="form-top">
              <span className="form-top-icon" aria-hidden="true"><FiSend size={18} /></span>
              <div className="form-top-text">
                <h3>Tell me about your project</h3>
                <p>All fields required unless marked optional</p>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group full">
                <label htmlFor="requestType">What brings you here?</label>
                <select
                  id="requestType"
                  name="requestType"
                  value={formData.requestType}
                  onChange={handleChange}
                  required
                >
                  <option value="collaboration">Looking for Collaboration</option>
                  <option value="project">New Project Opportunity</option>
                  <option value="issue">Need Help with an Issue</option>
                  <option value="consultation">Technical Consultation</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="companyName">Company Name</label>
                <input
                  type="text"
                  id="companyName"
                  name="companyName"
                  placeholder="Your Company Name"
                  value={formData.companyName}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="name">Your Name</label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  placeholder="Your Full Name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group full">
                <label htmlFor="email">Email Address</label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  placeholder="your.email@company.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group full">
                <label htmlFor="briefDetail">Brief Details</label>
                <textarea
                  id="briefDetail"
                  name="briefDetail"
                  placeholder="Describe your project, issue, or collaboration idea in detail..."
                  rows="4"
                  value={formData.briefDetail}
                  onChange={handleChange}
                  required
                ></textarea>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group full">
                <label>
                  What services are you interested in?
                  {formData.services.length > 0 && (
                    <span className="selection-count"> ({formData.services.length} selected)</span>
                  )}
                </label>
                <div className="accordion-categories">
                  {Object.entries(serviceCategories).map(([key, category]) => {
                    const isExpanded = expandedCategories.includes(key)
                    const selectedCount = getSelectedServicesCount(key)
                    
                    return (
                      <div key={key} className={`category-accordion ${isExpanded ? 'expanded' : ''}`}>
                        <button
                          type="button"
                          className="category-header"
                          onClick={() => toggleCategory(key)}
                        >
                          <span className="category-icon" aria-hidden="true">{category.icon}</span>
                          <span className="category-title">{category.title}</span>
                          {selectedCount > 0 && (
                            <span className="category-badge">{selectedCount}</span>
                          )}
                          <span className="expand-icon">{isExpanded ? '−' : '+'}</span>
                        </button>
                        
                        {isExpanded && (
                          <div className="category-services">
                            {category.services.map(service => (
                              <label key={service.id} className="service-checkbox">
                                <input
                                  type="checkbox"
                                  checked={formData.services.includes(service.id)}
                                  onChange={() => handleServiceChange(service.id)}
                                />
                                <span>{service.label}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group full">
                <label>
                  Preferred Technologies/Languages (Optional)
                  {formData.preferredTech.length > 0 && (
                    <span className="selection-count"> ({formData.preferredTech.length} selected)</span>
                  )}
                </label>
                <div className="accordion-categories">
                  {Object.entries(techStackCategories).map(([key, category]) => {
                    const isExpanded = expandedTechCategories.includes(key)
                    const selectedCount = getSelectedTechCount(key)
                    
                    return (
                      <div key={key} className={`category-accordion ${isExpanded ? 'expanded' : ''}`}>
                        <button
                          type="button"
                          className="category-header"
                          onClick={() => toggleTechCategory(key)}
                        >
                          <span className="category-title">{category.title}</span>
                          {selectedCount > 0 && (
                            <span className="category-badge">{selectedCount}</span>
                          )}
                          <span className="expand-icon">{isExpanded ? '−' : '+'}</span>
                        </button>
                        
                        {isExpanded && (
                          <div className="category-services">
                            {category.items.map(tech => (
                              <label key={tech.id} className="service-checkbox">
                                <input
                                  type="checkbox"
                                  checked={formData.preferredTech.includes(tech.id)}
                                  onChange={() => handleTechChange(tech.id)}
                                />
                                <span>{tech.label}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group full">
                <label htmlFor="budget">Budget Range (Optional)</label>
                <input
                  type="text"
                  id="budget"
                  name="budget"
                  placeholder="e.g., $10,000 - $50,000"
                  value={formData.budget}
                  onChange={handleChange}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-submit btn-shine" disabled={loading}>
              {loading ? (
                'Sending...'
              ) : submitted ? (
                <>
                  <FiCheckCircle size={18} />
                  Request Sent Successfully!
                </>
              ) : (
                <>
                  <FiSend size={18} />
                  Send Collaboration Request
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
