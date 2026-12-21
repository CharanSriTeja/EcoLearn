import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Users, Award, LogOut, Menu, X, Mail, Lock, School, MapPin,
  Eye, EyeOff, Settings, Edit2, Save, UserCircle, ChevronDown, Leaf
} from 'lucide-react';
import api from '../../utils/api';
import UserContext from '../../context/UserContext';
import { Alert, Badge, Button, Card, Input as UiInput, Spinner, Table, ThemeToggle } from '../ui';

const SchoolFieldInput = ({
  type = 'text',
  placeholder,
  value,
  onChange,
  icon: Icon,
  error,
  showPasswordToggle = false,
  onTogglePassword,
  disabled = false,
  label,
  name,
}) => {
  const inputId = name || label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-semibold text-text">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {Icon && (
          <Icon
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 text-text-muted"
          />
        )}
        <input
          id={inputId}
          name={name}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          disabled={disabled}
          aria-label={!label ? placeholder : undefined}
          aria-invalid={Boolean(error) || undefined}
          className={[
            'w-full min-h-11 rounded-control border bg-surface py-2.5 text-base text-text transition-colors duration-150 motion-reduce:transition-none',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            'disabled:bg-surface-muted disabled:opacity-70 disabled:cursor-not-allowed',
            Icon ? 'pl-10' : 'pl-3.5',
            showPasswordToggle ? 'pr-12' : 'pr-3.5',
            error ? 'border-danger' : 'border-border',
          ].join(' ')}
        />
        {showPasswordToggle && (
          <button
            type="button"
            onClick={onTogglePassword}
            aria-label={type === 'password' ? 'Show password' : 'Hide password'}
            className="absolute right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-text-muted hover:text-text"
          >
            {type === 'password' ? (
              <Eye size={18} aria-hidden="true" />
            ) : (
              <EyeOff size={18} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
};

const ProfileSection = ({ schoolData, onUpdate }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(schoolData);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});

  const handleChange = (field, value) => {
    setFormData({ ...formData, [field]: value });
    if (errors[field]) {
      setErrors({ ...errors, [field]: '' });
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.schoolName.trim()) {
      newErrors.schoolName = 'School name is required';
    }
    if (!formData.address.trim()) {
      newErrors.address = 'Address is required';
    }
    if (!formData.adminEmail.trim()) {
      newErrors.adminEmail = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.adminEmail)) {
      newErrors.adminEmail = 'Invalid email format';
    }
    if (formData.password && formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (validateForm()) {
      onUpdate(formData);
      setIsEditing(false);
    }
  };

  const handleCancel = () => {
    setFormData(schoolData);
    setErrors({});
    setIsEditing(false);
  };

  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 flex items-center gap-2 text-xl font-bold text-text">
          <UserCircle size={22} aria-hidden="true" className="text-primary" />
          <span>School Profile</span>
        </h2>
        {!isEditing ? (
          <Button variant="primary" size="sm" onClick={() => setIsEditing(true)}>
            <Edit2 size={16} aria-hidden="true" />
            <span>Edit Profile</span>
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={handleSave}>
              <Save size={16} aria-hidden="true" />
              <span>Save</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <SchoolFieldInput
          name="school-profile-name"
          label="School Name"
          placeholder="School Name"
          value={formData.schoolName}
          onChange={(e) => handleChange('schoolName', e.target.value)}
          icon={School}
          disabled={!isEditing}
          error={errors.schoolName}
        />

        <SchoolFieldInput
          name="school-profile-address"
          label="School Address"
          placeholder="School Address"
          value={formData.address}
          onChange={(e) => handleChange('address', e.target.value)}
          icon={MapPin}
          disabled={!isEditing}
          error={errors.address}
        />

        <SchoolFieldInput
          name="school-profile-email"
          label="Admin Email"
          type="email"
          placeholder="Admin Email"
          value={formData.adminEmail}
          onChange={(e) => handleChange('adminEmail', e.target.value)}
          icon={Mail}
          disabled={!isEditing}
          error={errors.adminEmail}
        />

        {isEditing && (
          <SchoolFieldInput
            name="school-profile-password"
            label="New Password (optional)"
            type={showPassword ? 'text' : 'password'}
            placeholder="Leave blank to keep current password"
            value={formData.password || ''}
            onChange={(e) => handleChange('password', e.target.value)}
            icon={Lock}
            error={errors.password}
            showPasswordToggle
            onTogglePassword={() => setShowPassword(!showPassword)}
          />
        )}
      </div>
    </Card>
  );
};

const Sidebar = ({ isOpen, currentPage, onPageChange, onLogout, onClose, schoolName }) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: School },
    { id: 'teachers', label: 'Teachers', icon: Users },
    { id: 'students', label: 'Students', icon: User },
    { id: 'leaderboard', label: 'Leaderboard', icon: Award },
    { id: 'profile', label: 'Profile', icon: Settings },
  ];

  return (
    <aside
      aria-label="School navigation"
      className={[
        'fixed inset-y-0 left-0 z-modal flex w-72 flex-col border-r border-border-subtle bg-surface text-text shadow-eco-lg transition-transform duration-200 motion-reduce:transition-none lg:static lg:translate-x-0 lg:shadow-none',
        isOpen ? 'translate-x-0' : '-translate-x-full',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-2 border-b border-border-subtle p-5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-lg font-bold text-primary">
            <Leaf size={22} aria-hidden="true" />
            <span className="truncate">{schoolName}</span>
          </div>
          <p className="m-0 text-xs font-medium text-text-muted">
            Environmental Education Platform
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-text-muted hover:bg-surface-muted lg:hidden"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1.5 p-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onPageChange(item.id)}
              aria-current={active ? 'page' : undefined}
              className={[
                'flex min-h-11 w-full items-center gap-3 rounded-control px-3.5 py-2.5 text-left text-base font-semibold transition-colors duration-150 motion-reduce:transition-none',
                active
                  ? 'bg-primary text-on-primary shadow-eco-sm'
                  : 'text-text hover:bg-surface-muted',
              ].join(' ')}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="mt-auto space-y-3 border-t border-border-subtle pt-4">
          <ThemeToggle />
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-control px-3.5 py-2.5 text-left text-base font-semibold text-danger hover:bg-danger-soft"
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </nav>
    </aside>
  );
};

const TEACHER_COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'subject', label: 'Subject', render: (t) => t.subject || 'N/A' },
];

