import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { User, BookOpen, Building } from 'lucide-react';
import { AppShell } from '../layout/AppShell';
import { Card } from '../ui';

const ROLES = [
  { to: '/signup/student', key: 'student', icon: User },
  { to: '/signup/teacher', key: 'teacher', icon: BookOpen },
  { to: '/signup/school', key: 'school', icon: Building },
];

const RoleSelection = () => {
  const { t } = useTranslation('auth');

  return (
    <AppShell pageTitle={t('roles.pageTitle')}>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="space-y-2 text-center">
          <h1 className="m-0 text-2xl font-bold text-text sm:text-3xl">{t('roles.heading')}</h1>
          <p className="m-0 text-base text-text-muted">{t('roles.subheading')}</p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {ROLES.map((role) => {
            const Icon = role.icon;
            return (
              <Link
                key={role.to}
                to={role.to}
                className="group block rounded-card no-underline focus-visible:outline-none"
              >
                <Card className="flex h-full flex-col items-center gap-3 text-center transition-all duration-150 motion-reduce:transition-none group-hover:border-primary group-hover:shadow-eco-md">
                  <div
                    aria-hidden="true"
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"
                  >
                    <Icon size={32} />
                  </div>
                  <h2 className="m-0 text-xl font-bold text-text">
                    {t(`roles.items.${role.key}.title`)}
                  </h2>
                  <p className="m-0 text-sm sm:text-base text-text-muted">
                    {t(`roles.items.${role.key}.description`)}
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>

        <p className="mt-8 text-center text-base text-text-muted">
          {t('roles.alreadyHaveAccount')}{' '}
          <Link to="/login" className="font-semibold text-primary hover:text-primary-hover">
            {t('signup.logIn')}
          </Link>
        </p>
      </div>
    </AppShell>
  );
};

export default RoleSelection;
