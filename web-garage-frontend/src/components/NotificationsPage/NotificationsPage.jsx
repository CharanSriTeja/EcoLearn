import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ArrowLeft, Calendar, Zap, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import UserContext from '../../context/UserContext';
import styles from './NotificationsPage.module.css';

const NotificationsPage = () => {
  const { studentData } = useContext(UserContext);
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (studentData?._id) {
      const fetchNotifications = async () => {
        setLoading(true);
        try {
          const token = localStorage.getItem('token') || localStorage.getItem('userToken');
          const response = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/tasks/student/${studentData._id}`, {
            headers: { 'x-auth-token': token }
          });
          
          const assignedTasks = response.data;
          // Filter tasks due today or overdue
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          
          const urgentTasks = assignedTasks.filter(task => {
            const d = new Date(task.dueDate);
            d.setHours(0, 0, 0, 0);
            return d.getTime() <= today.getTime();
          });

          setNotifications(urgentTasks);
        } catch (error) {
          console.error("Error fetching tasks for notifications:", error);
        } finally {
          setLoading(false);
        }
      };
      fetchNotifications();
    }
  }, [studentData]);

  return (
    <div className={styles.pageContainer}>
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <button onClick={() => navigate('/student-dashboard')} className={styles.backBtn}>
            <ArrowLeft size={20} />
            <span>Back to Dashboard</span>
          </button>
          <h1 className={styles.title}>
            <Bell size={28} />
            Your Notifications
          </h1>
          <div style={{ width: '150px' }}></div> {/* Spacer */}
        </div>
      </header>

      <main className={styles.mainContent}>
        <div className={styles.notificationsList}>
          {loading ? (
            <div className={styles.loadingState}>
              <div className={styles.spinner}></div>
              <p>Loading your notifications...</p>
            </div>
          ) : notifications.length > 0 ? (
            notifications.map(task => {
              const dueDate = new Date(task.dueDate);
              const today = new Date();
              today.setHours(0,0,0,0);
              dueDate.setHours(0,0,0,0);
              const isOverdue = dueDate < today;

              return (
                <div key={task._id} className={`${styles.notificationCard} ${isOverdue ? styles.overdue : styles.dueToday}`}>
                  <div className={styles.iconWrapper}>
                    <AlertTriangle size={24} />
                  </div>
                  <div className={styles.content}>
                    <div className={styles.headerRow}>
                      <h3>{isOverdue ? 'Overdue Task' : 'Task Due Today'}</h3>
                      <span className={styles.date}>{dueDate.toLocaleDateString()}</span>
                    </div>
                    <h4 className={styles.taskTitle}>{task.title}</h4>
                    <p className={styles.taskDesc}>{task.description}</p>
                    <div className={styles.metaInfo}>
                      <span className={styles.points}><Zap size={14} /> {task.points} Eco Points at stake</span>
                    </div>
                  </div>
                  <button onClick={() => navigate('/student-dashboard')} className={styles.actionBtn}>
                    Go Complete It
                  </button>
                </div>
              );
            })
          ) : (
            <div className={styles.emptyState}>
              <Bell size={48} color="#9ca3af" />
              <h3>All caught up!</h3>
              <p>You have no urgent tasks or notifications right now.</p>
              <button onClick={() => navigate('/student-dashboard')} className={styles.returnBtn}>
                Return to Dashboard
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default NotificationsPage;
