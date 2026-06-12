const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { success, fail, validatePhone } = require('../utils/helpers');

router.get('/', (req, res) => {
  try {
    const { route_id, stop_id, status, keyword } = req.query;

    let whereClauses = [];
    let params = {};

    if (route_id) {
      whereClauses.push('s.route_id = @route_id');
      params.route_id = route_id;
    }

    if (stop_id) {
      whereClauses.push('(s.morning_pickup_stop_id = @stop_id OR s.evening_dropoff_stop_id = @stop_id)');
      params.stop_id = stop_id;
    }

    if (status) {
      whereClauses.push('s.status = @status');
      params.status = status;
    }

    if (keyword) {
      whereClauses.push('(s.name LIKE @keyword OR s.parent_name LIKE @keyword OR s.parent_phone LIKE @keyword OR s.student_no LIKE @keyword)');
      params.keyword = `%${keyword}%`;
    }

    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

    const sql = `
      SELECT s.*,
             r.route_name, r.route_code,
             mps.stop_name as morning_pickup_stop_name,
             eds.stop_name as evening_dropoff_stop_name
      FROM students s
      LEFT JOIN routes r ON s.route_id = r.id
      LEFT JOIN stops mps ON s.morning_pickup_stop_id = mps.id
      LEFT JOIN stops eds ON s.evening_dropoff_stop_id = eds.id
      ${whereSql}
      ORDER BY s.id DESC
    `;

    const list = db.prepare(sql).all(params);
    success(res, list);
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;

    const sql = `
      SELECT s.*,
             r.route_name, r.route_code,
             mps.stop_name as morning_pickup_stop_name,
             eds.stop_name as evening_dropoff_stop_name
      FROM students s
      LEFT JOIN routes r ON s.route_id = r.id
      LEFT JOIN stops mps ON s.morning_pickup_stop_id = mps.id
      LEFT JOIN stops eds ON s.evening_dropoff_stop_id = eds.id
      WHERE s.id = ?
    `;

    const student = db.prepare(sql).get(id);

    if (!student) {
      return fail(res, '学生不存在', 1, 404);
    }

    success(res, student);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/', (req, res) => {
  try {
    const {
      name, gender, school, grade, class: className, student_no,
      route_id, morning_pickup_stop_id, evening_dropoff_stop_id,
      parent_name, parent_phone, emergency_contact, status = 'active', remark
    } = req.body;

    if (!name || !school || !route_id || !morning_pickup_stop_id || !evening_dropoff_stop_id || !parent_name || !parent_phone) {
      return fail(res, '姓名、学校、线路、上车站点、下车站点、家长姓名、家长电话为必填项');
    }

    if (!validatePhone(parent_phone)) {
      return fail(res, '家长电话格式不正确');
    }

    if (emergency_contact && !validatePhone(emergency_contact)) {
      return fail(res, '紧急联系电话格式不正确');
    }

    const route = db.prepare('SELECT id, status FROM routes WHERE id = ?').get(route_id);
    if (!route) {
      return fail(res, '线路不存在', 1, 404);
    }
    if (route.status !== 'active') {
      return fail(res, '线路已停用');
    }

    const morningStop = db.prepare('SELECT id FROM stops WHERE id = ? AND route_id = ?').get(morning_pickup_stop_id, route_id);
    if (!morningStop) {
      return fail(res, '上车站点不属于该线路');
    }

    const eveningStop = db.prepare('SELECT id FROM stops WHERE id = ? AND route_id = ?').get(evening_dropoff_stop_id, route_id);
    if (!eveningStop) {
      return fail(res, '下车站点不属于该线路');
    }

    if (student_no) {
      const existing = db.prepare('SELECT id FROM students WHERE student_no = ?').get(student_no);
      if (existing) {
        return fail(res, '学号已存在');
      }
    }

    const sql = `INSERT INTO students
      (name, gender, school, grade, class, student_no,
       route_id, morning_pickup_stop_id, evening_dropoff_stop_id,
       parent_name, parent_phone, emergency_contact, status, remark)
      VALUES (@name, @gender, @school, @grade, @class, @student_no,
              @route_id, @morning_pickup_stop_id, @evening_dropoff_stop_id,
              @parent_name, @parent_phone, @emergency_contact, @status, @remark)`;

    const result = db.prepare(sql).run({
      name, gender, school, grade, class: className, student_no,
      route_id, morning_pickup_stop_id, evening_dropoff_stop_id,
      parent_name, parent_phone, emergency_contact, status, remark
    });

    success(res, { id: result.lastInsertRowid }, '创建学生档案成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);

    if (!existing) {
      return fail(res, '学生不存在', 1, 404);
    }

    const {
      name, gender, school, grade, class: className, student_no,
      route_id, morning_pickup_stop_id, evening_dropoff_stop_id,
      parent_name, parent_phone, emergency_contact, status, remark
    } = req.body;

    if (parent_phone && !validatePhone(parent_phone)) {
      return fail(res, '家长电话格式不正确');
    }

    if (emergency_contact && !validatePhone(emergency_contact)) {
      return fail(res, '紧急联系电话格式不正确');
    }

    const finalRouteId = route_id || existing.route_id;

    if (route_id) {
      const route = db.prepare('SELECT id, status FROM routes WHERE id = ?').get(route_id);
      if (!route) {
        return fail(res, '线路不存在', 1, 404);
      }
      if (route.status !== 'active') {
        return fail(res, '线路已停用');
      }
    }

    const finalMorningStop = morning_pickup_stop_id || existing.morning_pickup_stop_id;
    const finalEveningStop = evening_dropoff_stop_id || existing.evening_dropoff_stop_id;

    if (morning_pickup_stop_id) {
      const morningStop = db.prepare('SELECT id FROM stops WHERE id = ? AND route_id = ?').get(morning_pickup_stop_id, finalRouteId);
      if (!morningStop) {
        return fail(res, '上车站点不属于该线路');
      }
    }

    if (evening_dropoff_stop_id) {
      const eveningStop = db.prepare('SELECT id FROM stops WHERE id = ? AND route_id = ?').get(evening_dropoff_stop_id, finalRouteId);
      if (!eveningStop) {
        return fail(res, '下车站点不属于该线路');
      }
    }

    if (student_no && student_no !== existing.student_no) {
      const conflict = db.prepare('SELECT id FROM students WHERE student_no = ? AND id != ?').get(student_no, id);
      if (conflict) {
        return fail(res, '学号已被其他学生使用');
      }
    }

    const updateFields = [];
    const params = { id };

    const fields = [
      'name', 'gender', 'school', 'grade', 'class', 'student_no',
      'route_id', 'morning_pickup_stop_id', 'evening_dropoff_stop_id',
      'parent_name', 'parent_phone', 'emergency_contact', 'status', 'remark'
    ];

    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = @${field}`);
        params[field] = req.body[field];
      }
    });

    updateFields.push("updated_at = datetime('now', 'localtime')");

    if (updateFields.length === 0) {
      return fail(res, '没有需要更新的字段');
    }

    const sql = `UPDATE students SET ${updateFields.join(', ')} WHERE id = @id`;
    db.prepare(sql).run(params);

    success(res, null, '更新学生档案成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(id);

    if (!existing) {
      return fail(res, '学生不存在', 1, 404);
    }

    const hasAttendance = db.prepare('SELECT COUNT(*) as cnt FROM attendance_records WHERE student_id = ?').get(id).cnt;
    if (hasAttendance > 0) {
      return fail(res, '该学生已有考勤记录，建议停用而非删除');
    }

    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    success(res, null, '删除学生档案成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/route/:route_id/roster', (req, res) => {
  try {
    const { route_id } = req.params;
    const { shift_type } = req.query;

    const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(route_id);
    if (!route) {
      return fail(res, '线路不存在', 1, 404);
    }

    const stops = db.prepare('SELECT * FROM stops WHERE route_id = ? ORDER BY stop_order').all(route_id);

    const roster = [];
    for (const stop of stops) {
      let stopClause = '';
      if (shift_type === 'morning') {
        stopClause = 'AND morning_pickup_stop_id = ' + stop.id;
      } else if (shift_type === 'evening') {
        stopClause = 'AND evening_dropoff_stop_id = ' + stop.id;
      } else {
        stopClause = 'AND (morning_pickup_stop_id = ' + stop.id + ' OR evening_dropoff_stop_id = ' + stop.id + ')';
      }

      const students = db.prepare(`
        SELECT s.*,
               mps.stop_name as morning_pickup_stop_name,
               eds.stop_name as evening_dropoff_stop_name
        FROM students s
        LEFT JOIN stops mps ON s.morning_pickup_stop_id = mps.id
        LEFT JOIN stops eds ON s.evening_dropoff_stop_id = eds.id
        WHERE s.route_id = ? AND s.status = 'active' ${stopClause}
        ORDER BY s.name
      `).all(route_id);

      roster.push({
        stop_id: stop.id,
        stop_name: stop.stop_name,
        stop_order: stop.stop_order,
        student_count: students.length,
        students
      });
    }

    const totalStudents = db.prepare('SELECT COUNT(*) as cnt FROM students WHERE route_id = ? AND status = \'active\'').get(route_id).cnt;

    success(res, {
      route_id: route.id,
      route_name: route.route_name,
      route_code: route.route_code,
      shift_type: shift_type || 'all',
      total_students: totalStudents,
      stop_count: stops.length,
      roster
    });
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
