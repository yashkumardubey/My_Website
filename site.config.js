/**
 * site.config.js — Single source of truth for the site's identity.
 * ---------------------------------------------------------------------------
 * Every consumer reads from here:
 *   - src/config/site.js         React app (UI copy, links, SEO component)
 *   - scripts/generate-seo.js    sitemap.xml + robots.txt (build time)
 *   - scripts/apply-identity.js  rewrites index.html + manifest.webmanifest
 *   - scripts/check-identity.js  audits for leftover identity strings
 *   - api/*.js                   transactional email templates
 *
 * This site is Yash Kumar Dubey's personal professional portfolio.
 * VY-Groups is a GitHub namespace for personal projects, not an employer or
 * company identity. Sync identity changes with scripts/apply-identity.js.
 * ---------------------------------------------------------------------------
 */

export const site = {
  name: 'Yash Kumar Dubey Portfolio',
  shortName: 'Yash Kumar Dubey',
  title: 'Yash Kumar Dubey - DevOps Engineer & Cloud Architect',
  url: 'https://yashkumardubey.dev',
  repo: 'https://github.com/yashkumardubey/My_Website',
  description:
    'DevOps Engineer & Cloud Architect specializing in AWS, Kubernetes, CI/CD pipelines, Linux automation, and scalable cloud infrastructure. Professional experience in cloud infrastructure and automation.',
  shortDescription:
    'DevOps Engineer & Cloud Architect specializing in AWS, Kubernetes, CI/CD pipelines, Linux automation, and scalable cloud infrastructure.',
  manifestDescription:
    'Portfolio of Yash Kumar Dubey - DevOps Engineer & Cloud Architect specializing in AWS, Kubernetes, and CI/CD pipelines.',
  keywords:
    'DevOps, AWS, Kubernetes, CI/CD, Linux, Cloud Architect, Infrastructure as Code, Terraform, Docker, Jenkins, GitLab CI, Monitoring, Observability',
  ogImageAlt: 'Yash Kumar Dubey - DevOps Engineer',
};

export const owner = {
  name: 'Yash Kumar Dubey',
  firstName: 'Yash',
  role: 'DevOps Engineer & Cloud Architect',
  location: 'New Delhi, India',
  email: 'ydubey020@gmail.com',
  photo: '/pic-800.webp',
  photoSmall: '/pic-400.webp',
  resume: '/#owner-documents',
  worksFor: 'Speed Sign Technologies Pvt. Ltd.',
  bio: 'DevOps Engineer & Cloud Architect with 3+ years of experience designing and implementing scalable cloud infrastructure, automating CI/CD pipelines, and optimizing Linux environments.',
  knowsAbout: [
    'Amazon Web Services (AWS)',
    'Kubernetes',
    'Docker',
    'CI/CD',
    'Linux Administration',
    'Infrastructure as Code',
    'Terraform',
    'Monitoring & Observability',
    'GitLab CI',
    'Jenkins',
    'Prometheus',
    'Grafana',
    'Ansible',
    'Python',
    'Bash Scripting',
  ],
};

export const socials = {
  github: 'https://github.com/yashkumardubey',
  linkedin: 'https://www.linkedin.com/in/yash-kumar-dubey-4b4926253',
};

export const personalProjects = {
  name: 'Personal Projects',
  github: 'https://github.com/VY-Groups',
  description:
    'My independent software, cloud infrastructure, automation and AI-driven projects, developed for hands-on engineering and experimentation.',
};

export const colors = {
  brand: '#0071e3',
  accent: '#00d4ff',
  themeLight: '#0071e3',
  themeDark: '#0a0e27',
  background: '#0a0e27',
};

export default { site, owner, socials, personalProjects, colors };
