import { site } from '../config/site'

// One record per independent project. PatchOps is another name for PatchMaster,
// not a separate product. Feature descriptions reflect repository scope;
// deployment or benchmark claims require independent supporting evidence.
export const featuredProjects = [
  {
    id: 'patchmaster',
    title: 'PatchMaster Enterprise (PatchOps)',
    description: 'My personal patch management and infrastructure automation project. It brings together fleet monitoring, patch scheduling, staged rollouts, and CVE tracking.',
    tech: ['FastAPI', 'React', 'PostgreSQL', 'WebSocket', 'Prometheus'],
    github: 'https://github.com/VY-Groups/patchmaster',
    link: 'https://github.com/VY-Groups/patchmaster',
    repo: 'VY-Groups/patchmaster',
    status: 'In Development',
    statusKind: 'dev',
    category: 'DevOps & Automation',
    highlights: [
      'Host inventory and infrastructure telemetry',
      'Canary testing and ring-based patch rollouts',
      'CVE tracking and patch job orchestration',
      'Offline deployment and monitoring workflows',
    ],
  },
  {
    id: 'hrms',
    title: 'HRMS Professional Edition',
    description: 'My personal HR management application covering employee records, attendance, payroll workflows, IT ticketing, leave management, and document generation.',
    tech: ['Node.js', 'Express', 'PostgreSQL', 'Docker', 'Kubernetes'],
    github: 'https://github.com/VY-Groups/HRMS-VYGROUP',
    repo: 'VY-Groups/HRMS-VYGROUP',
    privateRepo: true,
    status: 'Personal Project',
    statusKind: 'dev',
    category: 'Enterprise Apps',
    highlights: [
      'Employee records, attendance and organization chart',
      'Payroll workflows and PDF document generation',
      'IT ticketing, leave and performance management',
      'Role-based access control',
    ],
  },
  {
    id: 'portfolio',
    title: 'Portfolio & Student Platform',
    description: 'My live portfolio with SEO, analytics, an MDX blog, PWA support, and student learning resources.',
    tech: ['React', 'Vite', 'Node.js', 'PWA', 'Vercel'],
    github: site.repo,
    link: site.url,
    status: 'Live Website',
    statusKind: 'live',
    category: 'Web Apps',
  },
]

export const featuredProjectCount = featuredProjects.length
