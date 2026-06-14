const moment = require('moment');
const {
  isCertValid,
  isCertExpiringSoon,
  checkSpecialistQualified,
  getMonthDateRange
} = require('../utils/helpers');

function countQualifiedSpecialists(db) {
  const specialists = db.prepare("SELECT * FROM specialists WHERE status = 'active'").all();
  let qualifiedCount = 0;
  for (const sp of specialists) {
    if (checkSpecialistQualified(sp).qualified) {
      qualifiedCount++;
    }
  }
  return {
    total: specialists.length,
    qualified: qualifiedCount,
    unqualified: specialists.length - qualifiedCount
  };
}

function getAllSpecialistsMonthlyStats(db, month, specialistId) {
  const { month: targetMonth, start_date: startDate, end_date: endDate } = getMonthDateRange(month);

  let whereSpecialist = '';
  const queryParams = [];

  if (specialistId) {
    whereSpecialist = 'AND s.id = ?';
  }

  const sql = `
    SELECT 
      s.id,
      s.name,
      s.phone,
      s.employee_no,
      COUNT(sc.id) as total_schedules,
      SUM(CASE WHEN sc.status = 'completed' THEN 1 ELSE 0 END) as completed_schedules,
      SUM(CASE WHEN sc.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_schedules,
      SUM(CASE WHEN sc.shift_type = 'morning' THEN 1 ELSE 0 END) as morning_shifts,
      SUM(CASE WHEN sc.shift_type = 'evening' THEN 1 ELSE 0 END) as evening_shifts,
      SUM(CASE WHEN sc.shift_type = 'both' THEN 1 ELSE 0 END) as both_shifts,
      (SELECT COUNT(*) FROM incidents i 
       WHERE i.specialist_id = s.id 
       AND substr(i.incident_time, 1, 10) BETWEEN ? AND ?) as incident_count,
      (SELECT SUM(tr.boarded_count) FROM trip_records tr
       LEFT JOIN schedules sc2 ON tr.schedule_id = sc2.id
       WHERE sc2.specialist_id = s.id
       AND sc2.schedule_date BETWEEN ? AND ?
       AND tr.trip_direction = 'go') as total_picked_up,
      (SELECT SUM(tr.alighted_count) FROM trip_records tr
       LEFT JOIN schedules sc2 ON tr.schedule_id = sc2.id
       WHERE sc2.specialist_id = s.id
       AND sc2.schedule_date BETWEEN ? AND ?
       AND tr.trip_direction = 'return') as total_dropped_off
    FROM specialists s
    LEFT JOIN schedules sc ON s.id = sc.specialist_id 
      AND sc.schedule_date BETWEEN ? AND ?
    WHERE s.status = 'active' ${whereSpecialist}
    GROUP BY s.id, s.name, s.phone, s.employee_no
    ORDER BY completed_schedules DESC, total_schedules DESC
  `;

  queryParams.push(startDate, endDate);
  queryParams.push(startDate, endDate);
  queryParams.push(startDate, endDate);
  queryParams.push(startDate, endDate);
  if (specialistId) {
    queryParams.push(specialistId);
  }

  const list = db.prepare(sql).all(...queryParams);

  const listWithQualification = list.map((s) => ({
    ...s,
    qualification_status: checkSpecialistQualified(
      db.prepare('SELECT * FROM specialists WHERE id = ?').get(s.id)
    )
  }));

  return {
    month: targetMonth,
    list: listWithQualification
  };
}

