import React from 'react';
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  Home,
  LogOut,
  MessageSquare,
  Trophy,
  User,
} from 'lucide-react';

export function buildStudyNavItems(onLogout, options = {}) {
  const {
    t,
    tasksBadge = 0,
    notificationsBadge = 0,
    onDashboardClick,
  } = options;
  const label = (key, fallback) => (typeof t === 'function' ? t(key) : fallback);

  return [
    {
      to: '/student-dashboard',
      label: label('nav:student.dashboard', 'Dashboard'),
      icon: React.createElement(Home, { size: 18 }),
      ...(onDashboardClick ? { onClick: onDashboardClick } : {}),
    },
    {
      to: '/student/tasks',
      label: label('nav:student.tasks', 'Tasks'),
      icon: React.createElement(ClipboardCheck, { size: 18 }),
      ...(tasksBadge > 0 ? { badge: tasksBadge } : {}),
    },
    {
      to: '/student/study',
      label: label('nav:student.study', 'Study'),
      icon: React.createElement(BookOpen, { size: 18 }),
    },
    {
      to: '/chat',
      label: label('nav:student.ecoGuide', 'EcoGuide'),
      icon: React.createElement(MessageSquare, { size: 18 }),
    },
    {
      to: '/student/leaderboard',
      label: label('nav:student.leaderboard', 'Leaderboard'),
      icon: React.createElement(Trophy, { size: 18 }),
    },
    {
      to: '/notifications',
      label: label('nav:student.notifications', 'Notifications'),
      icon: React.createElement(Bell, { size: 18 }),
      ...(notificationsBadge > 0 ? { badge: notificationsBadge } : {}),
    },
    {
      to: '/profile',
      label: label('nav:student.profile', 'Profile'),
      icon: React.createElement(User, { size: 18 }),
    },
    {
      label: label('nav:student.logout', 'Logout'),
      icon: React.createElement(LogOut, { size: 18 }),
      onClick: onLogout,
      variant: 'danger',
    },
  ];
}

export function performLogout(confirmMessage = 'Are you sure you want to logout?') {
  if (typeof window !== 'undefined' && window.confirm(confirmMessage)) {
    window.localStorage.removeItem('token');
    window.localStorage.removeItem('userToken');
    window.location.href = '/login';
  }
}

export function formatSourceLine(source, t) {
  if (!source) return '';
  const rawHeading = String(source.headingPath || '')
    .replace(/\*\*/g, '')
    .trim();
  const seen = new Set();
  const heading = rawHeading
    .split(/\s*>\s*/)
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const key = part.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(' > ');
  const hasStart = typeof source.pageStart === 'number';
  const hasEnd = typeof source.pageEnd === 'number';
  let pages = '';
  if (hasStart && hasEnd && source.pageEnd !== source.pageStart) {
    pages = t('studySourcePagesRange', { start: source.pageStart, end: source.pageEnd });
  } else if (hasStart) {
    pages = t('studySourcePagesSingle', { page: source.pageStart });
  }
  return [heading, pages].filter(Boolean).join(' • ');
}

export function buildChapterSourceLine(chapter, t) {
  if (!chapter) return '';
  const parts = [];
  if (chapter.textbook) parts.push(chapter.textbook);
  if (chapter.classLevel) parts.push(t('studyClassTag', { level: chapter.classLevel }));
  if (chapter.subject) parts.push(chapter.subject);
  return parts.join(' • ');
}
