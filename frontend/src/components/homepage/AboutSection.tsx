import React from 'react';
import { ArrowRight, Github, Linkedin } from 'lucide-react';
import { Link } from 'react-router-dom';

// A one-line maker's credit. The full story (photo, bio, links) lives on
// /about, so the homepage keeps its focus on learning.
const creator = {
  name: "Ashish Kumar Mishra",
  github: "https://github.com/Akm592",
  linkedin: "https://www.linkedin.com/in/ashish-kumar-mishra-a286a2224/",
};

export const AboutSection: React.FC = () => {
  return (
    <section id="about" aria-label="About the maker" className="scroll-mt-20 py-6">
      <div className="container mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 text-sm text-muted-foreground">
        <span>
          Built by <span className="font-medium text-foreground">{creator.name}</span>
        </span>
        <span className="flex items-center gap-2">
          {[
            { icon: <Github className="h-4 w-4" />, href: creator.github, label: "GitHub" },
            { icon: <Linkedin className="h-4 w-4" />, href: creator.linkedin, label: "LinkedIn" },
          ].map((social) => (
            <a
              key={social.label}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-pill glass-hover grid h-8 w-8 place-items-center text-muted-foreground hover:text-foreground"
              aria-label={`${creator.name} on ${social.label}`}
            >
              {social.icon}
            </a>
          ))}
        </span>
        <Link to="/about" className="group inline-flex items-center gap-1 text-primary hover:underline underline-offset-2">
          About the project
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
};