const LEADERBOARD_COLUMNS = [
  { key: 'rank', label: 'Rank', render: (_s, idx) => `#${idx + 1}` },
  { key: 'name', label: 'Student' },
  {
    key: 'ecoPoints',
    label: 'Eco Points',
    align: 'right',
    render: (s) => (s.ecoPoints || 0).toLocaleString(),
  },
];

const STUDENT_COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  {
    key: 'ecoPoints',
    label: 'Total Points',
    align: 'right',
    render: (s) => (s.ecoPoints || 0).toLocaleString(),
  },
];

const DashboardContent = ({ schoolName, stats, teachers, leaderboard }) => {
  return (
    <div className="space-y-6">
      <Card className="bg-primary text-on-primary border-primary/20">
        <h2 className="m-0 text-2xl font-bold">Welcome to {schoolName}</h2>
        <p className="m-0 mt-1 text-base opacity-90">Environmental Education Dashboard</p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="text-center">
          <div className="text-3xl font-extrabold text-primary">{stats.teachers}</div>
          <div className="text-sm font-medium text-text-muted">Teachers</div>
        </Card>
        <Card className="text-center">
          <div className="text-3xl font-extrabold text-text">{stats.students}</div>
          <div className="text-sm font-medium text-text-muted">Students</div>
        </Card>
        <Card className="text-center">
          <div className="text-3xl font-extrabold text-accent">
            {stats.ecoPoints.toLocaleString()}
          </div>
          <div className="text-sm font-medium text-text-muted">Total Eco Points</div>
        </Card>
      </div>

      <Card className="space-y-4">
        <h2 className="m-0 text-lg font-bold text-text">Teachers</h2>
        <Table
          caption="School teachers"
          captionHidden
          columns={TEACHER_COLUMNS}
          rows={teachers}
          rowKey={(t, idx) => t._id || idx}
        />
      </Card>

      <Card className="space-y-4">
        <h2 className="m-0 text-lg font-bold text-text">Top Students - Eco Points</h2>
        <Table
          caption="Top students by Eco Points"
          captionHidden
          columns={LEADERBOARD_COLUMNS}
          rows={leaderboard}
          rowKey={(s, idx) => s._id || idx}
        />
      </Card>
    </div>
  );
};

