import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import styles from './SchoolSignUp.module.css';

const SchoolSignUp = () => {
  const [formData, setFormData] = useState({
    schoolName: '',
    address: '',
    adminEmail: '',
    password: '',
    confirmPassword: ''
  });
  
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.schoolName) newErrors.schoolName = 'School name is required.';
    if (!formData.address) newErrors.address = 'Address is required.';
    if (!formData.adminEmail) newErrors.adminEmail = 'Admin email is required.';
    if (formData.password.length < 6) newErrors.password = 'Password must be at least 6 characters.';
    if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = 'Passwords do not match.';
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

            const response = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/auth/register/school`, payload);
            
            alert('School registration successful! Please log in.');
            navigate('/login?role=school_admin');

        } catch (error) {
            const errorMessage = error.response?.data?.message || 'An unknown registration error occurred.';
            console.error('Registration failed:', error);
            alert(`Registration failed: ${errorMessage}`);
        }
    }
  };

  return (
    <div className={styles.pageContainer}>
      <div className={styles.formContainer}>
        <h2 className={styles.title}>Register Your School</h2>
        <p className={styles.subtitle}>Create an admin account to manage teachers and students.</p>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="schoolName">School Name</label>
            <input type="text" id="schoolName" name="schoolName" className={styles.formInput} value={formData.schoolName} onChange={handleChange} required />
            {errors.schoolName && <span style={{color: '#ef4444', fontSize: '0.8rem'}}>{errors.schoolName}</span>}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="address">School Address</label>
            <input type="text" id="address" name="address" className={styles.formInput} value={formData.address} onChange={handleChange} required />
            {errors.address && <span style={{color: '#ef4444', fontSize: '0.8rem'}}>{errors.address}</span>}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="adminEmail">Administrator Email</label>
            <input type="email" id="adminEmail" name="adminEmail" className={styles.formInput} value={formData.adminEmail} onChange={handleChange} required />
            {errors.adminEmail && <span style={{color: '#ef4444', fontSize: '0.8rem'}}>{errors.adminEmail}</span>}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="password">Password</label>
            <input type="password" id="password" name="password" className={styles.formInput} value={formData.password} onChange={handleChange} minLength="6" required />
            {errors.password && <span style={{color: '#ef4444', fontSize: '0.8rem'}}>{errors.password}</span>}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="confirmPassword">Confirm Password</label>
            <input type="password" id="confirmPassword" name="confirmPassword" className={styles.formInput} value={formData.confirmPassword} onChange={handleChange} minLength="6" required />
            {errors.confirmPassword && <span style={{color: '#ef4444', fontSize: '0.8rem'}}>{errors.confirmPassword}</span>}
          </div>

          <button type="submit" className={styles.submitButton}>Create Account</button>
        </form>

        <p className={styles.switchLink}>
          Already registered? <Link to="/login?role=school_admin">Log In</Link>
        </p>
      </div>
    </div>
  );
};

export default SchoolSignUp;
