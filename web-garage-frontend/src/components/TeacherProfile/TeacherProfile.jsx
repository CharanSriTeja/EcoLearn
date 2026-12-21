import React, { useState } from 'react';
import { Badge, Button, Card, Input, Modal, Tabs } from '../ui';

const TeacherProfile = ({ teacher, onClose, onUpdate, onAddClass }) => {
  const [activeTab, setActiveTab] = useState('profile');
  const [profileData, setProfileData] = useState({
    name: teacher.name || '',
    email: teacher.email || '',
    phone: teacher.phone || '',
    school: teacher.school || '',
    subject: teacher.subject || '',
    experience: teacher.experience || '',
    bio: teacher.bio || '',
  });

  const [newClass, setNewClass] = useState({
    name: '',
    grade: '',
    section: '',
    academicYear: new Date().getFullYear() + '-' + (new Date().getFullYear() + 1),
    maxStudents: 40,
  });

  const [errors, setErrors] = useState({});
  const [isEditing, setIsEditing] = useState(false);

  const handleProfileChange = (field, value) => {
    setProfileData((prev) => ({
      ...prev,
      [field]: value,
    }));

    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: '',
      }));
    }
  };

  const handleClassChange = (field, value) => {
    setNewClass((prev) => ({
      ...prev,
      [field]: value,
    }));

    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: '',
      }));
    }
  };

  const validateProfile = () => {
    const newErrors = {};

    if (!profileData.name.trim()) {
      newErrors.name = 'Name is required';
    }

    if (!profileData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(profileData.email)) {
      newErrors.email = 'Email is invalid';
    }

    if (profileData.phone && !/^\d{10}$/.test(profileData.phone.replace(/\D/g, ''))) {
      newErrors.phone = 'Phone number should be 10 digits';
    }

    if (!profileData.school.trim()) {
      newErrors.school = 'School name is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateClass = () => {
    const newErrors = {};

    if (!newClass.name.trim()) {
      newErrors.name = 'Class name is required';
    }

    if (!newClass.grade.trim()) {
      newErrors.grade = 'Grade is required';
    }

    if (!newClass.section.trim()) {
      newErrors.section = 'Section is required';
    }

    if (!newClass.maxStudents || newClass.maxStudents < 1 || newClass.maxStudents > 100) {
      newErrors.maxStudents = 'Max students must be between 1 and 100';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveProfile = () => {
    if (validateProfile()) {
      onUpdate(profileData);
      setIsEditing(false);
    }
  };

  const handleAddClass = () => {
    if (validateClass()) {
      const classData = {
        ...newClass,
        id: Date.now(),
        teacherId: teacher.id,
        createdDate: new Date().toISOString().split('T')[0],
        students: [],
        tasks: [],
        submissions: [],
        ecoPoints: 0,
        badges: [],
      };

      onAddClass(classData);

      setNewClass({
        name: '',
        grade: '',
        section: '',
        academicYear: new Date().getFullYear() + '-' + (new Date().getFullYear() + 1),
        maxStudents: 40,
      });
    }
  };

  const currentYear = new Date().getFullYear();
  const academicYears = [
    `${currentYear}-${currentYear + 1}`,
    `${currentYear + 1}-${currentYear + 2}`,
  ];

  return (
    <Modal open onClose={onClose} title="Teacher Profile" size="lg">
      <Tabs
        label="Teacher profile sections"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'profile',
            label: 'My Profile',
            content: (
              <div className="space-y-5">
                <Card tone="muted" padding="sm" className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      aria-hidden="true"
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-on-primary"
                    >
                      {(profileData.name || 'T').charAt(0).toUpperCase()}
                    </div>
                    <div className="space-y-1">
                      <h3 className="m-0 text-lg font-bold text-text">
                        {profileData.name || 'Teacher Name'}
                      </h3>
                      <p className="m-0 text-sm text-text-muted">{profileData.email}</p>
                      <Badge tone="primary">{profileData.school}</Badge>
                    </div>
                  </div>
                  <Button
                    variant={isEditing ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => setIsEditing(!isEditing)}
                  >
                    {isEditing ? 'Cancel' : 'Edit Profile'}
                  </Button>
                </Card>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="tp-name"
                    type="text"
                    label="Full Name"
                    required
                    value={profileData.name}
                    onChange={(e) => handleProfileChange('name', e.target.value)}
                    disabled={!isEditing}
                    error={errors.name}
                  />

                  <Input
                    id="tp-email"
                    type="email"
                    label="Email Address"
                    required
                    value={profileData.email}
                    onChange={(e) => handleProfileChange('email', e.target.value)}
                    disabled={!isEditing}
                    error={errors.email}
                  />

                  <Input
                    id="tp-phone"
                    type="tel"
                    label="Phone Number"
                    inputMode="tel"
                    value={profileData.phone}
                    onChange={(e) => handleProfileChange('phone', e.target.value)}
                    disabled={!isEditing}
                    error={errors.phone}
                    placeholder="10-digit phone number"
                  />

                  <Input
                    id="tp-school"
                    type="text"
                    label="School Name"
                    required
                    value={profileData.school}
                    onChange={(e) => handleProfileChange('school', e.target.value)}
                    disabled={!isEditing}
                    error={errors.school}
                  />

                  <Input
                    as="select"
                    id="tp-subject"
                    label="Primary Subject"
                    value={profileData.subject}
                    onChange={(e) => handleProfileChange('subject', e.target.value)}
                    disabled={!isEditing}
                  >
                    <option value="">Select Subject</option>
                    <option value="Environmental Science">Environmental Science</option>
                    <option value="Biology">Biology</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Physics">Physics</option>
                    <option value="Geography">Geography</option>
                    <option value="General Science">General Science</option>
                    <option value="Other">Other</option>
                  </Input>

                  <Input
                    id="tp-experience"
                    type="number"
                    label="Years of Experience"
                    inputMode="numeric"
                    value={profileData.experience}
                    onChange={(e) => handleProfileChange('experience', e.target.value)}
                    disabled={!isEditing}
                    min={0}
                    max={50}
                  />
                </div>

                <Input
                  as="textarea"
                  id="tp-bio"
                  label="Bio"
                  value={profileData.bio}
                  onChange={(e) => handleProfileChange('bio', e.target.value)}
                  disabled={!isEditing}
                  rows={3}
                  placeholder="Tell us about yourself and your teaching philosophy..."
                />

                {isEditing && (
                  <div className="flex justify-end">
                    <Button variant="primary" onClick={handleSaveProfile}>
                      Save Changes
                    </Button>
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'classes',
            label: 'Add New Class',
            content: (
              <div className="space-y-4">
                <div>
                  <h3 className="m-0 text-lg font-bold text-text">Add New Class</h3>
                  <p className="m-0 mt-1 text-sm text-text-muted">
                    Create a new class to manage students and assignments for environmental education.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="tc-name"
                    type="text"
                    label="Class Name"
                    required
                    value={newClass.name}
                    onChange={(e) => handleClassChange('name', e.target.value)}
                    error={errors.name}
                    placeholder="e.g., Class 10A, Grade 9 Science"
                  />

                  <Input
                    as="select"
                    id="tc-year"
                    label="Academic Year"
                    value={newClass.academicYear}
                    onChange={(e) => handleClassChange('academicYear', e.target.value)}
                  >
                    {academicYears.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </Input>

                  <Input
                    as="select"
                    id="tc-grade"
                    label="Grade"
                    required
                    value={newClass.grade}
                    onChange={(e) => handleClassChange('grade', e.target.value)}
                    error={errors.grade}
                  >
                    <option value="">Select Grade</option>
                    {[6, 7, 8, 9, 10, 11, 12].map((grade) => (
                      <option key={grade} value={grade}>
                        Grade {grade}
                      </option>
                    ))}
                  </Input>

                  <Input
                    id="tc-section"
                    type="text"
                    label="Section"
                    required
                    value={newClass.section}
                    onChange={(e) => handleClassChange('section', e.target.value)}
                    error={errors.section}
                    placeholder="e.g., A, B, C"
                    maxLength={2}
                  />
                </div>

                <Input
                  id="tc-max"
                  type="number"
                  label="Maximum Students"
                  inputMode="numeric"
                  value={newClass.maxStudents}
                  onChange={(e) => handleClassChange('maxStudents', parseInt(e.target.value, 10))}
                  error={errors.maxStudents}
                  min={1}
                  max={100}
                />

                <div className="flex justify-end">
                  <Button variant="primary" onClick={handleAddClass}>
                    Add Class
                  </Button>
                </div>
              </div>
            ),
          },
        ]}
      />
    </Modal>
  );
};

export default TeacherProfile;
