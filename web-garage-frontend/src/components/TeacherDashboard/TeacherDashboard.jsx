import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Settings } from 'lucide-react';
import api from '../../utils/api';
import TaskForm from '../TaskForm/TaskForm';
import AnalyticsChart from '../AnalyticsChart/AnalyticsChart';
import TeacherProfile from '../TeacherProfile/TeacherProfile';
import { TeacherTasksPanel } from '../../pages/tasks/TeacherTasksPanel';
import { TeacherReviewQueue } from '../../pages/tasks/TeacherReviewQueue';
import {
  createTask,
  fetchTeacherSubmissions,
  fetchTeacherTasks,
  updateTask,
} from '../../pages/tasks/tasksApi';
import { AppShell } from '../layout/AppShell';
import { Alert, Button, Card, EmptyState, Input, PageHeader, Skeleton, Spinner, Tabs } from '../ui';

const TeacherDashboard = () => {
  const navigate = useNavigate();

  const [teacher, setTeacher] = useState(null);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [allTasks, setAllTasks] = useState([]);
  const [allSubmissions, setAllSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('tasks');
  const [queueTaskFilter, setQueueTaskFilter] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadWorkspaceData = useCallback(async (teacherSchool) => {
    setDataLoading(true);
    try {
      const [classesRes, tasksList, subsList] = await Promise.all([
        api.get('/classes', { params: { school: teacherSchool } }),
        fetchTeacherTasks(),
        fetchTeacherSubmissions(),
      ]);
      const list = Array.isArray(classesRes.data) ? classesRes.data : [];
      setClasses(list);
      setAllTasks(tasksList);
      setAllSubmissions(subsList);
      setSelectedClassId((prev) => {
        if (prev && list.some((c) => String(c._id) === String(prev))) return prev;
        return list[0]?._id || '';
      });
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const fetchDashboardData = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      try {
        const profileRes = await api.get('/profile');
        setTeacher(profileRes.data);
        await loadWorkspaceData(profileRes.data.school);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
        setError('Could not load dashboard data. Your session may have expired.');
        if (err.response?.status === 401) {
          navigate('/login');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [loadWorkspaceData, navigate]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const selectedClass = useMemo(
    () => classes.find((c) => String(c._id) === String(selectedClassId)) || null,
    [classes, selectedClassId]
  );

  const classTasks = useMemo(() => {
    if (!selectedClass) return allTasks;
    return allTasks.filter((t) => String(t.classId) === String(selectedClass._id));
  }, [allTasks, selectedClass]);

  const pendingReviewCount = useMemo(
    () =>
      allSubmissions.filter((s) => s.status === 'submitted' || s.status === 'pending').length,
    [allSubmissions]
  );

  const handleSaveTask = async (taskData, taskId) => {
    try {
      if (taskId) {
        await updateTask(taskId, taskData);
        setEditingTask(null);
        setBanner({ tone: 'success', text: 'Task updated successfully!' });
      } else {
        await createTask(taskData);
        setShowTaskForm(false);
        setBanner({
          tone: 'success',
          text: taskData.status === 'draft' ? 'Draft saved!' : 'Task published to class!',
        });
      }
      if (teacher?.school) {
        await loadWorkspaceData(teacher.school);
      }
    } catch (err) {
      setBanner({
        tone: 'danger',
        text: err?.response?.data?.error || 'Failed to save task. Please try again.',
      });
    }
  };

  const handleAddClass = async (classData) => {
    if (!classData || !classData.name) {
      setBanner({ tone: 'danger', text: 'Please provide a name for the new class.' });
      return;
    }
    try {
      const response = await api.post('/classes', { name: classData.name });
      const newClassFromServer = response.data;
      setBanner({ tone: 'success', text: `Class '${classData.name}' created successfully!` });
      if (teacher?.school) {
        await loadWorkspaceData(teacher.school);
      }
      setSelectedClassId(newClassFromServer._id);
    } catch {
      setBanner({ tone: 'danger', text: 'Failed to create class. Please try again.' });
    }
  };

  const handleUpdateTeacher = async (updatedProfile) => {
    try {
      const res = await api.put('/profile', {
        name: updatedProfile.name,
        email: updatedProfile.email,
        school: updatedProfile.school,
      });
      setTeacher(res.data);
      setBanner({ tone: 'success', text: 'Teacher profile updated successfully!' });
    } catch {
      setBanner({ tone: 'danger', text: 'Failed to update teacher profile.' });
    }
  };

  const teacherNav = [
    {
      label: 'Profile & Settings',
      icon: <Settings size={18} />,
      onClick: () => setShowProfile(true),
    },
    {
      label: 'Sign Out',
      icon: <LogOut size={18} />,
      onClick: handleLogout,
      variant: 'danger',
    },
  ];

  if (loading) {
    return (
      <AppShell pageTitle="Teacher Dashboard" brandTo="/teacher-dashboard" navItems={teacherNav}>
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6" aria-busy="true">
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <Spinner size="md" label="Loading dashboard" />
              <p className="m-0 text-base font-semibold">Loading Dashboard...</p>
            </div>
            <Skeleton variant="card" />
          </Card>
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell pageTitle="Teacher Dashboard" brandTo="/teacher-dashboard" navItems={teacherNav}>
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <Alert tone="danger" title="Dashboard error">
            {error}
          </Alert>
        </div>
      </AppShell>
    );
  }

  if (!teacher) {
    return (
      <AppShell pageTitle="Teacher Dashboard" brandTo="/teacher-dashboard" navItems={teacherNav}>
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <Alert tone="warning">Could not load teacher data. Please log in again.</Alert>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell pageTitle="Teacher Dashboard" brandTo="/teacher-dashboard" navItems={teacherNav}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          title="Teacher Dashboard"
          subtitle={`Manage tasks, review submissions, and track analytics for ${teacher.school || 'your school'}.`}
          actions={
            <div className="w-full sm:w-64">
              <Input
                as="select"
                id="class-select"
                label="Active Class"
                value={selectedClass?._id || ''}
                onChange={(e) => setSelectedClassId(e.target.value)}
              >
                <option value="" disabled>
                  Choose a class...
                </option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.students?.length || 0} students)
                  </option>
                ))}
              </Input>
            </div>
          }
        />

        {banner && (
          <Alert tone={banner.tone} onDismiss={() => setBanner(null)}>
            {banner.text}
          </Alert>
        )}

        {selectedClass ? (
          <Tabs
            label="Teacher workspace"
            activeId={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: 'tasks',
                label: `Tasks (${classTasks.length})`,
                content: (
                  <TeacherTasksPanel
                    tasks={classTasks}
                    classes={classes}
                    loading={dataLoading}
                    onCreateNew={() => setShowTaskForm(true)}
                    onEditTask={(task) => setEditingTask(task)}
                    onOpenReviewForTask={(taskId) => {
                      setQueueTaskFilter(taskId);
                      setActiveTab('submissions');
                    }}
                    onTasksChanged={() => loadWorkspaceData(teacher.school)}
                  />
                ),
              },
              {
                id: 'submissions',
                label: `To Review (${pendingReviewCount})`,
                content: (
                  <TeacherReviewQueue
                    key={queueTaskFilter || 'all'}
                    submissions={allSubmissions}
                    classes={classes}
                    tasks={allTasks}
                    loading={dataLoading}
                    initialTaskFilter={queueTaskFilter}
                    onRefresh={() => loadWorkspaceData(teacher.school)}
                  />
                ),
              },
              {
                id: 'analytics',
                label: 'Analytics',
                content: (
                  <AnalyticsChart
                    submissions={selectedClass.submissions || []}
                    students={selectedClass.students || []}
                    tasks={classTasks}
                  />
                ),
              },
            ]}
          />
        ) : (
          <EmptyState
            title="Please select a class to view details."
            description="If you don't have any classes yet, add one from your teacher profile."
            action={
              <Button variant="primary" onClick={() => setShowProfile(true)}>
                Open Profile &amp; Add Class
              </Button>
            }
          />
        )}
      </div>

      {showTaskForm && (
        <TaskForm
          onSubmit={handleSaveTask}
          onClose={() => setShowTaskForm(false)}
          students={selectedClass?.students || []}
          classes={classes}
          selectedClassId={selectedClass?._id || ''}
        />
      )}
      {editingTask && (
        <TaskForm
          onSubmit={handleSaveTask}
          onClose={() => setEditingTask(null)}
          students={selectedClass?.students || []}
          classes={classes}
          selectedClassId={editingTask.classId || selectedClass?._id || ''}
          initialData={editingTask}
        />
      )}
      {showProfile && (
        <TeacherProfile
          teacher={teacher}
          onClose={() => setShowProfile(false)}
          onUpdate={handleUpdateTeacher}
          onAddClass={handleAddClass}
        />
      )}
    </AppShell>
  );
};

export default TeacherDashboard;
