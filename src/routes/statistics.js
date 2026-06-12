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

router.get("/students/attendance", (req, res) => {
  try {
    const { month, route_id, student_id } = req.query;
    const now = moment();
    const targetMonth = month || now.format("YYYY-MM");
    const [year, m] = targetMonth.split("-").map(Number);
    const startDate = moment([year, m - 1])
      .startOf("month")
      .format("YYYY-MM-DD");
    const endDate = moment([year, m - 1])
      .endOf("month")
      .format("YYYY-MM-DD");

    let whereClause = "";
    const queryParams = [];

    if (route_id) {
      whereClause = "AND st.route_id = ?";
      queryParams.push(route_id);
    }

    if (student_id) {
      whereClause = "AND st.id = ?";
      queryParams.push(student_id);
    }

    const sql = `
      SELECT
        st.id,
        st.name,
        st.gender,
        st.school,
        st.grade,
        st.class,
        st.student_no,
        st.route_id,
        r.route_name,
        r.route_code,
        mps.stop_name as morning_pickup_stop,
        eds.stop_name as evening_dropoff_stop,
        st.parent_name,
        st.parent_phone,
        st.status,
        (SELECT COUNT(DISTINCT sc.id)
         FROM schedules sc
         WHERE sc.route_id = st.route_id
           AND sc.schedule_date BETWEEN ? AND ?
           AND sc.status = 'completed') as expected_trips,
        (SELECT COUNT(*)
         FROM attendance_records ar
         WHERE ar.student_id = st.id
           AND ar.status IN ('boarded', 'alighted')
           AND EXISTS (
             SELECT 1 FROM schedules sc
             WHERE sc.id = ar.schedule_id
               AND sc.schedule_date BETWEEN ? AND ?
           )) as actual_attendances,
        (SELECT COUNT(*)
         FROM attendance_records ar
         WHERE ar.student_id = st.id
           AND ar.status IN ('missed', 'absent')
           AND EXISTS (
             SELECT 1 FROM schedules sc
             WHERE sc.id = ar.schedule_id
               AND sc.schedule_date BETWEEN ? AND ?
           )) as absences,
        (SELECT COUNT(*)
         FROM attendance_records ar
         WHERE ar.student_id = st.id
           AND ar.status = 'missed'
           AND EXISTS (
             SELECT 1 FROM schedules sc
             WHERE sc.id = ar.schedule_id
               AND sc.schedule_date BETWEEN ? AND ?
           )) as missed_count,
        (SELECT COUNT(*)
         FROM attendance_records ar
         WHERE ar.student_id = st.id
           AND ar.status = 'absent'
           AND EXISTS (
             SELECT 1 FROM schedules sc
             WHERE sc.id = ar.schedule_id
               AND sc.schedule_date BETWEEN ? AND ?
           )) as absent_count
      FROM students st
      LEFT JOIN routes r ON st.route_id = r.id
      LEFT JOIN stops mps ON st.morning_pickup_stop_id = mps.id
      LEFT JOIN stops eds ON st.evening_dropoff_stop_id = eds.id
      WHERE st.status = 'active' ${whereClause}
      GROUP BY st.id
      ORDER BY st.name
    `;

    queryParams.unshift(startDate, endDate);
    queryParams.push(startDate, endDate);
    queryParams.push(startDate, endDate);
    queryParams.push(startDate, endDate);
    queryParams.push(startDate, endDate);

    const list = db.prepare(sql).all(...queryParams);

    const listWithRate = list.map((s) => {
      const expected = s.expected_trips * 2;
      const actual = s.actual_attendances;
      const attendanceRate =
        expected > 0 ? ((actual / expected) * 100).toFixed(1) : "0.0";

      return {
        ...s,
        expected_trips_total: expected,
        actual_attendances: actual,
        attendance_rate: parseFloat(attendanceRate),
        absences: s.absences,
        missed_count: s.missed_count,
        absent_count: s.absent_count,
      };
    });

    const summary = {
      total_students: listWithRate.length,
      avg_attendance_rate:
        listWithRate.length > 0
          ? (
              listWithRate.reduce((sum, s) => sum + s.attendance_rate, 0) /
              listWithRate.length
            ).toFixed(1)
          : "0.0",
      perfect_attendance: listWithRate.filter((s) => s.attendance_rate === 100)
        .length,
      low_attendance: listWithRate.filter(
        (s) => s.attendance_rate < 90 && s.expected_trips_total > 0,
      ).length,
    };

    success(res, {
      month: targetMonth,
      date_range: { start_date: startDate, end_date: endDate },
      summary,
      list: listWithRate,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/students/:id/attendance-details", (req, res) => {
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

    const student = db
      .prepare(
        `
        SELECT st.*,
               r.route_name, r.route_code,
               mps.stop_name as morning_pickup_stop_name,
               eds.stop_name as evening_dropoff_stop_name
        FROM students st
        LEFT JOIN routes r ON st.route_id = r.id
        LEFT JOIN stops mps ON st.morning_pickup_stop_id = mps.id
        LEFT JOIN stops eds ON st.evening_dropoff_stop_id = eds.id
        WHERE st.id = ?
      `,
      )
      .get(id);

    if (!student) {
      return fail(res, "学生不存在", 1, 404);
    }

    const records = db
      .prepare(
        `
      SELECT
        ar.id,
        ar.schedule_id,
        ar.trip_direction,
        ar.status,
        ar.record_time,
        ar.remark,
        s.schedule_date,
        s.shift_type,
        r.route_name,
        sp.name as specialist_name,
        st.stop_name as check_stop_name
      FROM attendance_records ar
      LEFT JOIN schedules s ON ar.schedule_id = s.id
      LEFT JOIN routes r ON s.route_id = r.id
      LEFT JOIN specialists sp ON s.specialist_id = sp.id
      LEFT JOIN stops st ON ar.stop_id = st.id
      WHERE ar.student_id = ?
        AND s.schedule_date BETWEEN ? AND ?
      ORDER BY s.schedule_date DESC, ar.trip_direction
    `,
      )
      .all(id, startDate, endDate);

    const totalExpected = records.length;
    const attended = records.filter(
      (r) => r.status === "boarded" || r.status === "alighted",
    ).length;
    const missed = records.filter((r) => r.status === "missed").length;
    const absent = records.filter((r) => r.status === "absent").length;
    const pending = records.filter((r) => r.status === "pending").length;

    const dailyRecords = {};
    for (const rec of records) {
      if (!dailyRecords[rec.schedule_date]) {
        dailyRecords[rec.schedule_date] = {
          date: rec.schedule_date,
          go: null,
          return: null,
        };
      }
      dailyRecords[rec.schedule_date][rec.trip_direction] = rec;
    }

    const dailyList = Object.values(dailyRecords).sort((a, b) =>
      b.date.localeCompare(a.date),
    );

    const attendanceRate =
      totalExpected > 0 ? ((attended / totalExpected) * 100).toFixed(1) : "0.0";

    success(res, {
      student: {
        id: student.id,
        name: student.name,
        school: student.school,
        grade: student.grade,
        class: student.class,
        route_name: student.route_name,
        morning_pickup_stop: student.morning_pickup_stop_name,
        evening_dropoff_stop: student.evening_dropoff_stop_name,
        parent_name: student.parent_name,
        parent_phone: student.parent_phone,
      },
      month: targetMonth,
      summary: {
        total_expected: totalExpected,
        attended,
        missed,
        absent,
        pending,
        attendance_rate: parseFloat(attendanceRate),
      },
      daily_records: dailyList,
      raw_records: records,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/students/absent-alert", (req, res) => {
  try {
    const { consecutive_days = 3, route_id } = req.query;
    const days = parseInt(consecutive_days);
    const today = moment().format("YYYY-MM-DD");
    const startDate = moment()
      .subtract(days - 1, "days")
      .format("YYYY-MM-DD");

    let routeFilter = "";
    const params = [];

    if (route_id) {
      routeFilter = "AND st.route_id = ?";
      params.push(route_id);
    }

    const absentStudents = db
      .prepare(
        `
      SELECT
        st.id,
        st.name,
        st.school,
        st.grade,
        st.class,
        st.route_id,
        r.route_name,
        mps.stop_name as morning_pickup_stop,
        eds.stop_name as evening_dropoff_stop,
        st.parent_name,
        st.parent_phone,
        st.emergency_contact
      FROM students st
      LEFT JOIN routes r ON st.route_id = r.id
      LEFT JOIN stops mps ON st.morning_pickup_stop_id = mps.id
      LEFT JOIN stops eds ON st.evening_dropoff_stop_id = eds.id
      WHERE st.status = 'active' ${routeFilter}
      ORDER BY st.name
    `,
      )
      .all(...params);

    const alertList = [];

    for (const student of absentStudents) {
      const attendanceRecords = db
        .prepare(
          `
        SELECT
          s.schedule_date,
          s.shift_type,
          ar.trip_direction,
          ar.status,
          ar.record_time
        FROM schedules s
        LEFT JOIN attendance_records ar ON s.id = ar.schedule_id AND ar.student_id = ?
        WHERE s.route_id = ?
          AND s.schedule_date BETWEEN ? AND ?
          AND s.status = 'completed'
        ORDER BY s.schedule_date DESC, ar.trip_direction
      `,
        )
        .all(student.id, student.route_id, startDate, today);

      if (attendanceRecords.length === 0) continue;

      let consecutiveAbsent = 0;
      let lastAbsentDate = null;
      const absentDates = [];

      for (const rec of attendanceRecords) {
        if (
          rec.status === "absent" ||
          rec.status === "missed" ||
          rec.status === "pending"
        ) {
          if (!lastAbsentDate || lastAbsentDate === rec.schedule_date) {
            consecutiveAbsent++;
          } else {
            break;
          }
          lastAbsentDate = rec.schedule_date;
          if (!absentDates.includes(rec.schedule_date)) {
            absentDates.push(rec.schedule_date);
          }
        } else {
          break;
        }
      }

      const uniqueAbsentDays = new Set(absentDates).size;

      if (uniqueAbsentDays >= days) {
        const recentAbsences = attendanceRecords
          .filter((r) => r.status === "absent" || r.status === "missed")
          .slice(0, days * 2)
          .map((r) => ({
            date: r.schedule_date,
            trip_direction: r.trip_direction,
            status: r.status,
            status_name: r.status === "absent" ? "缺勤" : "未到站",
          }));

        alertList.push({
          ...student,
          consecutive_absent_days: uniqueAbsentDays,
          last_absent_date: lastAbsentDate,
          recent_absences: recentAbsences,
          alert_level:
            uniqueAbsentDays >= 5
              ? "high"
              : uniqueAbsentDays >= 3
                ? "medium"
                : "low",
          alert_message: `连续${uniqueAbsentDays}天未正常乘车，建议联系家长核实情况`,
        });
      }
    }

    alertList.sort(
      (a, b) => b.consecutive_absent_days - a.consecutive_absent_days,
    );

    success(res, {
      check_days: days,
      date_range: { start_date: startDate, end_date: today },
      total_students_checked: absentStudents.length,
      alert_count: alertList.length,
      alert_summary: {
        high: alertList.filter((a) => a.alert_level === "high").length,
        medium: alertList.filter((a) => a.alert_level === "medium").length,
        low: alertList.filter((a) => a.alert_level === "low").length,
      },
      list: alertList,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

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

    const studentCount = db
      .prepare("SELECT COUNT(*) as cnt FROM students WHERE status = 'active'")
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

    const attendanceStats = db
      .prepare(
        `
      SELECT
        COUNT(*) as total_records,
        SUM(CASE WHEN status IN ('boarded', 'alighted') THEN 1 ELSE 0 END) as attended,
        SUM(CASE WHEN status IN ('missed', 'absent') THEN 1 ELSE 0 END) as absent,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM attendance_records ar
      LEFT JOIN schedules s ON ar.schedule_id = s.id
      WHERE s.schedule_date BETWEEN ? AND ?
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

    const attendanceRate =
      attendanceStats.total_records > 0
        ? (
            ((attendanceStats.attended || 0) / attendanceStats.total_records) *
            100
          ).toFixed(1)
        : "0.0";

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
      students: {
        active: studentCount,
      },
      schedules: scheduleStats,
      attendance: {
        total_records: attendanceStats.total_records || 0,
        attended: attendanceStats.attended || 0,
        absent: attendanceStats.absent || 0,
        pending: attendanceStats.pending || 0,
        attendance_rate: parseFloat(attendanceRate),
      },
      incidents: incidentStats,
      certifications: {
        expiring_30days: expiring30,
      },
    });
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
