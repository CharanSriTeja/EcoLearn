import React from 'react';
import { Link } from 'react-router-dom';
import { User, BookOpen, Building } from 'lucide-react';
import styles from './RoleSelection.module.css';

const RoleSelection = () => {
  return (
    <div className={styles.pageContainer}>
      <div className={styles.container}>
        <h2 className={styles.title}>Create an Account</h2>
        <p className={styles.subtitle}>Choose your role to get started with EcoLearn</p>
        
        <div className={styles.cardsContainer}>
          <Link to="/signup/student" className={styles.roleCard}>
            <div className={styles.iconWrapper}>
              <User size={48} className={styles.icon} />
            </div>
            <h3 className={styles.roleTitle}>Student</h3>
            <p className={styles.roleDesc}>Join classes, complete eco-tasks, and earn points.</p>
          </Link>
          
          <Link to="/signup/teacher" className={styles.roleCard}>
            <div className={styles.iconWrapper}>
              <BookOpen size={48} className={styles.icon} />
            </div>
            <h3 className={styles.roleTitle}>Teacher</h3>
            <p className={styles.roleDesc}>Manage your classes and track student progress.</p>
          </Link>
          
          <Link to="/signup/school" className={styles.roleCard}>
            <div className={styles.iconWrapper}>
              <Building size={48} className={styles.icon} />
            </div>
            <h3 className={styles.roleTitle}>School Admin</h3>
            <p className={styles.roleDesc}>Register your institution and monitor school-wide impact.</p>
          </Link>
        </div>
        
        <p className={styles.loginLink}>
          Already have an account? <Link to="/login">Log In</Link>
        </p>
      </div>
    </div>
  );
};

export default RoleSelection;
