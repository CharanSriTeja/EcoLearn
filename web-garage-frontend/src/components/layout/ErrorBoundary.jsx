import React from 'react';
import { withTranslation } from 'react-i18next';
import { Alert, Button, Card } from '../ui';

/**
 * Presentational error boundary catching unexpected UI render errors.
 */
class ErrorBoundaryBase extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('EcoLearn UI ErrorBoundary caught:', error, info);
  }

  render() {
    const { t } = this.props;
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-bg px-4 py-12 text-text">
          <main className="w-full max-w-md">
            <Card className="space-y-4">
              <h1 className="m-0 text-2xl font-bold text-text">{t('errors:boundary.heading')}</h1>
              <Alert tone="danger" title={t('errors:boundary.title')}>
                {t('errors:boundary.message')}
              </Alert>
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" onClick={() => window.location.reload()}>
                  {t('errors:boundary.reload')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    this.setState({ hasError: false });
                    window.location.assign('/');
                  }}
                >
                  {t('errors:boundary.goHome')}
                </Button>
              </div>
            </Card>
          </main>
        </div>
      );
    }

    return this.props.children;
  }
}

export const ErrorBoundary = withTranslation(['errors', 'common'])(ErrorBoundaryBase);

export default ErrorBoundary;
