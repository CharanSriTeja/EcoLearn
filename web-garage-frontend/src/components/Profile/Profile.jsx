import React, { useState, useEffect, useRef } from 'react';
import { Edit, Save, X, Camera, User, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { AppShell } from '../layout/AppShell';
import { Alert, Button, Card, Input, PageHeader, Skeleton, Spinner } from '../ui';
import { buildStudyNavItems, performLogout } from '../../pages/study/studyNav';

const Profile = () => {
  const { t } = useTranslation(['dashboard', 'nav', 'auth']);
  const [profileData, setProfileData] = useState(null);
  const [editData, setEditData] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fileInputRef = useRef(null);
  const categories = [
    { value: 'school', label: t('auth:educationLevels.school') },
    { value: 'intermediate', label: t('auth:educationLevels.intermediate') },
    { value: 'ug', label: t('auth:educationLevels.ug') },
    { value: 'pg', label: t('auth:educationLevels.pg') },
  ];
  const categoryLabelMap = Object.fromEntries(categories.map((c) => [c.value, c.label]));
  const navigate = useNavigate();

  useEffect(() => {
    const fetchProfileData = async () => {
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const res = await api.get('/profile');
          const normalizedEdu = String(res.data.educationType || 'school').toLowerCase();
          const mappedCategory = ['school', 'intermediate', 'ug', 'pg'].includes(normalizedEdu)
            ? normalizedEdu
            : normalizedEdu === 'college'
              ? 'ug'
              : 'school';
          const userData = {
            ...res.data,
            category: mappedCategory,
          };
          setProfileData(userData);
          setEditData(userData);
        } catch (error) {
          console.error('Failed to fetch profile data:', error);
          setFeedback({ tone: 'danger', text: t('dashboard:profile.messages.loadError') });
        }
      }
      setIsLoading(false);
    };
    fetchProfileData();
  }, [t]);

  const handleEdit = () => {
    setFeedback(null);
    setEditData(profileData);
    setIsEditing(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const dataToSave = {
        name: editData.name,
        email: editData.email,
        educationType: editData.category,
        profilePicture: editData.profilePicture ?? '',
      };
      const res = await api.put('/profile', dataToSave);
      const updatedData = { ...res.data, category: res.data.educationType || editData.category };
      setProfileData(updatedData);
      setEditData(updatedData);
      setIsEditing(false);
      setFeedback({ tone: 'success', text: t('dashboard:profile.messages.saveSuccess') });
    } catch (error) {
      console.error('Error updating profile:', error);
      setFeedback({
        tone: 'danger',
        text: error.response?.data?.msg || t('dashboard:profile.messages.saveError'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setFeedback(null);
    setEditData(profileData);
    setIsEditing(false);
  };

  const handleInputChange = (field, value) => {
    setEditData((prev) => ({ ...prev, [field]: value }));
  };

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ tone: 'danger', text: t('dashboard:profile.messages.invalidImage') });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ tone: 'danger', text: t('dashboard:profile.messages.imageTooLarge') });
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 256;
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        setFeedback(null);
        setEditData((prev) => ({ ...prev, profilePicture: compressedDataUrl }));
      };
      img.onerror = () => {
        setFeedback({ tone: 'danger', text: t('dashboard:profile.messages.invalidImage') });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  const triggerImageUpload = () => {
    fileInputRef.current?.click();
  };

  const studentNav = buildStudyNavItems(
    () => performLogout(t('dashboard:student.logoutConfirm')),
    { t }
  );

  if (isLoading || !profileData) {
    return (
      <AppShell
        pageTitle={t('dashboard:profile.pageTitle')}
        brandTo="/student-dashboard"
        navItems={studentNav}
      >
        <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6" aria-busy={isLoading || undefined}>
          {feedback ? (
            <Alert tone={feedback.tone}>{feedback.text}</Alert>
          ) : (
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <Spinner size="md" label={t('dashboard:profile.loadingLabel')} />
                <p className="m-0 text-base font-semibold">{t('dashboard:profile.loading')}</p>
              </div>
              <Skeleton variant="circle" />
              <Skeleton variant="line" />
              <Skeleton variant="line" />
            </Card>
          )}
        </div>
      </AppShell>
    );
  }

  const currentData = isEditing ? editData : profileData;

  return (
    <AppShell
      pageTitle={t('dashboard:profile.pageTitle')}
      brandTo="/student-dashboard"
      navItems={studentNav}
    >
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          title={t('dashboard:profile.heading')}
          subtitle={t('dashboard:profile.subtitle')}
          backAction={
            <Button variant="ghost" size="sm" onClick={() => navigate('/student-dashboard')}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>{t('nav:public.backToDashboard')}</span>
            </Button>
          }
        />

        {feedback && (
          <Alert tone={feedback.tone} onDismiss={() => setFeedback(null)}>
            {feedback.text}
          </Alert>
        )}

        <Card tone="elevated" className="space-y-6">
          <div className="flex justify-center">
            <div className="relative inline-block">
              {currentData.profilePicture ? (
                <img
                  src={currentData.profilePicture}
                  alt={t('dashboard:profile.avatar.alt')}
                  className="h-28 w-28 rounded-full border-4 border-primary object-cover shadow-eco-md"
                />
              ) : (
                <div
                  aria-label={t('dashboard:profile.avatar.defaultLabel')}
                  className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-primary bg-primary-soft text-on-primary-soft shadow-eco-md"
                >
                  <User size={48} aria-hidden="true" />
                </div>
              )}

              {isEditing && (
                <>
                  <button
                    type="button"
                    onClick={triggerImageUpload}
                    aria-label={t('dashboard:profile.avatar.uploadButton')}
                    className="absolute -bottom-1 -right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-surface bg-primary text-on-primary shadow-eco-md hover:bg-primary-hover"
                  >
                    <Camera size={18} aria-hidden="true" />
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept="image/*"
                    className="sr-only"
                    aria-label={t('dashboard:profile.avatar.chooseFile')}
                  />
                </>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {isEditing ? (
              <Input
                id="profile-name"
                label={t('dashboard:profile.fields.fullName')}
                type="text"
                autoComplete="name"
                value={editData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
              />
            ) : (
              <div className="space-y-1">
                <p className="m-0 text-sm font-semibold text-text-muted">
                  {t('dashboard:profile.fields.fullName')}
                </p>
                <div className="rounded-control border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-base text-text">
                  {currentData.name}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <p className="m-0 text-sm font-semibold text-text-muted">
                {t('dashboard:profile.fields.email')}
              </p>
              <div className="rounded-control border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-base text-text">
                {currentData.email}
              </div>
            </div>

            <div className="space-y-1">
              <p className="m-0 text-sm font-semibold text-text-muted">
                {t('dashboard:profile.fields.schoolName')}
              </p>
              <div className="rounded-control border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-base text-text">
                {currentData.school}
              </div>
              {isEditing && (
                <p className="m-0 text-xs text-text-muted">
                  School/college is fixed after signup.
                </p>
              )}
            </div>

            {isEditing ? (
              <Input
                as="select"
                id="profile-category"
                label={t('dashboard:profile.fields.category')}
                value={editData.category}
                onChange={(e) => handleInputChange('category', e.target.value)}
              >
                {categories.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </Input>
            ) : (
              <div className="space-y-1">
                <p className="m-0 text-sm font-semibold text-text-muted">
                  {t('dashboard:profile.fields.category')}
                </p>
                <div className="rounded-control border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-base text-text">
                  {categoryLabelMap[currentData.category] || currentData.category}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {isEditing ? (
              <>
                <Button variant="primary" loading={isSaving} onClick={handleSave}>
                  <Save size={18} aria-hidden="true" />
                  <span>{t('dashboard:profile.actions.save')}</span>
                </Button>
                <Button variant="secondary" onClick={handleCancel}>
                  <X size={18} aria-hidden="true" />
                  <span>{t('dashboard:profile.actions.cancel')}</span>
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={handleEdit}>
                <Edit size={18} aria-hidden="true" />
                <span>{t('dashboard:profile.actions.edit')}</span>
              </Button>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
};

export default Profile;
