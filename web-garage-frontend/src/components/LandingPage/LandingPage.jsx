import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Trophy, Target, Award, Zap, Globe, ArrowRight, Leaf } from 'lucide-react';
import { AppShell } from '../layout/AppShell';
import { Badge, Card } from '../ui';

const FeatureCard = ({ icon, title, description }) => (
  <Card className="flex flex-col gap-3 transition-shadow duration-150 motion-reduce:transition-none hover:shadow-eco-md">
    <div
      aria-hidden="true"
      className="flex h-12 w-12 items-center justify-center rounded-control bg-primary-soft text-on-primary-soft"
    >
      {icon}
    </div>
    <h3 className="m-0 text-lg font-bold text-text">{title}</h3>
    <p className="m-0 text-sm sm:text-base text-text-muted">{description}</p>
  </Card>
);

const LandingPage = () => {
  const { t } = useTranslation('auth');

  return (
    <AppShell pageTitle={t('landing.pageTitle')}>
      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:py-20">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-5 lg:col-span-7">
            <Badge tone="primary" icon={<Zap size={14} />}>
              {t('landing.heroBadge')}
            </Badge>

            <h1 className="m-0 text-3xl font-extrabold tracking-tight text-text sm:text-4xl lg:text-5xl">
              {t('landing.heroTitleLead')}{' '}
              <span className="text-primary">{t('landing.heroTitleHighlight')}</span>
            </h1>

            <p className="m-0 max-w-2xl text-base text-text-muted sm:text-lg">
              {t('landing.heroSubtitle')}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-base font-semibold text-on-primary no-underline shadow-eco-sm transition-colors duration-150 motion-reduce:transition-none hover:bg-primary-hover"
              >
                <span>{t('landing.signInCta')}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link
                to="/signup"
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-border bg-surface px-5 py-3 text-base font-semibold text-text no-underline transition-colors duration-150 motion-reduce:transition-none hover:bg-surface-muted"
              >
                {t('landing.createAccountCta')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card tone="elevated" className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-control bg-surface-muted p-4">
                  <Globe size={22} aria-hidden="true" className="text-primary" />
                  <p className="mt-2 mb-0 text-2xl font-extrabold text-text">1.2M</p>
                  <p className="m-0 text-xs font-semibold text-text-muted sm:text-sm">
                    {t('landing.stats.co2Saved')}
                  </p>
                </div>
                <div className="rounded-control bg-surface-muted p-4">
                  <Target size={22} aria-hidden="true" className="text-accent" />
                  <p className="mt-2 mb-0 text-2xl font-extrabold text-text">45K</p>
                  <p className="m-0 text-xs font-semibold text-text-muted sm:text-sm">
                    {t('landing.stats.tasksDone')}
                  </p>
                </div>
              </div>

              <div
                aria-hidden="true"
                className="rounded-control border border-border-subtle bg-bg p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-text">
                    <Leaf size={16} className="text-primary" />
                    <span>{t('landing.stats.dailyQuest')}</span>
                  </div>
                  <span className="rounded-badge bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-on-primary-soft">
                    {t('landing.stats.active')}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-badge bg-surface-muted">
                  <div className="h-full w-3/4 rounded-badge bg-primary" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-2 rounded-badge bg-border-subtle" />
                  <div className="h-2 rounded-badge bg-border-subtle" />
                  <div className="h-2 rounded-badge bg-primary/40" />
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section
        aria-labelledby="features-heading"
        className="border-t border-border-subtle bg-surface/60 py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <h2 id="features-heading" className="m-0 text-2xl font-bold text-text sm:text-3xl">
              {t('landing.features.heading')}
            </h2>
            <p className="m-0 text-base text-text-muted">
              {t('landing.features.subheading')}
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            <FeatureCard
              icon={<BookOpen size={24} />}
              title={t('landing.features.items.learning.title')}
              description={t('landing.features.items.learning.description')}
            />
            <FeatureCard
              icon={<Target size={24} />}
              title={t('landing.features.items.action.title')}
              description={t('landing.features.items.action.description')}
            />
            <FeatureCard
              icon={<Trophy size={24} />}
              title={t('landing.features.items.leaderboard.title')}
              description={t('landing.features.items.leaderboard.description')}
            />
            <FeatureCard
              icon={<Award size={24} />}
              title={t('landing.features.items.rewards.title')}
              description={t('landing.features.items.rewards.description')}
            />
          </div>
        </div>
      </section>
    </AppShell>
  );
};

export default LandingPage;
