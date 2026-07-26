import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Award, Star } from 'lucide-react';
import styles from './GameWrapper.module.css';

const GameWrapper = ({ title, children, isComplete, pointsEarned, onDashboardReturn }) => {
  const navigate = useNavigate();
  const [showReward, setShowReward] = useState(false);

  useEffect(() => {
    if (isComplete) {
      setShowReward(true);
      // Play a sound effect or trigger confetti here if desired
    }
  }, [isComplete]);

  const handleBack = () => {
    if (onDashboardReturn) {
      onDashboardReturn();
    } else {
      navigate('/student-dashboard');
    }
  };

  return (
    <div className={styles.gameWrapper}>
      <header className={styles.gameHeader}>
        <button className={styles.backBtn} onClick={handleBack}>
          <ArrowLeft size={20} />
          <span>Back to Dashboard</span>
        </button>
        <h2 className={styles.gameTitle}>{title}</h2>
        <div className={styles.headerSpacer}></div>
      </header>

      <main className={styles.gameContent}>
        {children}
      </main>

      {showReward && (
        <div className={styles.rewardOverlay}>
          <div className={styles.rewardCard}>
            <div className={styles.starsContainer}>
              <Star className={styles.starIcon} size={48} fill="#fbbf24" color="#fbbf24" />
              <Star className={styles.starIcon} size={64} fill="#fbbf24" color="#fbbf24" style={{ marginTop: '-20px' }} />
              <Star className={styles.starIcon} size={48} fill="#fbbf24" color="#fbbf24" />
            </div>
            <h2 className={styles.rewardTitle}>Level Complete!</h2>
            {pointsEarned && (
              <div className={styles.pointsBadge}>
                <Award size={24} />
                <span>+{pointsEarned} Eco Points!</span>
              </div>
            )}
            <button className={styles.returnBtn} onClick={handleBack}>
              Return to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GameWrapper;
