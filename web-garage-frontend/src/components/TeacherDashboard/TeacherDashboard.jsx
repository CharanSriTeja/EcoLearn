import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Edit2, Trash2 } from 'lucide-react';

// Import all your components
import styles from './TeacherDashboard.module.css';
import TaskForm from '../TaskForm/TaskForm';
import SubmissionModal from '../SubmissionModal/SubmissionModal';
import AnalyticsChart from '../AnalyticsChart/AnalyticsChart';
import TeacherProfile from '../TeacherProfile/TeacherProfile';

const TeacherDashboard = () => {
  const navigate = useNavigate();

  // --- STATE MANAGEMENT ---
  const [teacher, setTeacher] = useState(null);
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // UI State
  const [activeTab, setActiveTab] = useState('tasks');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [modalSubmission, setModalSubmission] = useState(null);
  const [showProfile, setShowProfile] = useState(false);

  // --- DATA FETCHING ---
  useEffect(() => {
    const fetchDashboardData = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }
      
      try {
        // Fetch the teacher's profile and their associated classes
        const profileRes = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/profile`, {
          headers: { 'x-auth-token': token }
        });
        setTeacher(profileRes.data);
        const teacherSchool = profileRes.data.school;

        const classesRes = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/classes?school=${teacherSchool}`, {
          headers: { 'x-auth-token': token }
        });
        setClasses(classesRes.data);

        // Auto-select the first class if any exist
        if (classesRes.data.length > 0) {
          setSelectedClass(classesRes.data[0]);
        }
      } catch (err) {
        console.error("Failed to load dashboard data:", err);
        setError("Could not load dashboard data. Your session may have expired.");
        if (err.response?.status === 401) {
          navigate('/login');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [navigate]);

  // --- HANDLER FUNCTIONS ---

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const handleClassChange = (classId) => {
    const newClass = classes.find(c => c._id === classId); // Use _id to match MongoDB
    setSelectedClass(newClass);
  };

  const handleCreateTask = async (taskData, taskId) => {
    if (!selectedClass) {
      alert("Please select a class first.");
      return;
    }
    const token = localStorage.getItem('token');
    try {
      if (taskId) {
        // Edit existing task
        const payload = { ...taskData };
        const res = await axios.put(`${import.meta.env.VITE_API_BASE_URL}/tasks/${taskId}`, payload, {
          headers: { 'x-auth-token': token }
        });
        const updatedTask = res.data;

        const updatedClasses = classes.map(c => {
          if (c._id === selectedClass._id) {
            return { ...c, tasks: (c.tasks || []).map(t => t._id === taskId ? updatedTask : t) };
          }
          return c;
        });
        setClasses(updatedClasses);
        setSelectedClass(updatedClasses.find(c => c._id === selectedClass._id));
        setEditingTask(null);
        alert('Task updated successfully!');
      } else {
        // Create new task
        const payload = { ...taskData, classId: selectedClass._id };
        const res = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/tasks`, payload, {
          headers: { 'x-auth-token': token }
        });
        const savedTask = res.data;

        const updatedClasses = classes.map(c => {
          if (c._id === selectedClass._id) {
            return { ...c, tasks: [...(c.tasks || []), savedTask] };
          }
          return c;
        });
        setClasses(updatedClasses);
        setSelectedClass(updatedClasses.find(c => c._id === selectedClass._id));
        setShowTaskForm(false);
        alert('Task created successfully!');
      }
    } catch (error) {
      alert('Failed to save task. Please try again.');
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm("Are you sure you want to delete this task?")) return;
    const token = localStorage.getItem('token');
    try {
      await axios.delete(`${import.meta.env.VITE_API_BASE_URL}/tasks/${taskId}`, {
        headers: { 'x-auth-token': token }
      });
      const updatedClasses = classes.map(c => {
        if (c._id === selectedClass._id) {
          return { ...c, tasks: (c.tasks || []).filter(t => t._id !== taskId) };
        }
        return c;
      });
      setClasses(updatedClasses);
      setSelectedClass(updatedClasses.find(c => c._id === selectedClass._id));
      alert('Task deleted successfully!');
    } catch (error) {
       alert('Failed to delete task. Please try again.');
    }
  };

  const handleAddClass = async (classData) => {
    if (!classData || !classData.name) {
      alert("Please provide a name for the new class.");
      return;
    }
    const token = localStorage.getItem('token');
    try {
      const config = { headers: { 'x-auth-token': token } };
      const payload = { name: classData.name };
      const response = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/classes`, payload, config);
      const newClassFromServer = response.data;

      setClasses(prevClasses => [...prevClasses, newClassFromServer]);
      alert(`Class '${classData.name}' created successfully!`);
    } catch (error) {
      alert('Failed to create class. Please try again.');
    }
  };
  
  const handleUpdateSubmission = async (submissionId, status, score = null, feedback = '') => {
    const token = localStorage.getItem('token');
    try {
      const res = await axios.put(`${import.meta.env.VITE_API_BASE_URL}/submissions/${submissionId}`, { status, score, feedback }, {
        headers: { 'x-auth-token': token }
      });
      const updatedSub = res.data;
      
      const updatedClasses = classes.map(c => {
        if (c._id === selectedClass._id) {
          return { ...c, submissions: (c.submissions || []).map(s => s._id === submissionId ? { ...s, status, score, feedback } : s) };
        }
        return c;
      });
      setClasses(updatedClasses);
      setSelectedClass(updatedClasses.find(c => c._id === selectedClass._id));
      setModalSubmission(null);
      alert('Submission updated!');
    } catch (err) {
      alert('Failed to update submission.');
    }
  };
  const handleUpdateTeacher = (updatedTeacher) => { /* ... */ };
  const openLeaderboard = () => { /* ... */ };

  // --- DERIVED STATE (SAFE GUARDS) ---
  const pendingSubmissions = (selectedClass?.submissions || []).filter(s => s.status === 'pending');
  const reviewedSubmissions = (selectedClass?.submissions || []).filter(s => s.status === 'reviewed');
  const tasks = selectedClass?.tasks || [];
  const badges = selectedClass?.badges || [];

  // --- RENDER LOGIC ---

  if (loading) {
    return <div className={styles.placeholder}>Loading Dashboard...</div>;
  }
  if (error) {
    return <div className={styles.placeholder} style={{ color: 'red' }}>{error}</div>;
  }
  if (!teacher) {
    return <div className={styles.placeholder}>Could not load teacher data. Please log in again.</div>;
  }

  return (
    <div className={styles.dashboard}>
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <h1>Teacher Dashboard</h1>
          <div className={styles.headerActions}>
            <button className={styles.profileTextBtn} onClick={() => setShowProfile(true)}>
              Profile & Settings
            </button>
            <button className={styles.logoutTextBtn} onClick={handleLogout}>
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.classSelector}>
          <label htmlFor="class-select">Select Class:</label>
          <select id="class-select" className={styles.select} value={selectedClass?._id || ''} onChange={(e) => handleClassChange(e.target.value)}>
            <option value="" disabled>Choose a class...</option>
            {classes.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </div>

        {selectedClass ? (
          <>
            <div className={styles.gamificationSection}>
              {/* ... Your gamification JSX ... */}
            </div>

            <div className={styles.tabs}>
              <button className={`${styles.tab} ${activeTab === 'tasks' ? styles.activeTab : ''}`} onClick={() => setActiveTab('tasks')}>Tasks</button>
              <button className={`${styles.tab} ${activeTab === 'submissions' ? styles.activeTab : ''}`} onClick={() => setActiveTab('submissions')}>Submissions</button>
              <button className={`${styles.tab} ${activeTab === 'analytics' ? styles.activeTab : ''}`} onClick={() => setActiveTab('analytics')}>Analytics</button>
            </div>

            {activeTab === 'tasks' && (
              <div className={styles.tabContent}>
                <div className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h3>Active Tasks ({tasks.length})</h3>
                    <button className={styles.primaryBtn} onClick={() => setShowTaskForm(true)}>Create New Task</button>
                  </div>
                  <div className={styles.tasksList}>
                    {tasks.length === 0 ? <p>No tasks assigned yet.</p> : tasks.map(task => (
                      <div key={task._id} className={styles.taskItem}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                          <h4 style={{ margin: 0 }}>{task.title}</h4>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button onClick={() => setEditingTask(task)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563' }} title="Edit Task"><Edit2 size={16} /></button>
                            <button onClick={() => handleDeleteTask(task._id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444' }} title="Delete Task"><Trash2 size={16} /></button>
                          </div>
                        </div>
                        <p style={{ marginTop: 0 }}>{task.description}</p>
                        <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                        <span style={{ marginLeft: '1rem' }}>Points: {task.points}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'submissions' && (
              <div className={styles.tabContent}>
                <div className={styles.card}>
                  <div className={styles.cardHeader}>
                    <h3>Pending Submissions ({pendingSubmissions.length})</h3>
                  </div>
                  <div className={styles.tasksList}>
                    {pendingSubmissions.length === 0 ? <p>No pending submissions.</p> : pendingSubmissions.map(sub => (
                      <div key={sub._id} className={styles.taskItem}>
                        <h4>From: {sub.student?.name || 'Unknown Student'}</h4>
                        <p><strong>Content:</strong> {sub.content}</p>
                        <span>Submitted: {new Date(sub.submittedDate || sub.createdAt).toLocaleDateString()}</span>
                        <button onClick={() => setModalSubmission(sub)} className={styles.primaryBtn} style={{marginTop: '0.5rem'}}>Review</button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={styles.card} style={{marginTop: '2rem'}}>
                  <div className={styles.cardHeader}>
                    <h3>Reviewed Submissions ({reviewedSubmissions.length})</h3>
                  </div>
                  <div className={styles.tasksList}>
                    {reviewedSubmissions.length === 0 ? <p>No reviewed submissions.</p> : reviewedSubmissions.map(sub => (
                      <div key={sub._id} className={styles.taskItem}>
                        <h4>From: {sub.student?.name || 'Unknown Student'}</h4>
                        <p><strong>Content:</strong> {sub.content}</p>
                        <span>Status: {sub.status} | Score: {sub.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'analytics' && (
              <div className={styles.tabContent}>
                <AnalyticsChart submissions={selectedClass.submissions || []} students={selectedClass.students || []} tasks={tasks} />
              </div>
            )}
          </>
        ) : (
          <div className={styles.placeholder}>
            <h3>Please select a class to view details.</h3>
            <p>If you don't have any classes, you can add one from your profile.</p>
          </div>
        )}
      </main>

      {/* Modals */}
      {showTaskForm && (
        <TaskForm onSubmit={handleCreateTask} onClose={() => setShowTaskForm(false)} students={selectedClass?.students || []} />
      )}
      {editingTask && (
        <TaskForm onSubmit={handleCreateTask} onClose={() => setEditingTask(null)} students={selectedClass?.students || []} initialData={editingTask} />
      )}
      {modalSubmission && (
        <SubmissionModal submission={modalSubmission} onClose={() => setModalSubmission(null)} onUpdate={handleUpdateSubmission} />
      )}
      {showProfile && (
        <TeacherProfile teacher={teacher} onClose={() => setShowProfile(false)} onUpdate={handleUpdateTeacher} onAddClass={handleAddClass} />
      )}
    </div>
  );
};

export default TeacherDashboard;
