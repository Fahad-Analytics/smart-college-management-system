/**
 * utils/grading.js
 * -----------------------------------------------------------
 * 10-point grading scale used for result generation.
 * Total marks = internal (out of 30) + external (out of 70) = 100.
 * SGPA = sum(credit x grade point) / sum(credits)
 */
const SCALE = [
  { min: 90, grade: 'O',  point: 10, remark: 'Outstanding' },
  { min: 80, grade: 'A+', point: 9,  remark: 'Excellent' },
  { min: 70, grade: 'A',  point: 8,  remark: 'Very Good' },
  { min: 60, grade: 'B+', point: 7,  remark: 'Good' },
  { min: 50, grade: 'B',  point: 6,  remark: 'Above Average' },
  { min: 45, grade: 'C',  point: 5,  remark: 'Average' },
  { min: 40, grade: 'P',  point: 4,  remark: 'Pass' },
  { min: 0,  grade: 'F',  point: 0,  remark: 'Fail' },
];

/** Returns { grade, point, remark } for a total out of 100. */
function gradeFor(total) {
  const t = Number(total) || 0;
  return SCALE.find((s) => t >= s.min);
}

/**
 * Builds a full result from a list of subject rows.
 * rows: [{ credits, internal_marks, external_marks, ... }]
 */
function computeResult(rows) {
  let creditSum = 0, weighted = 0, totalObtained = 0, failed = 0;
  const subjects = rows.map((r) => {
    const total = Number(r.internal_marks) + Number(r.external_marks);
    const g = gradeFor(total);
    creditSum += r.credits;
    weighted += r.credits * g.point;
    totalObtained += total;
    if (g.grade === 'F') failed++;
    return { ...r, total, grade: g.grade, grade_point: g.point };
  });
  const sgpa = creditSum ? +(weighted / creditSum).toFixed(2) : 0;
  const maxMarks = rows.length * 100;
  return {
    subjects,
    credits: creditSum,
    total: totalObtained,
    max_marks: maxMarks,
    percentage: maxMarks ? +((totalObtained / maxMarks) * 100).toFixed(2) : 0,
    sgpa,
    status: rows.length === 0 ? 'Pending' : failed ? `Reappear (${failed})` : 'Pass',
  };
}

module.exports = { SCALE, gradeFor, computeResult };
