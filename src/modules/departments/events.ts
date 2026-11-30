export const DEPARTMENTS_EVENTS = {
  resignThreat: "departments/resign_threat", // payload: { deptId, name, reason }
  secretaryChanged: "departments/secretary_changed", // payload: { deptId, name, how }
  // requests
  secretaryDied: "departments/secretary_died", // payload: { deptId }
  secretaryResigned: "departments/secretary_resigned", // payload: { deptId }
  adjustDepartment: "departments/adjust", // payload: { deptId, morale?, corruption?, loyalty? }
} as const;
