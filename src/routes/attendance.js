const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { success, fail } = require('../utils/helpers');

const VALID_STATUSES = ['pending', 'boarded', 'missed', 'alighted', 'absent'];

router.post('/schedule/:schedule_id/init', (req, res) => {
  try {
    const { schedule_id } = req.params;

    const schedule = db.prepare(`
      SELECT s.*, r.route_name, r.route_code
      FROM schedules s
      LEFT JOIN routes r ON s.route_id = r.id
      WHERE s.id = ?
    `).get(schedule_id);

    if (!schedule) {
      return fail(res, '排班不存在', 1, 404);
    }

    if (schedule.status === 'scheduled') {
      return fail(res, '排班尚未开始执行，请先开始排班');
    }

    const directions = [];
    if (schedule.shift_type === 'morning' || schedule.shift_type === 'both') {
      directions.push('go');
    }
    if (schedule.shift_type === 'evening' || schedule.shift_type === 'both') {
      directions.push('return');
    }

    const students = db.prepare(`
      SELECT s.id, s.name, s.route_id,
             s.morning_pickup_stop_id, s.evening_dropoff_stop_id,
             mps.stop_name as morning_pickup_stop_name,
             eds.stop_name as evening_dropoff_stop_name
      FROM students s
      LEFT JOIN stops mps ON s.morning_pickup_stop_id = mps.id
      LEFT JOIN stops eds ON s.evening_dropoff_stop_id = eds.id
      WHERE s.route_id = ? AND s.status = 'active'
      ORDER BY s.name
    `).all(schedule.route_id);

    if (students.length === 0) {
      return fail(res, '该线路暂无在册学生');
    }

    const insertAttendance = db.transaction(() => {
      const stmt = db.prepare(`
        INSERT OR IGNORE INTO attendance_records
        (schedule_id, student_id, trip_direction, stop_id, status, record_time, remark)
        VALUES (@schedule_id, @student_id, @trip_direction, @stop_id, 'pending', NULL, NULL)
      `);

      for (const student of students) {
        for (const direction of directions) {
          const stopId = direction === 'go' ? student.morning_pickup_stop_id : student.evening_dropoff_stop_id;
          stmt.run({
            schedule_id: parseInt(schedule_id),
            student_id: student.id,
            trip_direction: direction,
            stop_id: stopId
          });
        }
      }

      return directions.length * students.length;
    });

    const totalRecords = insertAttendance();

    success(res, {
      schedule_id: schedule.id,
      route_name: schedule.route_name,
      shift_type: schedule.shift_type,
      directions,
      total_students: students.length,
      total_records: totalRecords,
      message: `已初始化${totalRecords}条考勤记录（${students.length}名学生 × ${directions.length}个行程方向）`
    }, '考勤初始化成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/schedule/:schedule_id', (req, res) => {
  try {
    const { schedule_id } = req.params;
    const { trip_direction, status, stop_id } = req.query;

    const schedule = db.prepare(`
      SELECT s.*, r.route_name, r.route_code,
             sp.name as specialist_name
      FROM schedules s
      LEFT JOIN routes r ON s.route_id = r.id
      LEFT JOIN specialists sp ON s.specialist_id = sp.id
      WHERE s.id = ?
    `).get(schedule_id);

    if (!schedule) {
      return fail(res, '排班不存在', 1, 404);
    }

    let whereClauses = ['ar.schedule_id = @schedule_id'];
    let params = { schedule_id };

    if (trip_direction) {
      whereClauses.push('ar.trip_direction = @trip_direction');
      params.trip_direction = trip_direction;
    }

    if (status) {
      whereClauses.push('ar.status = @status');
      params.status = status;
    }

    if (stop_id) {
      whereClauses.push('ar.stop_id = @stop_id');
      params.stop_id = stop_id;
    }

    const whereSql = 'WHERE ' + whereClauses.join(' AND ');

    const sql = `
      SELECT ar.*,
             st.name as student_name, st.school, st.grade, st.class,
             st.parent_name, st.parent_phone, st.emergency_contact,
             mps.stop_name as morning_pickup_stop_name,
             eds.stop_name as evening_dropoff_stop_name,
             s.stop_name as check_stop_name
      FROM attendance_records ar
      LEFT JOIN students st ON ar.student_id = st.id
      LEFT JOIN stops mps ON st.morning_pickup_stop_id = mps.id
      LEFT JOIN stops eds ON st.evening_dropoff_stop_id = eds.id
      LEFT JOIN stops s ON ar.stop_id = s.id
      ${whereSql}
      ORDER BY ar.trip_direction, s.stop_order, st.name
    `;

    const records = db.prepare(sql).all(params);

    const stats = db.prepare(`
      SELECT
        trip_direction,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'boarded' THEN 1 ELSE 0 END) as boarded,
        SUM(CASE WHEN status = 'missed' THEN 1 ELSE 0 END) as missed,
        SUM(CASE WHEN status = 'alighted' THEN 1 ELSE 0 END) as alighted,
        SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent
      FROM attendance_records
      WHERE schedule_id = ?
      GROUP BY trip_direction
    `).all(schedule_id);

    const expectedCount = db.prepare(`
      SELECT COUNT(*) as cnt FROM students WHERE route_id = ? AND status = 'active'
    `).get(schedule.route_id).cnt;

    const directions = [...new Set(records.map(r => r.trip_direction))];
    const byDirection = {};

    for (const dir of directions) {
      const dirRecords = records.filter(r => r.trip_direction === dir);
      const stops = [...new Set(dirRecords.map(r => r.check_stop_name))];

      const byStop = stops.map(stopName => {
        const stopRecords = dirRecords.filter(r => r.check_stop_name === stopName);
        const stopInfo = stopRecords[0];
        return {
          stop_id: stopInfo.stop_id,
          stop_name: stopName,
          expected: stopRecords.length,
          boarded: stopRecords.filter(r => r.status === 'boarded').length,
          missed: stopRecords.filter(r => r.status === 'missed').length,
          alighted: stopRecords.filter(r => r.status === 'alighted').length,
          absent: stopRecords.filter(r => r.status === 'absent').length,
          pending: stopRecords.filter(r => r.status === 'pending').length,
          records: stopRecords
        };
      });

      const dirStat = stats.find(s => s.trip_direction === dir) || { total: 0, boarded: 0, missed: 0, absent: 0 };

      byDirection[dir] = {
        direction: dir,
        direction_name: dir === 'go' ? '去程（上学）' : '返程（放学）',
        expected: expectedCount,
        actual_boarded: dirStat.boarded || 0,
        actual_missed: dirStat.missed || 0,
        actual_absent: dirStat.absent || 0,
        match: (dirStat.boarded || 0) === expectedCount,
        diff: expectedCount - (dirStat.boarded || 0),
        diff_students: dirRecords.filter(r => r.status !== 'boarded' && r.status !== 'alighted'),
        by_stop: byStop
      };
    }

    success(res, {
      schedule: {
        id: schedule.id,
        schedule_date: schedule.schedule_date,
        shift_type: schedule.shift_type,
        route_id: schedule.route_id,
        route_name: schedule.route_name,
        route_code: schedule.route_code,
        specialist_name: schedule.specialist_name,
        status: schedule.status
      },
      expected_students: expectedCount,
      stats,
      by_direction: byDirection,
      records
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/:id/check', (req, res) => {
  try {
    const { id } = req.params;
    const { status, record_time, stop_id, remark } = req.body;

    if (!status || !VALID_STATUSES.includes(status)) {
      return fail(res, `考勤状态必须是：${VALID_STATUSES.join('、')}`);
    }

    if (status === 'pending') {
      return fail(res, '不能将状态设置为待点名');
    }

    const record = db.prepare(`
      SELECT ar.*, s.schedule_date, s.status as schedule_status, s.route_id
      FROM attendance_records ar
      LEFT JOIN schedules s ON ar.schedule_id = s.id
      WHERE ar.id = ?
    `).get(id);

    if (!record) {
      return fail(res, '考勤记录不存在', 1, 404);
    }

    if (record.schedule_status === 'scheduled') {
      return fail(res, '排班尚未开始，无法点名');
    }

    if (record.schedule_status === 'completed') {
      return fail(res, '排班已完成，无法修改考勤');
    }

    let updateStopId = stop_id;
    if (!updateStopId && (status === 'boarded' || status === 'alighted')) {
      updateStopId = record.stop_id;
    }

    const sql = `
      UPDATE attendance_records
      SET status = @status,
          record_time = COALESCE(@record_time, datetime('now', 'localtime')),
          stop_id = COALESCE(@stop_id, stop_id),
          remark = COALESCE(@remark, remark)
      WHERE id = @id
    `;

    db.prepare(sql).run({
      id,
      status,
      record_time: record_time || null,
      stop_id: updateStopId || null,
      remark: remark || null
    });

    const updated = db.prepare(`
      SELECT ar.*, st.name as student_name
      FROM attendance_records ar
      LEFT JOIN students st ON ar.student_id = st.id
      WHERE ar.id = ?
    `).get(id);

    success(res, updated, `学生「${updated.student_name}」已标记为「${getStatusName(status)}」`);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/schedule/:schedule_id/batch-check', (req, res) => {
  try {
    const { schedule_id } = req.params;
    const { records, trip_direction } = req.body;

    if (!Array.isArray(records) || records.length === 0) {
      return fail(res, '请提供点名记录数组');
    }

    const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(schedule_id);
    if (!schedule) {
      return fail(res, '排班不存在', 1, 404);
    }

    if (schedule.status === 'scheduled') {
      return fail(res, '排班尚未开始');
    }

    if (schedule.status === 'completed') {
      return fail(res, '排班已完成，无法修改考勤');
    }

    const batchUpdate = db.transaction((recs) => {
      const stmt = db.prepare(`
        UPDATE attendance_records
        SET status = @status,
            record_time = COALESCE(@record_time, datetime('now', 'localtime')),
            stop_id = COALESCE(@stop_id, stop_id),
            remark = COALESCE(@remark, remark)
        WHERE id = @id
      `);

      let count = 0;
      for (const rec of recs) {
        if (!rec.id || !rec.status || !VALID_STATUSES.includes(rec.status) || rec.status === 'pending') {
          continue;
        }
        const result = stmt.run({
          id: rec.id,
          status: rec.status,
          record_time: rec.record_time || null,
          stop_id: rec.stop_id || null,
          remark: rec.remark || null
        });
        if (result.changes > 0) count++;
      }
      return count;
    });

    const updatedCount = batchUpdate(records);

    success(res, { updated: updatedCount }, `批量更新${updatedCount}条考勤记录成功`);
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/schedule/:schedule_id/reconcile', (req, res) => {
  try {
    const { schedule_id } = req.params;

    const schedule = db.prepare(`
      SELECT s.*, r.route_name
      FROM schedules s
      LEFT JOIN routes r ON s.route_id = r.id
      WHERE s.id = ?
    `).get(schedule_id);

    if (!schedule) {
      return fail(res, '排班不存在', 1, 404);
    }

    const expectedStudents = db.prepare(`
      SELECT id, name, route_id,
             morning_pickup_stop_id, evening_dropoff_stop_id
      FROM students
      WHERE route_id = ? AND status = 'active'
      ORDER BY name
    `).all(schedule.route_id);

    const directions = [];
    if (schedule.shift_type === 'morning' || schedule.shift_type === 'both') {
      directions.push('go');
    }
    if (schedule.shift_type === 'evening' || schedule.shift_type === 'both') {
      directions.push('return');
    }

    const reconcileResult = {};

    for (const dir of directions) {
      const attendance = db.prepare(`
        SELECT ar.*, st.name as student_name
        FROM attendance_records ar
        LEFT JOIN students st ON ar.student_id = st.id
        WHERE ar.schedule_id = ? AND ar.trip_direction = ?
        ORDER BY st.name
      `).all(schedule_id, dir);

      const tripRecords = db.prepare(`
        SELECT SUM(boarded_count) as total_boarded,
               SUM(alighted_count) as total_alighted
        FROM trip_records
        WHERE schedule_id = ? AND trip_direction = ?
      `).get(schedule_id, dir);

      const boardedList = attendance.filter(a => a.status === 'boarded' || a.status === 'alighted');
      const missedList = attendance.filter(a => a.status === 'missed' || a.status === 'absent');
      const pendingList = attendance.filter(a => a.status === 'pending');

      const expectedCount = expectedStudents.length;
      const actualBoardCount = boardedList.length;
      const tripRecordCount = dir === 'go' ? (tripRecords.total_boarded || 0) : (tripRecords.total_alighted || 0);

      const discrepancies = [];

      if (actualBoardCount !== expectedCount) {
        discrepancies.push({
          type: 'roster_mismatch',
          message: `名册应到${expectedCount}人，实际点到${actualBoardCount}人，相差${expectedCount - actualBoardCount}人`,
          missing: missedList.map(s => ({
            student_id: s.student_id,
            student_name: s.student_name,
            status: s.status,
            stop_id: s.stop_id
          }))
        });
      }

      if (actualBoardCount !== tripRecordCount) {
        discrepancies.push({
          type: 'trip_record_mismatch',
          message: `跟车记录${tripRecordCount}人，实际点名${actualBoardCount}人，相差${Math.abs(tripRecordCount - actualBoardCount)}人`
        });
      }

      if (pendingList.length > 0) {
        discrepancies.push({
          type: 'pending_check',
          message: `还有${pendingList.length}名学生未点名`,
          pending: pendingList.map(s => ({
            student_id: s.student_id,
            student_name: s.student_name
          }))
        });
      }

      reconcileResult[dir] = {
        direction: dir,
        direction_name: dir === 'go' ? '去程（上学）' : '返程（放学）',
        expected: expectedCount,
        actual_boarded: actualBoardCount,
        trip_record_count: tripRecordCount,
        matched: actualBoardCount === expectedCount && actualBoardCount === tripRecordCount,
        boarded_students: boardedList.map(s => ({
          student_id: s.student_id,
          student_name: s.student_name,
          status: s.status,
          stop_id: s.stop_id,
          record_time: s.record_time
        })),
        missed_students: missedList.map(s => ({
          student_id: s.student_id,
          student_name: s.student_name,
          status: s.status,
          stop_id: s.stop_id
        })),
        discrepancies
      };
    }

    success(res, {
      schedule: {
        id: schedule.id,
        schedule_date: schedule.schedule_date,
        shift_type: schedule.shift_type,
        route_name: schedule.route_name,
        status: schedule.status
      },
      directions: reconcileResult
    });
  } catch (err) {
    fail(res, err.message);
  }
});

function getStatusName(status) {
  const names = {
    pending: '待点名',
    boarded: '已上车',
    missed: '未到站',
    alighted: '已下车',
    absent: '缺勤'
  };
  return names[status] || status;
}

module.exports = router;
