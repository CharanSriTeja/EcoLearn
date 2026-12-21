import React, { useContext, useEffect, useId, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Leaf, Menu, X } from 'lucide-react';
import UserContext from '../../context/UserContext';
import { ThemeToggle } from '../ui/ThemeToggle';

const PUBLIC_NAV = [
  { to: '/login', label: 'Login', variant: 'ghost' },
  { to: '/signup', label: 'Get Started', variant: 'primary' },
];

const NAV_VARIANTS = {
  ghost: 'text-text hover:bg-surface-muted',
  primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-eco-sm',
  danger: 'text-danger hover:bg-danger-soft',
};

function renderNavItem(item, isMobile = false, onAfterClick) {
  const variantClass = NAV_VARIANTS[item.variant] || NAV_VARIANTS.ghost;
  const baseClass = isMobile
    ? 'flex min-h-11 w-full items-center gap-2 rounded-control px-4 py-2.5 text-base font-semibold no-underline'
    : 'inline-flex h-11 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-control px-2 xl:px-2.5 text-sm font-semibold no-underline transition-colors duration-150 motion-reduce:transition-none';

  const content = (
    <>
      {item.icon && <span aria-hidden="true">{item.icon}</span>}
      <span>{item.label}</span>
      {item.badge > 0 && (
        <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-badge bg-danger px-1.5 py-0.5 text-xs font-bold text-on-danger">
          {item.badge}
        </span>
      )}
    </>
  );

  if (item.onClick) {
    return (
      <button
        type="button"
        onClick={() => {
          item.onClick();
          if (onAfterClick) onAfterClick();
        }}
        className={[baseClass, variantClass].join(' ')}
      >
        {content}
      </button>
    );
  }

  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        [
          baseClass,
          variantClass,
          isActive && item.variant !== 'primary'
            ? 'bg-primary-soft text-on-primary-soft'
            : '',
        ]
          .filter(Boolean)
          .join(' ')
      }
    >
      {content}
    </NavLink>
  );
}

/**
 * Shared accessible application shell with skip link, header/nav, main landmark, and footer.
 */
export function AppShell({
  pageTitle,
  brandTo = '/',
  navItems,
  headerActions = null,
  showFooter = true,
  fullHeight = false,
  band,
  children,
}) {
  const { t } = useTranslation(['nav', 'common', 'a11y']);
  const userCtx = useContext(UserContext);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuId = useId();
  const location = useLocation();

  const resolvedNavItems = useMemo(
    () =>
      navItems ?? [
        { to: '/login', label: t('nav:public.login'), variant: 'ghost' },
        { to: '/signup', label: t('nav:public.getStarted'), variant: 'primary' },
      ],
    [navItems, t]
  );

  useEffect(() => {
    document.title = pageTitle
      ? t('nav:pageTitle', { title: pageTitle })
      : t('common:appName');
  }, [pageTitle, t]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <div
      data-band={band || undefined}
      className={[
        'flex flex-col bg-bg text-text',
        fullHeight ? 'h-dvh overflow-hidden' : 'min-h-dvh overflow-x-clip',
      ].join(' ')}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-on-primary focus:shadow-eco-lg"
      >
        {t('a11y:skipToMain')}
      </a>

      <header className="sticky top-0 z-sticky shrink-0 border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link
            to={brandTo}
            className="inline-flex h-11 shrink-0 whitespace-nowrap items-center gap-2 rounded-control px-2 text-xl font-bold tracking-tight text-text no-underline hover:text-primary"
          >
            <Leaf size={26} aria-hidden="true" className="shrink-0 text-primary" />
            <span>{t('common:appName')}</span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 lg:min-w-0 lg:gap-2">
            <nav
              aria-label={t('a11y:nav.primary')}
              className="hidden min-w-0 items-center gap-0.5 overflow-x-auto lg:flex xl:gap-1"
            >
              {resolvedNavItems.map((item) => (
                <React.Fragment key={item.to || item.label}>
                  {renderNavItem(item, false)}
                </React.Fragment>
              ))}
            </nav>

            {headerActions && <div className="shrink-0">{headerActions}</div>}

            <div className="shrink-0">
              <ThemeToggle compact />
            </div>

            {userCtx?.setLang && (
              <select
                aria-label={t('nav:language.label')}
                value={userCtx.lang || 'en'}
                onChange={(e) => userCtx.setLang(e.target.value)}
                className="h-11 shrink-0 rounded-control border border-border bg-surface px-2.5 text-sm font-semibold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="en">{t('nav:language.en')}</option>
                <option value="te">{t('nav:language.te')}</option>
                <option value="hi">{t('nav:language.hi')}</option>
              </select>
            )}

            {resolvedNavItems.length > 0 && (
              <button
                type="button"
                aria-expanded={mobileOpen}
                aria-controls={mobileMenuId}
                aria-label={mobileOpen ? t('a11y:nav.closeMenu') : t('a11y:nav.openMenu')}
                onClick={() => setMobileOpen((prev) => !prev)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border-subtle bg-surface text-text hover:bg-surface-muted lg:hidden"
              >
                {mobileOpen ? (
                  <X size={22} aria-hidden="true" />
                ) : (
                  <Menu size={22} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>

        {mobileOpen && resolvedNavItems.length > 0 && (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-label={t('a11y:nav.closeMenu')}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-x-0 bottom-0 top-16 z-dropdown cursor-default border-0 bg-scrim/50 p-0 lg:hidden"
            />
            <nav
              id={mobileMenuId}
              aria-label={t('a11y:nav.mobile')}
              className="absolute inset-x-0 top-full z-modal max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-border-subtle bg-surface px-4 py-3 shadow-eco-lg lg:hidden"
            >
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {resolvedNavItems.map((item) => (
                  <li key={item.to || item.label}>
                    {renderNavItem(item, true, () => setMobileOpen(false))}
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-border-subtle pt-3 sm:hidden">
                <ThemeToggle />
              </div>
            </nav>
          </>
        )}
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={[
          'flex-1 focus:outline-none',
          fullHeight ? 'flex min-h-0 flex-col overflow-hidden' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </main>

      {showFooter && (
        <footer className="border-t border-border-subtle bg-surface">
          <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex items-center gap-2 text-base font-bold text-text">
                <Leaf size={20} aria-hidden="true" className="text-primary" />
                <span>{t('common:appName')}</span>
              </div>
              <nav aria-label={t('a11y:nav.footer')} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <Link to="/" className="inline-flex min-h-11 items-center text-text-muted no-underline hover:text-primary">
                  {t('nav:footer.aboutUs')}
                </Link>
                <Link to="/" className="inline-flex min-h-11 items-center text-text-muted no-underline hover:text-primary">
                  {t('nav:footer.contact')}
                </Link>
                <Link to="/" className="inline-flex min-h-11 items-center text-text-muted no-underline hover:text-primary">
                  {t('nav:footer.privacyPolicy')}
                </Link>
                <Link to="/" className="inline-flex min-h-11 items-center text-text-muted no-underline hover:text-primary">
                  {t('nav:footer.termsOfService')}
                </Link>
              </nav>
            </div>
            <p className="m-0 border-t border-border-subtle pt-4 text-sm text-text-muted">
              {t('nav:footer.copyright', { year: new Date().getFullYear() })}
            </p>
          </div>
        </footer>
      )}
    </div>
  );
}

export default AppShell;