// Preserved internal helper components (unrendered unless wired in future)
export const SchoolSignUpInline = ({ onSuccess }) => {
  const [formData, setFormData] = useState({
    schoolName: '',
    address: '',
    adminEmail: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.schoolName) newErrors.schoolName = 'School name is required.';
    if (!formData.address) newErrors.address = 'Address is required.';
    if (!formData.adminEmail) newErrors.adminEmail = 'Admin email is required.';
    if (formData.password.length < 6) newErrors.password = 'Password must be at least 6 characters.';
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (validateForm()) {
      try {
        const payload = {
          schoolName: formData.schoolName,
          address: formData.address,
          adminEmail: formData.adminEmail,
          password: formData.password,
        };
        await api.post('/auth/register/school', payload);
        alert('School registration successful! Please log in.');
        onSuccess('login');
      } catch (error) {
        const errorMessage =
          error.response?.data?.message || 'An unknown registration error occurred.';
        console.error('Registration failed:', error);
        alert(`Registration failed: ${errorMessage}`);
      }
    }
  };

  return (
    <Card className="mx-auto max-w-md space-y-4">
      <div className="text-center">
        <h2 className="m-0 text-2xl font-bold text-text">Register Your School</h2>
        <p className="m-0 mt-1 text-sm text-text-muted">
          Create an admin account to manage teachers and students.
        </p>
      </div>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <UiInput
          name="schoolName"
          label="School Name"
          placeholder="School Name"
          value={formData.schoolName}
          onChange={(e) => handleChange('schoolName', e.target.value)}
          error={errors.schoolName}
        />
        <UiInput
          name="address"
          label="School Address"
          placeholder="School Address"
          value={formData.address}
          onChange={(e) => handleChange('address', e.target.value)}
          error={errors.address}
        />
        <UiInput
          name="adminEmail"
          type="email"
          label="Administrator Email"
          placeholder="Administrator Email"
          value={formData.adminEmail}
          onChange={(e) => handleChange('adminEmail', e.target.value)}
          error={errors.adminEmail}
        />
        <UiInput
          name="password"
          type="password"
          label="Password"
          placeholder="Password"
          value={formData.password}
          onChange={(e) => handleChange('password', e.target.value)}
          error={errors.password}
        />
        <UiInput
          name="confirmPassword"
          type="password"
          label="Confirm Password"
          placeholder="Confirm Password"
          value={formData.confirmPassword}
          onChange={(e) => handleChange('confirmPassword', e.target.value)}
          error={errors.confirmPassword}
        />
        <Button type="submit" variant="primary" className="w-full">
          Create Account
        </Button>
      </form>
    </Card>
  );
};

