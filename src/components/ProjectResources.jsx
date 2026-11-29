import { ArrowUpRight, BookOpen, CodeXml, Server } from 'lucide-react'

const resources = [
  [
    'Frontend',
    'https://github.com/ahtishamasghar/inventory-engine-react',
    CodeXml,
  ],
  [
    'C++ backend',
    'https://github.com/ahtishamasghar/inventory-optimization-engine',
    Server,
  ],
  [
    'Setup README',
    'https://github.com/ahtishamasghar/inventory-engine-react#readme',
    BookOpen,
  ],
]

export default function ProjectResources() {
  return (
    <nav className="project-resources" aria-label="Project resources">
      <span className="dock-section-label">Project resources</span>
      {resources.map(([label, href, Icon]) => (
        <a
          className="nav-item"
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} (opens in a new tab)`}
          data-tip={label}
          title={label}
        >
          <Icon size={19} aria-hidden="true" />
          <span className="dock-label">{label}</span>
          <ArrowUpRight size={13} className="nav-trailing" aria-hidden="true" />
        </a>
      ))}
    </nav>
  )
}
