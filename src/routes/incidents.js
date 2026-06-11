const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { success, fail } = require('../utils/helpers');

const INCIDENT_TYPES = [
  'student_missing',
  'seatbelt_violation',
  'student_illness',
  'vehicle_issue',
  'traffic_delay',
  'safety_hazard',
  'parent_contact',
  'other'
];

const INCIDENT_LEVELS = ['normal', 'warning', 'urgent', 'emergency'];
const INCIDENT_STATUS = ['reported', 'processing', 'resolved', 'closed'];

router.get('/', (req, res) => {
  try {
    const { 
      page = 1, pageSize = 10,
      schedule_id, specialist_id, incident_type, incident_level,
      status, start_time, end_time
    } = req.query;
    
    const offset = (page - 1) * pageSize;
    
    let whereClauses = [];
    let params = {};
    
    if (schedule_id) {
      whereClauses.push('i.schedule_id = @schedule_id');
      params.schedule_id = schedule_id;
    }
    
    if (specialist_id) {
      whereClauses.push('i.specialist_id = @specialist_id');
      params.specialist_id = specialist_id;
    }
    
    if (incident_type) {
      whereClauses.push('i.incident_type = @incident_type');
      params.incident_type = incident_type;
    }
    
    if (incident_level) {
      whereClauses.push('i.incident_level = @incident_level');
      params.incident_level = incident_level;
    }
    
    if (status) {
      whereClauses.push('i.status = @status');
      params.status = status;
    }
    
    if (start_time) {
      whereClauses.push('i.incident_time >= @start_time');
      params.start_time = start_time;
    }
    
    if (end_time) {
      whereClauses.push('i.incident_time <= @end_time');
      params.end_time = end_time;
    }
    
    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
    
    const countSql = `SELECT COUNT(*) as total FROM incidents i ${whereSql}`;
    const total = db.prepare(countSql).get(params).total;
    
    const sql = `
      SELECT i.*,
             sp.name as specialist_name, sp.phone as specialist_phone,
             s.schedule_date, s.shift_type,
             r.route_name, r.route_code
      FROM incidents i
      LEFT JOIN specialists sp ON i.specialist_id = sp.id
      LEFT JOIN schedules s ON i.schedule_id = s.id
      LEFT JOIN routes r ON s.route_id = r.id
      ${whereSql}
      ORDER BY i.incident_time DESC
      LIMIT @limit OFFSET @offset
    `;
    params.limit = parseInt(pageSize);
    params.offset = parseInt(offset);
    
    const list = db.prepare(sql).all(params);
    
    success(res, {
      list,
      pagination: {
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        total
      }
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/types', (req, res) => {
  success(res, {
    types: INCIDENT_TYPES,
    levels: INCIDENT_LEVELS,
    statuses: INCIDENT_STATUS
  });
});

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    
    const incident = db.prepare(`
      SELECT i.*,
             sp.name as specialist_name, sp.phone as specialist_phone,
             s.schedule_date, s.shift_type,
             r.route_name, r.route_code
      FROM incidents i
      LEFT JOIN specialists sp ON i.specialist_id = sp.id
      LEFT JOIN schedules s ON i.schedule_id = s.id
      LEFT JOIN routes r ON s.route_id = r.id
      WHERE i.id = ?
    `).get(id);
    
    if (!incident) {
      return fail(res, '事件记录不存在', 1, 404);
    }
    
    success(res, incident);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/', (req, res) => {
  try {
    const { 
      schedule_id, specialist_id, incident_type, 
      incident_level = 'normal', incident_time, location,
      student_name, description, handling_measures,
      status = 'reported', photos
    } = req.body;
    
    if (!schedule_id || !specialist_id || !incident_type || !incident_time || !description) {
      return fail(res, '排班ID、专员ID、事件类型、事件时间、事件描述为必填项');
    }
    
    if (!INCIDENT_TYPES.includes(incident_type)) {
      return fail(res, `事件类型不合法，可选值：${INCIDENT_TYPES.join('、')}`);
    }
    
    if (!INCIDENT_LEVELS.includes(incident_level)) {
      return fail(res, `事件等级不合法，可选值：${INCIDENT_LEVELS.join('、')}`);
    }
    
    const schedule = db.prepare(`
      SELECT s.*, r.route_name 
      FROM schedules s 
      LEFT JOIN routes r ON s.route_id = r.id 
      WHERE s.id = ?
    `).get(schedule_id);
    
    if (!schedule) {
      return fail(res, '排班不存在', 1, 404);
    }
    
    if (schedule.status === 'scheduled') {
      return fail(res, '排班尚未开始执行');
    }
    
    const specialist = db.prepare('SELECT id, name FROM specialists WHERE id = ?').get(specialist_id);
    if (!specialist) {
      return fail(res, '专员不存在', 1, 404);
    }
    
    if (parseInt(schedule.specialist_id) !== parseInt(specialist_id)) {
      return fail(res, '该专员不是本次排班的跟车人员');
    }
    
    const photosStr = photos ? (typeof photos === 'string' ? photos : JSON.stringify(photos)) : null;
    
    const sql = `INSERT INTO incidents 
      (schedule_id, specialist_id, incident_type, incident_level, incident_time,
       location, student_name, description, handling_measures, status, photos)
      VALUES (@schedule_id, @specialist_id, @incident_type, @incident_level, @incident_time,
              @location, @student_name, @description, @handling_measures, @status, @photos)`;
    
    const result = db.prepare(sql).run({
      schedule_id, specialist_id, incident_type, incident_level, incident_time,
      location, student_name, description, handling_measures, status,
      photos: photosStr
    });
    
    success(res, { id: result.lastInsertRowid }, '上报事件成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
    
    if (!existing) {
      return fail(res, '事件记录不存在', 1, 404);
    }
    
    const { 
      incident_type, incident_level, incident_time, location,
      student_name, description, handling_measures, status, photos
    } = req.body;
    
    if (incident_type && !INCIDENT_TYPES.includes(incident_type)) {
      return fail(res, `事件类型不合法`);
    }
    
    if (incident_level && !INCIDENT_LEVELS.includes(incident_level)) {
      return fail(res, `事件等级不合法`);
    }
    
    if (status && !INCIDENT_STATUS.includes(status)) {
      return fail(res, `事件状态不合法`);
    }
    
    const updateFields = [];
    const params = { id };
    
    const fields = [
      'incident_type', 'incident_level', 'incident_time', 'location',
      'student_name', 'description', 'handling_measures', 'status'
    ];
    
    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = @${field}`);
        params[field] = req.body[field];
      }
    });
    
    if (photos !== undefined) {
      updateFields.push('photos = @photos');
      params.photos = typeof photos === 'string' ? photos : JSON.stringify(photos);
    }
    
    if (updateFields.length === 0) {
      return fail(res, '没有需要更新的字段');
    }
    
    const sql = `UPDATE incidents SET ${updateFields.join(', ')} WHERE id = @id`;
    db.prepare(sql).run(params);
    
    success(res, null, '更新事件记录成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM incidents WHERE id = ?').get(id);
    
    if (!existing) {
      return fail(res, '事件记录不存在', 1, 404);
    }
    
    db.prepare('DELETE FROM incidents WHERE id = ?').run(id);
    success(res, null, '删除事件记录成功');
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