const SchoolDashboard = () => {
  const navigate = useNavigate();
  const { studentData: authUser, refreshStudentData } = useContext(UserContext) || {};

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('schoolName');
    navigate('/login');
  };

  const [currentPage, setCurrentPage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [schoolData, setSchoolData] = useState({
    schoolName: authUser?.schoolName || localStorage.getItem('schoolName') || 'School Admin',
    address: authUser?.address || '',
    adminEmail: authUser?.adminEmail || '',
    password: '',
  });
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (authUser?.schoolName || authUser?.adminEmail || authUser?.address) {
      setSchoolData((prev) => ({
        ...prev,
        schoolName: authUser.schoolName || prev.schoolName,
        address: authUser.address || prev.address,
        adminEmail: authUser.adminEmail || prev.adminEmail,
      }));
    }
  }, [authUser]);

  useEffect(() => {
    document.title = 'School Dashboard | EcoLearn';
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError('');
      try {
        const token = localStorage.getItem('token');

        if (!token) {
          setError('No authentication token found. Please log in.');
          setLoading(false);
          return;
        }

        const res = await api.get('/dashboard/school-data');
        setDashboardData(res.data);
      } catch (err) {
        console.error('Dashboard fetch error:', err);
        const errorMessage = err.response?.data?.msg || err.response?.data?.error || 'Failed to fetch dashboard data.';
        setError(`${errorMessage} Please try logging in again.`);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    const handleClickOutside = () => {
      setProfileDropdownOpen(false);
    };

    if (profileDropdownOpen) {
      document.addEventListener('click', handleClickOutside);
    }

    return () => document.removeEventListener('click', handleClickOutside);
  }, [profileDropdownOpen]);

  const handleProfileUpdate = async (updatedData) => {
    try {
      const payload = {
        schoolName: updatedData.schoolName,
        address: updatedData.address,
        adminEmail: updatedData.adminEmail,
      };
      const res = await api.put('/profile', payload);
      setSchoolData({
        schoolName: res.data.schoolName || updatedData.schoolName,
        address: res.data.address || updatedData.address,
        adminEmail: res.data.adminEmail || updatedData.adminEmail,
        password: '',
      });
      await refreshStudentData?.();
    } catch (err) {
      console.error('Failed to update school profile:', err);
      setError(err.response?.data?.msg || 'Failed to update school profile.');
    }
  };

  const renderContent = () => {
    if (loading) {
      return (
        <Card className="flex items-center gap-3" aria-busy="true">
          <Spinner size="md" label="Loading dashboard" />
          <p className="m-0 text-base font-semibold text-text">Loading dashboard...</p>
        </Card>
      );
    }
    if (error) {
      return (
        <Alert tone="danger" title="Dashboard error">
          {error}
        </Alert>
      );
    }
    if (!dashboardData) {
      return <Alert tone="info">No data available.</Alert>;
    }

    switch (currentPage) {
      case 'dashboard':
        return (
          <DashboardContent
            schoolName={schoolData.schoolName}
            stats={dashboardData.stats}
            teachers={dashboardData.teachers}
            leaderboard={dashboardData.leaderboard}
          />
        );
      case 'teachers':
        return (
          <Card className="space-y-4">
            <h2 className="m-0 flex items-center gap-2 text-xl font-bold text-text">
              <Users size={22} aria-hidden="true" className="text-primary" />
              <span>Teachers Management</span>
            </h2>
            <Table
              caption="Teachers management"
              captionHidden
              columns={TEACHER_COLUMNS}
              rows={dashboardData.teachers || []}
              rowKey={(t, idx) => t._id || idx}
            />
          </Card>
        );
      case 'students':
        return (
          <Card className="space-y-4">
            <h2 className="m-0 flex items-center gap-2 text-xl font-bold text-text">
              <User size={22} aria-hidden="true" className="text-primary" />
              <span>Students Management</span>
            </h2>
            <Table
              caption="Students management"
              captionHidden
              columns={STUDENT_COLUMNS}
              rows={dashboardData.students || []}
              rowKey={(s, idx) => s._id || idx}
            />
          </Card>
        );
      case 'leaderboard':
        return (
          <Card className="space-y-4">
            <h2 className="m-0 flex items-center gap-2 text-xl font-bold text-text">
              <Award size={22} aria-hidden="true" className="text-primary" />
              <span>School Leaderboard</span>
            </h2>
            <Table
              caption="School leaderboard"
              captionHidden
              columns={LEADERBOARD_COLUMNS}
              rows={dashboardData.leaderboard || []}
              rowKey={(s, idx) => s._id || idx}
            />
          </Card>
        );
      case 'profile':
        return <ProfileSection schoolData={schoolData} onUpdate={handleProfileUpdate} />;
      default:
        return (
          <DashboardContent
            schoolName={schoolData.schoolName}
            stats={dashboardData.stats}
            teachers={dashboardData.teachers}
            leaderboard={dashboardData.leaderboard}
          />
        );
    }
  };

  return (
    <div className="flex min-h-dvh bg-bg text-text overflow-x-clip">
      <a
        href="#school-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-toast focus:rounded-control focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-on-primary"
      >
        Skip to main content
      </a>

      <Sidebar
        isOpen={sidebarOpen}
        currentPage={currentPage}
        onPageChange={(page) => {
          setCurrentPage(page);
          setSidebarOpen(false);
        }}
        onLogout={handleLogout}
        onClose={() => setSidebarOpen(false)}
        schoolName={schoolData.schoolName}
      />

      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-dropdown bg-scrim/55 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-sticky flex items-center justify-between gap-3 border-b border-border-subtle bg-surface px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-border-subtle bg-surface text-text hover:bg-surface-muted lg:hidden"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <h1 className="m-0 text-xl font-bold capitalize text-text sm:text-2xl">
              {currentPage}
            </h1>
          </div>

          <div className="relative flex items-center gap-2">
            <Badge tone="primary" className="hidden sm:inline-flex">
              {schoolData.schoolName}
            </Badge>
            <button
              type="button"
              aria-expanded={profileDropdownOpen}
              aria-haspopup="menu"
              onClick={(e) => {
                e.stopPropagation();
                setProfileDropdownOpen(!profileDropdownOpen);
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-control border border-border-subtle bg-surface px-3 py-2 text-sm font-semibold text-text hover:bg-surface-muted"
            >
              <UserCircle size={20} aria-hidden="true" />
              <span>Admin</span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={profileDropdownOpen ? 'rotate-180 transition-transform' : 'transition-transform'}
              />
            </button>

            {profileDropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-dropdown mt-2 w-48 rounded-card border border-border-subtle bg-surface p-1.5 shadow-eco-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentPage('profile');
                    setProfileDropdownOpen(false);
                    setSidebarOpen(false);
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-control px-3 py-2 text-left text-sm font-medium text-text hover:bg-surface-muted"
                >
                  <Settings size={16} aria-hidden="true" />
                  <span>Edit Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLogout();
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-control px-3 py-2 text-left text-sm font-medium text-danger hover:bg-danger-soft"
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <main id="school-main" tabIndex={-1} className="flex-1 p-4 focus:outline-none sm:p-6">
          <div className="mx-auto max-w-6xl">{renderContent()}</div>
        </main>
      </div>
    </div>
  );
};

export default SchoolDashboard;
