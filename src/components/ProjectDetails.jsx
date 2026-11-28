import { ArrowUpRight, BookOpen, UsersRound } from 'lucide-react'
import cubes from '../assets/arctic-cubes.webp'

export const contributors = [
  { name: 'Ahtisham Asghar', initials: 'AA', roll: 'BSCY51F25S075' },
  { name: 'Abubakar Siddique', initials: 'AS', roll: 'BSCY51F25S058' },
]

export default function ProjectDetails({ onDocumentation }) {
  return (
    <>
      <section
        className="glass project-intro"
        aria-labelledby="project-heading"
      >
        <div className="project-art" aria-hidden="true">
          <img
            src={cubes}
            alt=""
            width="900"
            height="600"
            fetchPriority="high"
          />
        </div>
        <div className="project-copy">
          <span className="project-kicker">DSA Finals Project</span>
          <h2 id="project-heading">
            Dynamic Inventory <span>Optimization Engine</span>
          </h2>
          <button
            className="button project-explore"
            onClick={onDocumentation}
            aria-haspopup="dialog"
          >
            <BookOpen size={15} /> Explore the project{' '}
            <ArrowUpRight size={14} />
          </button>
        </div>
      </section>
      <section
        className="glass project-team"
        aria-label="Group 12 contributors"
      >
        <div className="team-heading">
          <h2>
            <UsersRound size={17} /> Project team
          </h2>
          <span className="group-badge">GROUP 12</span>
        </div>
        <div className="contributors">
          {contributors.map((person) => (
            <div className="contributor" key={person.roll}>
              <span className="contributor-avatar" aria-hidden="true">
                {person.initials}
              </span>
              <div>
                <h3>{person.name}</h3>
                <p>{person.roll}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