function getSpecialistMonthlyDetails(db, specialistId, month) {
  const { month: targetMonth, start_date: startDate, end_date: endDate } = getMonthDateRange(month);

  const specialist = db.prepare('SELECT * FROM specialists WHERE id = ?').get(specialistId);
  if (!specialist) {
    return null;
  }

  const schedules = db.prepare(`
    SELECT sc.*, r.route_name, r.route_code
    FROM schedules sc
    LEFT JOIN routes r ON sc.route_id = r.id
    WHERE sc.specialist_id = ? AND sc.schedule_date BETWEEN ? AND ?
    ORDER BY sc.schedule_date DESC
  `).all(specialistId, startDate, endDate);

  const incidents = db.prepare(`
    SELECT * FROM incidents 
    WHERE specialist_id = ? 
    AND substr(incident_time, 1, 10) BETWEEN ? AND ?
    ORDER BY incident_time DESC
  `).all(specialistId, startDate, endDate);

  const incidentTypeCounts = db.prepare(`
    SELECT incident_type, COUNT(*) as cnt
    FROM incidents
    WHERE specialist_id = ? 
    AND substr(incident_time, 1, 10) BETWEEN ? AND ?
    GROUP BY incident_type
  `).all(specialistId, startDate, endDate);

  const tripStats = db.prepare(`
    SELECT
      SUM(CASE WHEN tr.trip_direction = 'go' THEN tr.boarded_count ELSE 0 END) as total_picked_up,
      SUM(CASE WHEN tr.trip_direction = 'return' THEN tr.alighted_count ELSE 0 END) as total_dropped_off
    FROM trip_records tr
    LEFT JOIN schedules sc ON tr.schedule_id = sc.id
    WHERE sc.specialist_id = ?
    AND sc.schedule_date BETWEEN ? AND ?
  `).get(specialistId, startDate, endDate);

  const qualification = checkSpecialistQualified(specialist);

  const morningShifts = schedules.filter((s) => s.shift_type === 'morning').length;
  const eveningShifts = schedules.filter((s) => s.shift_type === 'evening').length;
  const bothShifts = schedules.filter((s) => s.shift_type === 'both').length;
  const completedSchedules = schedules.filter((s) => s.status === 'completed').length;
  const inProgressSchedules = schedules.filter((s) => s.status === 'in_progress').length;

  return {
    specialist: {
      id: specialist.id,
      name: specialist.name,
      phone: specialist.phone,
      employee_no: specialist.employee_no,
      status: specialist.status,
      hire_date: specialist.hire_date
    },
    month: targetMonth,
    qualification,
    summary: {
      total_schedules: schedules.length,
      completed_schedules: completedSchedules,
      in_progress_schedules: inProgressSchedules,
      scheduled_schedules:
        schedules.length - completedSchedules - inProgressSchedules,
      morning_shifts: morningShifts,
      evening_shifts: eveningShifts,
      both_shifts: bothShifts,
      total_incidents: incidents.length,
      incidents_by_type: incidentTypeCounts,
      total_picked_up: tripStats.total_picked_up || 0,
      total_dropped_off: tripStats.total_dropped_off || 0
    },
    schedules,
    incidents
  };
}

function getExpiringCertifications(db, days = 30, type) {
  const daysNum = parseInt(days);
  const specialists = db
    .prepare("SELECT * FROM specialists WHERE status = 'active' ORDER BY id")
    .all();

  const expiringList = [];
  const certTypes = [
    { key: 'training', field: 'training_expiry_date', name: '护学培训合格证' },
    { key: 'first_aid', field: 'first_aid_expiry_date', name: '急救资质证' }
  ];

  for (const sp of specialists) {
    const certs = [];

    for (const ct of certTypes) {
      if (type && type !== ct.key) continue;

      const expiryDate = sp[ct.field];
      if (!expiryDate) continue;

      if (isCertExpiringSoon(expiryDate, daysNum)) {
        const daysLeft = moment(expiryDate).diff(moment(), 'days');
        certs.push({
          cert_type: ct.key,
          cert_name: ct.name,
          expiry_date: expiryDate,
          days_left: daysLeft,
          expired: !isCertValid(expiryDate)
        });
      } else if (!isCertValid(expiryDate)) {
        const daysPast = moment().diff(moment(expiryDate), 'days');
        certs.push({
          cert_type: ct.key,
          cert_name: ct.name,
          expiry_date: expiryDate,
          days_left: -daysPast,
          expired: true
        });
      }
    }

    if (certs.length > 0) {
      expiringList.push({
        specialist_id: sp.id,
        specialist_name: sp.name,
        phone: sp.phone,
        employee_no: sp.employee_no,
        certifications: certs
      });
    }
  }

  expiringList.sort((a, b) => {
    const minA = Math.min(...a.certifications.map((c) => c.days_left));
    const minB = Math.min(...b.certifications.map((c) => c.days_left));
    return minA - minB;
  });

  return {
    check_days: daysNum,
    total: expiringList.length,
    list: expiringList
  };
}

function countExpiringIn30Days(db) {
  return db.prepare(`
    SELECT COUNT(*) as cnt FROM specialists
    WHERE status = 'active' AND (
      (training_expiry_date IS NOT NULL AND 
       training_expiry_date >= date('now') AND 
       training_expiry_date <= date('now', '+30 days'))
      OR
      (first_aid_expiry_date IS NOT NULL AND 
       first_aid_expiry_date >= date('now') AND 
       first_aid_expiry_date <= date('now', '+30 days'))
    )
  `).get().cnt;
}

module.exports = {
  checkSpecialistQualified,
  countQualifiedSpecialists,
  getAllSpecialistsMonthlyStats,
  getSpecialistMonthlyDetails,
  getExpiringCertifications,
  countExpiringIn30Days
};
