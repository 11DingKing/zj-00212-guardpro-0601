const express = require("express");
const router = express.Router();
const db = require("../db/database");
const moment = require("moment");
const {
  success,
  fail,
  isCertExpiringSoon,
  isCertValid,
  checkSpecialistQualified,
} = require("../utils/helpers");

router.get("/overview", (req, res) => {
  try {
    const { month } = req.query;
    const now = moment();
    const targetMonth = month || now.format("YYYY-MM");
    const [year, m] = targetMonth.split("-").map(Number);
    const startDate = moment([year, m - 1])
      .startOf("month")
      .format("YYYY-MM-DD");
    const endDate = moment([year, m - 1])
      .endOf("month")
      .format("YYYY-MM-DD");

    const specialistCount = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM specialists WHERE status = 'active'",
      )
      .get().cnt;
    const qualifiedCount = db
      .prepare(
        `
      SELECT COUNT(*) as cnt FROM specialists 
      WHERE status = 'active' 
      AND training_certified = 1 
      AND first_aid_certified = 1
      AND (training_expiry_date IS NULL OR training_expiry_date >= date('now'))
      AND (first_aid_expiry_date IS NULL OR first_aid_expiry_date >= date('now'))
    `,
      )
      .get().cnt;

    const routeCount = db
      .prepare("SELECT COUNT(*) as cnt FROM routes WHERE status = 'active'")
      .get().cnt;

    const scheduleStats = db
      .prepare(
        `
      SELECT 
        COUNT(*) as total_schedules,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_schedules,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_schedules,
        SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END) as scheduled_schedules
      FROM schedules 
      WHERE schedule_date BETWEEN ? AND ?
    `,
      )
      .get(startDate, endDate);

    const incidentStats = db
      .prepare(
        `
      SELECT 
        COUNT(*) as total_incidents,
        SUM(CASE WHEN incident_level = 'emergency' THEN 1 ELSE 0 END) as emergency_count,
        SUM(CASE WHEN incident_level = 'urgent' THEN 1 ELSE 0 END) as urgent_count,
        SUM(CASE WHEN status != 'closed' AND status != 'resolved' THEN 1 ELSE 0 END) as pending_count
      FROM incidents 
      WHERE substr(incident_time, 1, 7) = ?
    `,
      )
      .get(targetMonth);

    const expiring30 = db
      .prepare(
        `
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
    `,
      )
      .get().cnt;

    success(res, {
      month: targetMonth,
      date_range: { start_date: startDate, end_date: endDate },
      specialists: {
        total: specialistCount,
        qualified: qualifiedCount,
        unqualified: specialistCount - qualifiedCount,
      },
      routes: {
        active: routeCount,
      },
      schedules: scheduleStats,
      incidents: incidentStats,
      certifications: {
        expiring_30days: expiring30,
      },
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/specialists/monthly", (req, res) => {
  try {
    const { month, specialist_id } = req.query;
    const now = moment();
    const targetMonth = month || now.format("YYYY-MM");
    const [year, m] = targetMonth.split("-").map(Number);
    const startDate = moment([year, m - 1])
      .startOf("month")
      .format("YYYY-MM-DD");
    const endDate = moment([year, m - 1])
      .endOf("month")
      .format("YYYY-MM-DD");

    let whereSpecialist = "";
    const queryParams = [];

    if (specialist_id) {
      whereSpecialist = "AND s.id = ?";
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
    if (specialist_id) {
      queryParams.push(specialist_id);
    }

    const list = db.prepare(sql).all(...queryParams);

    const listWithQualification = list.map((s) => ({
      ...s,
      qualification_status: checkSpecialistQualified(
        db.prepare("SELECT * FROM specialists WHERE id = ?").get(s.id),
      ),
    }));

    success(res, {
      month: targetMonth,
      list: listWithQualification,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/specialists/:id/details", (req, res) => {
  try {
    const { id } = req.params;
    const { month } = req.query;
    const now = moment();
    const targetMonth = month || now.format("YYYY-MM");
    const [year, m] = targetMonth.split("-").map(Number);
    const startDate = moment([year, m - 1])
      .startOf("month")
      .format("YYYY-MM-DD");
    const endDate = moment([year, m - 1])
      .endOf("month")
      .format("YYYY-MM-DD");

    const specialist = db
      .prepare("SELECT * FROM specialists WHERE id = ?")
      .get(id);
    if (!specialist) {
      return fail(res, "专员不存在", 1, 404);
    }

    const schedules = db
      .prepare(
        `
      SELECT sc.*, r.route_name, r.route_code
      FROM schedules sc
      LEFT JOIN routes r ON sc.route_id = r.id
      WHERE sc.specialist_id = ? AND sc.schedule_date BETWEEN ? AND ?
      ORDER BY sc.schedule_date DESC
    `,
      )
      .all(id, startDate, endDate);

    const incidents = db
      .prepare(
        `
      SELECT * FROM incidents 
      WHERE specialist_id = ? 
      AND substr(incident_time, 1, 10) BETWEEN ? AND ?
      ORDER BY incident_time DESC
    `,
      )
      .all(id, startDate, endDate);

    const incidentTypeCounts = db
      .prepare(
        `
      SELECT incident_type, COUNT(*) as cnt
      FROM incidents
      WHERE specialist_id = ? 
      AND substr(incident_time, 1, 10) BETWEEN ? AND ?
      GROUP BY incident_type
    `,
      )
      .all(id, startDate, endDate);

    const tripStats = db
      .prepare(
        `
      SELECT
        SUM(CASE WHEN tr.trip_direction = 'go' THEN tr.boarded_count ELSE 0 END) as total_picked_up,
        SUM(CASE WHEN tr.trip_direction = 'return' THEN tr.alighted_count ELSE 0 END) as total_dropped_off
      FROM trip_records tr
      LEFT JOIN schedules sc ON tr.schedule_id = sc.id
      WHERE sc.specialist_id = ?
      AND sc.schedule_date BETWEEN ? AND ?
    `,
      )
      .get(id, startDate, endDate);

    const certification = checkSpecialistQualified(specialist);

    const morningShifts = schedules.filter(
      (s) => s.shift_type === "morning",
    ).length;
    const eveningShifts = schedules.filter(
      (s) => s.shift_type === "evening",
    ).length;
    const bothShifts = schedules.filter((s) => s.shift_type === "both").length;
    const completedSchedules = schedules.filter(
      (s) => s.status === "completed",
    ).length;
    const inProgressSchedules = schedules.filter(
      (s) => s.status === "in_progress",
    ).length;

    success(res, {
      specialist: {
        id: specialist.id,
        name: specialist.name,
        phone: specialist.phone,
        employee_no: specialist.employee_no,
        status: specialist.status,
        hire_date: specialist.hire_date,
      },
      month: targetMonth,
      qualification: certification,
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
        total_dropped_off: tripStats.total_dropped_off || 0,
      },
      schedules,
      incidents,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/certifications/expiring", (req, res) => {
  try {
    const { days = 30, type } = req.query;
    const daysNum = parseInt(days);

    const specialists = db
      .prepare("SELECT * FROM specialists WHERE status = 'active' ORDER BY id")
      .all();

    const expiringList = [];

    for (const sp of specialists) {
      const certs = [];

      if (!type || type === "training") {
        if (
          sp.training_expiry_date &&
          isCertExpiringSoon(sp.training_expiry_date, daysNum)
        ) {
          const daysLeft = moment(sp.training_expiry_date).diff(
            moment(),
            "days",
          );
          certs.push({
            cert_type: "training",
            cert_name: "护学培训合格证",
            expiry_date: sp.training_expiry_date,
            days_left: daysLeft,
            expired: !isCertValid(sp.training_expiry_date),
          });
        } else if (
          sp.training_expiry_date &&
          !isCertValid(sp.training_expiry_date)
        ) {
          const daysPast = moment().diff(
            moment(sp.training_expiry_date),
            "days",
          );
          certs.push({
            cert_type: "training",
            cert_name: "护学培训合格证",
            expiry_date: sp.training_expiry_date,
            days_left: -daysPast,
            expired: true,
          });
        }
      }

      if (!type || type === "first_aid") {
        if (
          sp.first_aid_expiry_date &&
          isCertExpiringSoon(sp.first_aid_expiry_date, daysNum)
        ) {
          const daysLeft = moment(sp.first_aid_expiry_date).diff(
            moment(),
            "days",
          );
          certs.push({
            cert_type: "first_aid",
            cert_name: "急救资质证",
            expiry_date: sp.first_aid_expiry_date,
            days_left: daysLeft,
            expired: !isCertValid(sp.first_aid_expiry_date),
          });
        } else if (
          sp.first_aid_expiry_date &&
          !isCertValid(sp.first_aid_expiry_date)
        ) {
          const daysPast = moment().diff(
            moment(sp.first_aid_expiry_date),
            "days",
          );
          certs.push({
            cert_type: "first_aid",
            cert_name: "急救资质证",
            expiry_date: sp.first_aid_expiry_date,
            days_left: -daysPast,
            expired: true,
          });
        }
      }

      if (certs.length > 0) {
        expiringList.push({
          specialist_id: sp.id,
          specialist_name: sp.name,
          phone: sp.phone,
          employee_no: sp.employee_no,
          certifications: certs,
        });
      }
    }

    expiringList.sort((a, b) => {
      const minA = Math.min(...a.certifications.map((c) => c.days_left));
      const minB = Math.min(...b.certifications.map((c) => c.days_left));
      return minA - minB;
    });

    success(res, {
      check_days: daysNum,
      total: expiringList.length,
      list: expiringList,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/incidents/monthly", (req, res) => {
  try {
    const { month } = req.query;
    const now = moment();
    const targetMonth = month || now.format("YYYY-MM");

    const byType = db
      .prepare(
        `
      SELECT incident_type, COUNT(*) as cnt
      FROM incidents
      WHERE substr(incident_time, 1, 7) = ?
      GROUP BY incident_type
      ORDER BY cnt DESC
    `,
      )
      .all(targetMonth);

    const byLevel = db
      .prepare(
        `
      SELECT incident_level, COUNT(*) as cnt
      FROM incidents
      WHERE substr(incident_time, 1, 7) = ?
      GROUP BY incident_level
      ORDER BY cnt DESC
    `,
      )
      .all(targetMonth);

    const byStatus = db
      .prepare(
        `
      SELECT status, COUNT(*) as cnt
      FROM incidents
      WHERE substr(incident_time, 1, 7) = ?
      GROUP BY status
      ORDER BY cnt DESC
    `,
      )
      .all(targetMonth);

    const byRoute = db
      .prepare(
        `
      SELECT 
        r.id as route_id,
        r.route_name,
        r.route_code,
        COUNT(i.id) as cnt
      FROM incidents i
      LEFT JOIN schedules s ON i.schedule_id = s.id
      LEFT JOIN routes r ON s.route_id = r.id
      WHERE substr(i.incident_time, 1, 7) = ?
      GROUP BY r.id, r.route_name, r.route_code
      ORDER BY cnt DESC
      LIMIT 10
    `,
      )
      .all(targetMonth);

    const bySpecialist = db
      .prepare(
        `
      SELECT 
        sp.id as specialist_id,
        sp.name,
        COUNT(i.id) as cnt
      FROM incidents i
      LEFT JOIN specialists sp ON i.specialist_id = sp.id
      WHERE substr(i.incident_time, 1, 7) = ?
      GROUP BY sp.id, sp.name
      ORDER BY cnt DESC
      LIMIT 10
    `,
      )
      .all(targetMonth);

    const dailyTrend = db
      .prepare(
        `
      SELECT 
        substr(incident_time, 9, 2) as day,
        COUNT(*) as cnt
      FROM incidents
      WHERE substr(incident_time, 1, 7) = ?
      GROUP BY substr(incident_time, 9, 2)
      ORDER BY day
    `,
      )
      .all(targetMonth);

    success(res, {
      month: targetMonth,
      by_type: byType,
      by_level: byLevel,
      by_status: byStatus,
      by_route: byRoute,
      by_specialist: bySpecialist,
      daily_trend: dailyTrend,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
