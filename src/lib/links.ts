export type IconName = 'resume' | 'github' | 'linkedin' | 'email';

export interface SocialLink {
  label: string;
  title: string;
  href: string;
  icon: IconName;
}

export const socialLinks: SocialLink[] = [
  {
    label: 'Resume',
    title: 'Resume (PDF)',
    href: 'https://uploads.kworathur.com/keshav_worathur_resume.pdf',
    icon: 'resume',
  },
  {
    label: 'GitHub',
    title: 'Keshav Worathur on GitHub',
    href: 'https://github.com/kworathur',
    icon: 'github',
  },
  {
    label: 'LinkedIn',
    title: 'Keshav Worathur on LinkedIn',
    href: 'https://linkedin.com/in/kworathur',
    icon: 'linkedin',
  },
  {
    label: 'Email',
    title: 'Email Keshav Worathur',
    href: 'mailto:keshavworathur@gmail.com',
    icon: 'email',
  },
];
