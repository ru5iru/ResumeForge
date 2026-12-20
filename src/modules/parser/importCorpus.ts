export interface ExpectedExperienceField {
  readonly role: string;
  readonly company: string;
  readonly startYear?: number;
}

export interface ExpectedEducationField {
  readonly qualification: string;
  readonly institution: string;
}

export interface ImportCorpusFixture {
  readonly id: string;
  readonly layoutKind: string;
  readonly rawText: string;
  readonly expected: {
    readonly fullName?: string;
    readonly email?: string;
    readonly phone?: string;
    readonly experience?: readonly ExpectedExperienceField[];
    readonly education?: readonly ExpectedEducationField[];
    readonly minSkillCategories?: number;
  };
}

/**
 * 12 synthetic resumes in common real-world text layouts (RF-280).
 * Uses exclusively `.invalid` domains and synthetic personas.
 */
export const IMPORT_CORPUS: readonly ImportCorpusFixture[] = [
  {
    id: '01-labeled-full',
    layoutKind: 'Explicit key: value labels',
    rawText: [
      'Name: Jordan Taylor',
      'Email: jordan.taylor@example.invalid',
      'Phone: +1 555-010-0199',
      '',
      'Experience',
      'Role: Staff Software Engineer',
      'Company: Northstar Systems',
      'Dates: Jan 2022 - Present',
      '- Designed local-first browser storage.',
      '',
      'Education',
      'Qualification: B.Sc. Computer Science',
      'Institution: Pacific State University',
      'Dates: 2015 - 2019',
      '',
      'Skills',
      'Languages: TypeScript, Python',
    ].join('\n'),
    expected: {
      fullName: 'Jordan Taylor',
      email: 'jordan.taylor@example.invalid',
      phone: '+1 555-010-0199',
      experience: [
        { role: 'Staff Software Engineer', company: 'Northstar Systems', startYear: 2022 },
      ],
      education: [
        { qualification: 'B.Sc. Computer Science', institution: 'Pacific State University' },
      ],
      minSkillCategories: 1,
    },
  },
  {
    id: '02-pipe-experience-dates',
    layoutKind: 'Pipe-separated Role | Company | Dates',
    rawText: [
      'Morgan Chen',
      'morgan.chen@example.invalid | +1 555-011-0200',
      '',
      'Experience',
      'Senior Systems Engineer | Horizon Cloud | Mar 2021 - Present',
      '- Built deterministic offline build tooling.',
      '',
      'Skills',
      'Core: Rust, TypeScript, WebAssembly',
    ].join('\n'),
    expected: {
      fullName: 'Morgan Chen',
      email: 'morgan.chen@example.invalid',
      phone: '+1 555-011-0200',
      experience: [{ role: 'Senior Systems Engineer', company: 'Horizon Cloud', startYear: 2021 }],
      minSkillCategories: 1,
    },
  },
  {
    id: '03-at-experience-plain',
    layoutKind: 'Role at Company with separate date line',
    rawText: [
      'Casey Rivera',
      'casey.rivera@example.invalid',
      '',
      'Work Experience',
      'Platform Engineer at Cascade Labs',
      'Dates: Jan 2020 - Dec 2023',
      '- Maintained CI pipelines and build caches.',
    ].join('\n'),
    expected: {
      fullName: 'Casey Rivera',
      email: 'casey.rivera@example.invalid',
      experience: [{ role: 'Platform Engineer', company: 'Cascade Labs', startYear: 2020 }],
    },
  },
  {
    id: '04-at-experience-inline-dates',
    layoutKind: 'Role at Company with parenthesized inline dates',
    rawText: [
      'Riley Patel',
      'riley.patel@example.invalid',
      '',
      'Experience',
      'Backend Engineer at Meridian Analytics (Mar 2020 - Dec 2023)',
      '- Reduced query latency by 40% across regional clusters.',
    ].join('\n'),
    expected: {
      fullName: 'Riley Patel',
      email: 'riley.patel@example.invalid',
      experience: [{ role: 'Backend Engineer', company: 'Meridian Analytics', startYear: 2020 }],
    },
  },
  {
    id: '05-comma-role-company',
    layoutKind: 'Two-part comma Role, Company',
    rawText: [
      'Avery Brooks',
      'avery.brooks@example.invalid',
      '',
      'Experience',
      'Product Designer, Summit Studios',
      '- Led accessible design system architecture.',
    ].join('\n'),
    expected: {
      fullName: 'Avery Brooks',
      email: 'avery.brooks@example.invalid',
      experience: [{ role: 'Product Designer', company: 'Summit Studios' }],
    },
  },
  {
    id: '06-comma-three-parts-dates',
    layoutKind: 'Three-part comma Role, Company, Dates',
    rawText: [
      'Devon Kim',
      'devon.kim@example.invalid',
      '',
      'Experience',
      'Staff Engineer, Lighthouse Robotics, Jan 2019 - Present',
      '- Architected deterministic telemetry pipelines.',
    ].join('\n'),
    expected: {
      fullName: 'Devon Kim',
      email: 'devon.kim@example.invalid',
      experience: [{ role: 'Staff Engineer', company: 'Lighthouse Robotics', startYear: 2019 }],
    },
  },
  {
    id: '07-em-dash-role-company',
    layoutKind: 'Em-dash Role — Company with date line',
    rawText: [
      'Quinn Morales',
      'quinn.morales@example.invalid',
      '',
      'Experience',
      'Principal Developer — Vertex Tooling',
      'Dates: Feb 2021 - Present',
      '- Shipped offline-capable PWA compiler.',
    ].join('\n'),
    expected: {
      fullName: 'Quinn Morales',
      email: 'quinn.morales@example.invalid',
      experience: [{ role: 'Principal Developer', company: 'Vertex Tooling', startYear: 2021 }],
    },
  },
  {
    id: '08-en-dash-company-role',
    layoutKind: 'En-dash Company – Role with inline dates',
    rawText: [
      'Samira Al-Mansoor',
      'samira@example.invalid',
      '',
      'Experience',
      'Alder Technologies Ltd – Software Architect (Jun 2018 - May 2022)',
      '- Standardized TypeScript monorepo packages.',
    ].join('\n'),
    expected: {
      fullName: 'Samira Al-Mansoor',
      email: 'samira@example.invalid',
      experience: [
        { role: 'Software Architect', company: 'Alder Technologies Ltd', startYear: 2018 },
      ],
    },
  },
  {
    id: '09-pipe-four-columns',
    layoutKind: 'Four-column Role | Company | Location | Dates',
    rawText: [
      'Harper Lin',
      'harper.lin@example.invalid',
      '',
      'Experience',
      'Lead Security Engineer | Cobalt Systems | Austin, TX | 2020 - Present',
      '- Hardened CSP and browser sandbox boundaries.',
    ].join('\n'),
    expected: {
      fullName: 'Harper Lin',
      email: 'harper.lin@example.invalid',
      experience: [{ role: 'Lead Security Engineer', company: 'Cobalt Systems', startYear: 2020 }],
    },
  },
  {
    id: '10-tab-word-paste',
    layoutKind: 'Tab-separated Word/PDF paste with unicode bullets',
    rawText: [
      'Noah Lindqvist',
      'noah.l@example.invalid\t+1 555-019-0800',
      '',
      'Experience',
      'Frontend Engineer\tFjord Labs\t2021 - 2024',
      '• Built WCAG AA accessible form controls.',
      '• Cut cold start bundle by 30%.',
    ].join('\n'),
    expected: {
      fullName: 'Noah Lindqvist',
      email: 'noah.l@example.invalid',
      phone: '+1 555-019-0800',
      experience: [{ role: 'Frontend Engineer', company: 'Fjord Labs', startYear: 2021 }],
    },
  },
  {
    id: '11-entry-education-projects',
    layoutKind: 'Entry-level Education + Projects + Skills',
    rawText: [
      'Priya Nair',
      'priya.nair@example.invalid',
      '',
      'Education',
      'B.S. Computer Engineering | Bayview University | 2020 - 2024',
      '',
      'Skills',
      'Programming: C++, TypeScript, SQL',
    ].join('\n'),
    expected: {
      fullName: 'Priya Nair',
      email: 'priya.nair@example.invalid',
      education: [
        { qualification: 'B.S. Computer Engineering', institution: 'Bayview University' },
      ],
      minSkillCategories: 1,
    },
  },
  {
    id: '12-minimal-ambiguous',
    layoutKind: 'Sparse ambiguous resume guarding against false confidence',
    rawText: [
      'Alex Mercer',
      'alex.mercer@example.invalid',
      '',
      'Experience',
      'Built internal billing tools for three years',
      '- Automated invoice reconciliation.',
    ].join('\n'),
    expected: {
      fullName: 'Alex Mercer',
      email: 'alex.mercer@example.invalid',
    },
  },
];
