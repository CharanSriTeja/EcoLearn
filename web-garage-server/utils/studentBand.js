const VALID_BANDS = ['explorer', 'achiever', 'innovator'];

/**
 * Derives a student's learning band from educationType and grade.
 * - Classes 5-8 -> "explorer"
 * - Classes 9-12 -> "achiever"
 * - Diploma / UG / PG / College -> "innovator"
 *
 * @param {string} [educationType]
 * @param {number|string} [grade]
 * @returns {'explorer'|'achiever'|'innovator'|null}
 */
function deriveBand(educationType, grade) {
  const edu = typeof educationType === 'string' ? educationType.trim().toLowerCase() : '';
  const gradeStr = grade !== undefined && grade !== null ? String(grade).trim().toLowerCase() : '';

  if (edu === 'intermediate') {
    return 'achiever';
  }

  const innovatorEduTypes = new Set(['diploma', 'ug', 'pg', 'college', 'btech', 'b.tech']);
  if (innovatorEduTypes.has(edu)) {
    return 'innovator';
  }

  if (innovatorEduTypes.has(gradeStr)) {
    return 'innovator';
  }

  if (gradeStr !== '') {
    const match = gradeStr.match(/\d+/);
    if (match) {
      const numericGrade = Number.parseInt(match[0], 10);
      if (numericGrade >= 5 && numericGrade <= 8) return 'explorer';
      if (numericGrade >= 9 && numericGrade <= 12) return 'achiever';
      if (numericGrade > 12) return 'innovator';
      return null;
    }
    return null;
  }

  if (edu === 'school') {
    return 'explorer';
  }

  return null;
}

module.exports = {
  VALID_BANDS,
  deriveBand,
};
