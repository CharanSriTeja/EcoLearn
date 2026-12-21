import React, { useContext } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import UserContext from '../context/UserContext';
import { Card, Skeleton, Spinner } from './ui';

const ProtectedRoute = () => {
  const { studentData, isLoading } = useContext(UserContext);
  const { t } = useTranslation(['common', 'a11y']);

  // Wait for the loading to finish before deciding redirect
  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg px-4 py-12 text-text">
        <main className="w-full max-w-md" aria-busy="true">
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <Spinner size="md" label={t('a11y:accountLoading')} />
              <p className="m-0 text-base font-semibold text-text">{t('common:loading')}</p>
            </div>
            <Skeleton variant="heading" />
            <Skeleton variant="line" />
            <Skeleton variant="line" className="w-4/5" />
          </Card>
        </main>
      </div>
    );
  }

  // After loading, if there's user data, show the protected content
  if (studentData) {
    return <Outlet />;
  }

  // If loading is done and there is no user data, redirect to login
  return <Navigate to="/login" replace />;
};

export default ProtectedRoute;
