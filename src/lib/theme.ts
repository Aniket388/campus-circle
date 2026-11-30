import React from 'react';
import {
  AlertCircle,
  GraduationCap,
  Code2,
  Calendar,
  Briefcase,
  Sparkles,
  TrendingUp,
  Home,
  Flame,
  BookOpen,
  Gamepad2,
  ShoppingBag,
} from 'lucide-react';

export interface CategoryTheme {
  name: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  dotColor: string;
  chipTint: 'blue' | 'pink';
  chipClass: string;
  description: string;
}

export const CATEGORIES = [
  'General',
  'Campus Issues',
  'Academics',
  'Placements & Careers',
  'Tech & Projects',
  'Hostel & PG Life',
  'Clubs & Events',
  'Confessions & Tea',
  'Exam Prep & Resources',
  'Opportunities',
  'Sports & Gaming',
  'Buy, Sell & Lost-Found',
] as const;

export const CATEGORY_THEMES: Record<string, CategoryTheme> = {
  'General': {
    name: 'General',
    label: 'General',
    shortLabel: 'General',
    icon: Sparkles,
    color: 'text-[#5B4BD6] dark:text-[#ABA0FF]',
    dotColor: 'bg-[#7B68EE]',
    chipTint: 'blue',
    chipClass: 'chip',
    description: 'Open thoughts, random musings, and daily NIET campus chatter',
  },
  'Campus Issues': {
    name: 'Campus Issues',
    label: 'Campus Issues',
    shortLabel: 'Campus Issues',
    icon: AlertCircle,
    color: 'text-[#B91C1C] dark:text-[#F87171]',
    dotColor: 'bg-[#DC2626]',
    chipTint: 'pink',
    chipClass: 'chip chip--pink',
    description: 'Constructive feedback on infrastructure, WiFi, labs, library, and administration',
  },
  'Academics': {
    name: 'Academics',
    label: 'Academics',
    shortLabel: 'Academics',
    icon: GraduationCap,
    color: 'text-[#2563EB] dark:text-[#60A5FA]',
    dotColor: 'bg-[#3B82F6]',
    chipTint: 'blue',
    chipClass: 'chip',
    description: 'AKTU curriculum, autonomous syllabus, attendance policies, and faculty guidance',
  },
  'Placements & Careers': {
    name: 'Placements & Careers',
    label: 'Placements & Careers',
    shortLabel: 'Placements',
    icon: TrendingUp,
    color: 'text-[#15803D] dark:text-[#4ADE80]',
    dotColor: 'bg-[#16A34A]',
    chipTint: 'pink',
    chipClass: 'chip chip--pink',
    description: 'On-campus placement drives, OA questions, salary breakdowns, and interview prep',
  },
  'Tech & Projects': {
    name: 'Tech & Projects',
    label: 'Tech & Projects',
    shortLabel: 'Tech & AI',
    icon: Code2,
    color: 'text-[#5B4BD6] dark:text-[#ABA0FF]',
    dotColor: 'bg-[#7B68EE]',
    chipTint: 'blue',
    chipClass: 'chip',
    description: 'Smart India Hackathon (SIH), open source, web/AI builds, and coding teammates',
  },
  'Hostel & PG Life': {
    name: 'Hostel & PG Life',
    label: 'Hostel & PG Life',
    shortLabel: 'Hostel & PG',
    icon: Home,
    color: 'text-[#9D174D] dark:text-[#F472B6]',
    dotColor: 'bg-[#DB2777]',
    chipTint: 'pink',
    chipClass: 'chip chip--pink',
    description: 'Campus hostels, Knowledge Park II PGs, Alpha/Beta flatmates, and late-night food',
  },
  'Clubs & Events': {
    name: 'Clubs & Events',
    label: 'Clubs & Events',
    shortLabel: 'Clubs & Fests',
    icon: Calendar,
    color: 'text-[#5B4BD6] dark:text-[#ABA0FF]',
    dotColor: 'bg-[#7B68EE]',
    chipTint: 'blue',
    chipClass: 'chip',
    description: 'College fests, cultural nights, technical societies, and workshop announcements',
  },
  'Confessions & Tea': {
    name: 'Confessions & Tea',
    label: 'Confessions & Tea',
    shortLabel: 'Confessions',
    icon: Flame,
    color: 'text-[#B45309] dark:text-[#FBBF24]',
    dotColor: 'bg-[#D97706]',
    chipTint: 'pink',
    chipClass: 'chip chip--pink',
    description: 'Unfiltered anonymous campus stories, wholesome shoutouts, and lighthearted tea',
  },
  'Exam Prep & Resources': {
    name: 'Exam Prep & Resources',
    label: 'Exam Prep & Resources',
    shortLabel: 'Exam Prep',
    icon: BookOpen,
    color: 'text-[#2563EB] dark:text-[#60A5FA]',
    dotColor: 'bg-[#3B82F6]',
    chipTint: 'blue',
    chipClass: 'chip',
    description: 'Quantum PDFs, PYQs, sessional notes, GATE/CAT study circles, and lab records',
  },
  'Opportunities': {
    name: 'Opportunities',
    label: 'Opportunities',
    shortLabel: 'Opportunities',
    icon: Briefcase,
    color: 'text-[#15803D] dark:text-[#4ADE80]',
    dotColor: 'bg-[#16A34A]',
    chipTint: 'pink',
    chipClass: 'chip chip--pink',
    description: 'Internships, freelance gigs, research fellowships, and startup co-founder hunts',
  },
  'Sports & Gaming': {
    name: 'Sports & Gaming',
    label: 'Sports & Gaming',
    shortLabel: 'Sports & Gaming',
    icon: Gamepad2,
    color: 'text-[#5B4BD6] dark:text-[#ABA0FF]',
    dotColor: 'bg-[#7B68EE]',
    chipTint: 'blue',
    chipClass: 'chip',
    description: 'Valorant/BGMI custom rooms, inter-branch cricket & football, and gym partners',
  },
  'Buy, Sell & Lost-Found': {
    name: 'Buy, Sell & Lost-Found',
    label: 'Buy, Sell & Lost-Found',
    shortLabel: 'Exchange & Lost',
    icon: ShoppingBag,
    color: 'text-[#9D174D] dark:text-[#F472B6]',
    dotColor: 'bg-[#DB2777]',
    chipTint: 'pink',
    chipClass: 'chip chip--pink',
    description: 'Calculators, drafters, textbooks, hostel essentials, and lost ID cards/keys',
  },
};

export const getCategoryTheme = (category?: string): CategoryTheme => {
  if (!category) return CATEGORY_THEMES['General'];
  return CATEGORY_THEMES[category] || CATEGORY_THEMES['General'];
};
