import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Trophy, Target, Award, Leaf, Zap, Globe, ArrowRight } from 'lucide-react';
import styles from './LandingPage.module.css';

const FeatureCard = ({ icon, title, description, delay }) => (
  <div className={styles.featureCard} style={{ animationDelay: `${delay}s` }}>
    <div className={styles.featureIconWrapper}>
      {icon}
    </div>
    <h3 className={styles.featureTitle}>{title}</h3>
    <p className={styles.featureDesc}>{description}</p>
  </div>
);

const LandingPage = () => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className={styles.pageContainer}>
      {/* Dynamic Background Elements */}
      <div className={styles.bgBlob1}></div>
      <div className={styles.bgBlob2}></div>
      <div className={styles.bgBlob3}></div>

      {/* Floating Navbar */}
      <nav className={`${styles.navbar} ${scrolled ? styles.navbarScrolled : ''}`}>
        <div className={styles.navContainer}>
          <div className={styles.logo}>
            <Leaf className={styles.logoIcon} size={28} />
            <span>EcoLearn</span>
          </div>
          <div className={styles.navLinks}>
            <Link to="/login" className={styles.navLink}>Login</Link>
            <Link to="/signup/student" className={styles.navBtn}>Get Started</Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <header className={styles.heroSection}>
        <div className={styles.container}>
          <div className={styles.heroContent}>
            <div className={styles.heroBadge}>
              <Zap size={16} className={styles.badgeIcon} />
              <span>Join 10,000+ students saving the planet</span>
            </div>
            
            <h1 className={styles.heroTitle}>
              Learn. Play. Act. <br/>
              <span className={styles.heroTitleGradient}>Save the Planet.</span>
            </h1>
            
            <p className={styles.heroSubtitle}>
              Turn environmental education into real-world action. Take interactive quizzes, complete real-life sustainability challenges, and compete with schools worldwide.
            </p>
            
            <div className={styles.heroActions}>
              <Link to="/login" className={`${styles.btn} ${styles.btnPrimary}`}>
                Sign In to Dashboard <ArrowRight size={18} />
              </Link>
              <Link to="/signup/student" className={`${styles.btn} ${styles.btnSecondary}`}>
                Create an Account
              </Link>
            </div>
          </div>
          
          <div className={styles.heroVisual}>
            <div className={styles.glassCard}>
              <div className={styles.statsRow}>
                <div className={styles.statItem}>
                  <Globe size={24} className={styles.statIcon} />
                  <span className={styles.statValue}>1.2M</span>
                  <span className={styles.statLabel}>CO₂ Saved (kg)</span>
                </div>
                <div className={styles.statItem}>
                  <Target size={24} className={styles.statIcon} />
                  <span className={styles.statValue}>45K</span>
                  <span className={styles.statLabel}>Tasks Done</span>
                </div>
              </div>
              <div className={styles.mockupImage}>
                {/* Visual placeholder for app UI mockup */}
                <div className={styles.mockupHeader}>
                  <div className={styles.mockupDot}></div>
                  <div className={styles.mockupDot}></div>
                  <div className={styles.mockupDot}></div>
                </div>
                <div className={styles.mockupBody}>
                  <div className={styles.mockupLine}></div>
                  <div className={styles.mockupLine}></div>
                  <div className={styles.mockupLineShort}></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Features Section */}
      <section className={styles.featuresSection}>
        <div className={styles.container}>
          <div className={styles.sectionHeader}>
            <h2>How You'll Make a Difference</h2>
            <p>Our platform combines gamified learning with actionable tasks to create a real-world environmental impact.</p>
          </div>
          
          <div className={styles.featuresGrid}>
            <FeatureCard
              delay={0.1}
              icon={<BookOpen size={32} />}
              title="Interactive Learning"
              description="Test your eco-knowledge on topics from biodiversity to renewable energy with fun mini-games."
            />
            <FeatureCard
              delay={0.2}
              icon={<Target size={32} />}
              title="Real-World Action"
              description="Take on impactful tasks like starting a recycling program, planting a tree, or saving energy at home."
            />
            <FeatureCard
              delay={0.3}
              icon={<Trophy size={32} />}
              title="Global Leaderboards"
              description="Compete with friends and rival schools to see who can generate the most Eco Points."
            />
            <FeatureCard
              delay={0.4}
              icon={<Award size={32} />}
              title="Earn Rewards"
              description="Unlock exclusive badges, level up your profile, and spend points in the Eco Store."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerTop}>
            <div className={styles.footerBrand}>
              <Leaf size={24} className={styles.logoIcon} />
              <span>EcoLearn</span>
            </div>
            <div className={styles.footerLinks}>
              <Link to="/">About Us</Link>
              <Link to="/">Contact</Link>
              <Link to="/">Privacy Policy</Link>
              <Link to="/">Terms of Service</Link>
            </div>
          </div>
          <div className={styles.footerBottom}>
            <p>&copy; {new Date().getFullYear()} EcoLearn Platform. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;