import React, { useState, useEffect, useMemo, useContext } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import UserContext from '../../context/UserContext.jsx';
import { formatNumber } from '../../i18n/formatters';
import { Trophy, Medal, Award, Crown, Users, School, Target, Zap, ArrowLeft } from 'lucide-react';
import { AppShell } from '../layout/AppShell';
import { Alert, Badge, Card, EmptyState, Input, PageHeader, Skeleton, Spinner, Table } from '../ui';
import { buildStudyNavItems, performLogout } from '../../pages/study/studyNav';

const Leaderboard = () => {
  const { lang } = useContext(UserContext);
  const { t } = useTranslation(['dashboard', 'nav']);
  const [allStudents, setAllStudents] = useState([]);
  const [uniqueSchools, setUniqueSchools] = useState([]);

  const [selectedSchool, setSelectedSchool] = useState('all');
  const [selectedClass, setSelectedClass] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const [studentsRes, schoolsRes] = await Promise.all([
          api.get('/leaderboard'),
          api.get('/schools'),
        ]);

        setAllStudents(Array.isArray(studentsRes.data) ? studentsRes.data : []);
        setUniqueSchools(Array.isArray(schoolsRes.data) ? schoolsRes.data : []);
      } catch (err) {
        console.error('Failed to fetch leaderboard data:', err);
        setError(t('dashboard:leaderboard.errorMessage'));
      } finally {
        setLoading(false);
      }
    };
    fetchInitialData();
  }, [t]);

  const rankedStudents = useMemo(() => {
    const sortedAll = [...allStudents].sort(
      (a, b) => (b.ecoPoints || 0) - (a.ecoPoints || 0) || String(a.name || '').localeCompare(String(b.name || ''))
    );

    const collegeCounters = new Map();
    const collegeLastPts = new Map();
    const collegeLastRank = new Map();

    let lastGlobalPts = null;
    let lastGlobalRank = 0;

    return sortedAll.map((student, idx) => {
      const pts = student.ecoPoints || 0;
      const globalRank = pts === lastGlobalPts ? lastGlobalRank : idx + 1;
      lastGlobalPts = pts;
      lastGlobalRank = globalRank;

      const schoolKey = String(student.school || '').trim().toLowerCase() || '__unknown__';
      const seenInSchool = (collegeCounters.get(schoolKey) || 0) + 1;
      collegeCounters.set(schoolKey, seenInSchool);

      const prevSchoolPts = collegeLastPts.get(schoolKey);
      const collegeRank =
        prevSchoolPts === pts ? collegeLastRank.get(schoolKey) : seenInSchool;
      collegeLastPts.set(schoolKey, pts);
      collegeLastRank.set(schoolKey, collegeRank);

      return {
        ...student,
        globalRank,
        collegeRank,
      };
    });
  }, [allStudents]);

  const filteredAndSortedStudents = useMemo(() => {
    return rankedStudents.filter((student) => {
      const matchesSchool = selectedSchool === 'all' || student.school === selectedSchool;
      const matchesClass =
        selectedClass === 'all' ||
        (student.class && student.class.toLowerCase().includes(selectedClass.toLowerCase()));
      const matchesSearch = student.name.toLowerCase().includes(searchTerm.toLowerCase());

      return matchesSchool && matchesClass && matchesSearch;
    });
  }, [rankedStudents, selectedSchool, selectedClass, searchTerm]);

  const getGlobalRankBadge = (rank) => {
    switch (rank) {
      case 1:
        return (
          <Badge tone="warning" icon={<Crown size={16} />} className="px-3 py-1 text-base font-extrabold">
            #{rank}
          </Badge>
        );
      case 2:
        return (
          <Badge tone="primary" icon={<Medal size={16} />} className="px-3 py-1 text-base font-extrabold">
            #{rank}
          </Badge>
        );
      case 3:
        return (
          <Badge tone="success" icon={<Award size={16} />} className="px-3 py-1 text-base font-extrabold">
            #{rank}
          </Badge>
        );
      default:
        return (
          <span className="inline-flex min-w-10 items-center justify-center rounded-badge bg-primary-soft px-2.5 py-1 text-base font-extrabold text-on-primary-soft">
            #{rank}
          </span>
        );
    }
  };

  const getSchoolRankBadge = (rank) => (
    <span className="inline-flex items-center justify-center rounded-badge border border-border-subtle bg-info-soft px-2 py-0.5 text-xs font-semibold text-on-info-soft">
      #{rank}
    </span>
  );

  const studentNav = buildStudyNavItems(
    () => performLogout(t('dashboard:student.logoutConfirm')),
    { t }
  );

  const columns = [
    {
      key: 'globalRank',
      label: t('dashboard:leaderboard.columns.globalRank'),
      render: (student) => getGlobalRankBadge(student.globalRank),
    },
    {
      key: 'collegeRank',
      label: t('dashboard:leaderboard.columns.collegeRank'),
      render: (student) => getSchoolRankBadge(student.collegeRank),
    },
    {
      key: 'name',
      label: t('dashboard:leaderboard.columns.student'),
      render: (student) => (
        <div className="flex items-center gap-3">
          {student.avatar && (
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-on-primary-soft"
            >
              {student.avatar}
            </span>
          )}
          <span className="font-semibold text-text">{student.name}</span>
        </div>
      ),
    },
    {
      key: 'school',
      label: t('dashboard:leaderboard.columns.school'),
      render: (student) => (
        <span className="inline-flex items-center gap-1.5 text-text-muted">
          <School size={14} aria-hidden="true" />
          <span>{student.school}</span>
        </span>
      ),
    },
    {
      key: 'class',
      label: t('dashboard:leaderboard.columns.class'),
      render: (student) => (
        <span className="inline-flex items-center gap-1.5 text-text-muted">
          <Target size={14} aria-hidden="true" />
          <span>{t('dashboard:leaderboard.classValue', { name: student.class })}</span>
        </span>
      ),
    },
    {
      key: 'ecoPoints',
      label: t('dashboard:leaderboard.columns.ecoPoints'),
      align: 'right',
      render: (student) => (
        <span className="inline-flex items-center gap-1 font-bold text-primary">
          <Zap size={14} aria-hidden="true" />
          <span>{formatNumber(student.ecoPoints || 0, lang)}</span>
        </span>
      ),
    },
  ];

  const totalPoints = filteredAndSortedStudents.reduce((sum, s) => sum + (s.ecoPoints || 0), 0);

  return (
    <AppShell
      pageTitle={t('dashboard:leaderboard.pageTitle')}
      brandTo="/student-dashboard"
      navItems={studentNav}
    >
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          title={t('dashboard:leaderboard.heading')}
          subtitle={t('dashboard:leaderboard.subtitle')}
          backAction={
            <Link
              to="/student-dashboard"
              className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 py-2 text-sm font-semibold text-text-muted no-underline hover:bg-surface-muted hover:text-text"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span>{t('nav:public.backToDashboard')}</span>
            </Link>
          }
          actions={
            <div className="flex flex-wrap gap-2">
              <Badge tone="primary" icon={<Users size={14} />}>
                {t('dashboard:leaderboard.studentCount', {
                  count: filteredAndSortedStudents.length,
                })}
              </Badge>
              <Badge tone="accent" icon={<Zap size={14} />}>
                {t('dashboard:leaderboard.totalPoints', {
                  points: formatNumber(totalPoints, lang),
                })}
              </Badge>
            </div>
          }
        />

        {loading ? (
          <Card className="space-y-4" aria-busy="true">
            <div className="flex items-center gap-3">
              <Spinner size="md" label={t('dashboard:leaderboard.loadingLabel')} />
              <p className="m-0 text-base font-semibold">{t('dashboard:leaderboard.loading')}</p>
            </div>
            <Skeleton variant="card" />
          </Card>
        ) : error ? (
          <Alert tone="danger" title={t('dashboard:leaderboard.errorTitle')}>
            {error}
          </Alert>
        ) : (
          <>
            <Card>
              <div className="grid gap-4 md:grid-cols-3">
                <Input
                  id="leaderboard-search"
                  type="text"
                  label={t('dashboard:leaderboard.filters.searchLabel')}
                  placeholder={t('dashboard:leaderboard.filters.searchPlaceholder')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />

                <Input
                  as="select"
                  id="leaderboard-school"
                  label={t('dashboard:leaderboard.filters.schoolLabel')}
                  value={selectedSchool}
                  onChange={(e) => setSelectedSchool(e.target.value)}
                >
                  <option value="all">{t('dashboard:leaderboard.filters.allSchools')}</option>
                  {uniqueSchools.map((school) => (
                    <option key={school} value={school}>
                      {school}
                    </option>
                  ))}
                </Input>

                <Input
                  id="leaderboard-class"
                  type="text"
                  label={t('dashboard:leaderboard.filters.classLabel')}
                  placeholder={t('dashboard:leaderboard.filters.classPlaceholder')}
                  value={selectedClass === 'all' ? '' : selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value || 'all')}
                />
              </div>
            </Card>

            <Table
              caption={t('dashboard:leaderboard.tableCaption')}
              captionHidden
              columns={columns}
              rows={filteredAndSortedStudents}
              rowKey={(student, idx) => student.id || student._id || idx}
              emptyState={
                <EmptyState
                  icon={<Trophy size={26} />}
                  title={t('dashboard:leaderboard.emptyTitle')}
                  description={t('dashboard:leaderboard.emptyDescription')}
                />
              }
            />
          </>
        )}
      </div>
    </AppShell>
  );
};

export default Leaderboard;
