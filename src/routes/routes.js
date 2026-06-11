const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { success, fail } = require('../utils/helpers');

router.get('/', (req, res) => {
  try {
    const { status } = req.query;
    
    let whereClauses = [];
    let params = {};
    
    if (status) {
      whereClauses.push('status = @status');
      params.status = status;
    }
    
    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
    
    const sql = `SELECT * FROM routes ${whereSql} ORDER BY id DESC`;
    const routes = db.prepare(sql).all(params);
    
    for (const r of routes) {
      r.stops = db.prepare('SELECT * FROM stops WHERE route_id = ? ORDER BY stop_order').all(r.id);
      r.stop_count = r.stops.length;
      r.total_students = r.stops.reduce((sum, s) => sum + (s.student_count || 0), 0);
    }
    
    success(res, routes);
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(id);
    
    if (!route) {
      return fail(res, '线路不存在', 1, 404);
    }
    
    route.stops = db.prepare('SELECT * FROM stops WHERE route_id = ? ORDER BY stop_order').all(id);
    
    success(res, route);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/', (req, res) => {
  try {
    const { route_name, route_code, start_point, end_point, estimated_minutes, status = 'active', remark } = req.body;
    
    if (!route_name || !route_code || !start_point || !end_point) {
      return fail(res, '线路名称、线路编号、起点、终点为必填项');
    }
    
    const existing = db.prepare('SELECT id FROM routes WHERE route_code = ?').get(route_code);
    if (existing) {
      return fail(res, '线路编号已存在');
    }
    
    const sql = `INSERT INTO routes 
      (route_name, route_code, start_point, end_point, estimated_minutes, status, remark)
      VALUES (@route_name, @route_code, @start_point, @end_point, @estimated_minutes, @status, @remark)`;
    
    const result = db.prepare(sql).run({
      route_name, route_code, start_point, end_point, estimated_minutes, status, remark
    });
    
    success(res, { id: result.lastInsertRowid }, '创建线路成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM routes WHERE id = ?').get(id);
    
    if (!existing) {
      return fail(res, '线路不存在', 1, 404);
    }
    
    const { route_name, route_code, start_point, end_point, estimated_minutes, status, remark } = req.body;
    
    if (route_code) {
      const conflict = db.prepare('SELECT id FROM routes WHERE route_code = ? AND id != ?').get(route_code, id);
      if (conflict) {
        return fail(res, '线路编号已被其他线路使用');
      }
    }
    
    const updateFields = [];
    const params = { id };
    
    const fields = ['route_name', 'route_code', 'start_point', 'end_point', 'estimated_minutes', 'status', 'remark'];
    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = @${field}`);
        params[field] = req.body[field];
      }
    });
    
    const sql = `UPDATE routes SET ${updateFields.join(', ')} WHERE id = @id`;
    db.prepare(sql).run(params);
    
    success(res, null, '更新线路成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM routes WHERE id = ?').get(id);
    
    if (!existing) {
      return fail(res, '线路不存在', 1, 404);
    }
    
    const hasSchedules = db.prepare('SELECT COUNT(*) as cnt FROM schedules WHERE route_id = ?').get(id).cnt;
    if (hasSchedules > 0) {
      return fail(res, '该线路已有排班记录，无法删除');
    }
    
    db.prepare('DELETE FROM routes WHERE id = ?').run(id);
    success(res, null, '删除线路成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/:id/stops', (req, res) => {
  try {
    const { id } = req.params;
    const stops = db.prepare('SELECT * FROM stops WHERE route_id = ? ORDER BY stop_order').all(id);
    success(res, stops);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/:id/stops', (req, res) => {
  try {
    const { id } = req.params;
    const route = db.prepare('SELECT id FROM routes WHERE id = ?').get(id);
    
    if (!route) {
      return fail(res, '线路不存在', 1, 404);
    }
    
    const { stops } = req.body;
    
    if (!Array.isArray(stops) || stops.length === 0) {
      return fail(res, '请提供站点数组');
    }
    
    const insertStops = db.transaction((stopList) => {
      db.prepare('DELETE FROM stops WHERE route_id = ?').run(id);
      const stmt = db.prepare(`INSERT INTO stops 
        (route_id, stop_name, stop_order, address, morning_arrival_time, evening_arrival_time, student_count)
        VALUES (@route_id, @stop_name, @stop_order, @address, @morning_arrival_time, @evening_arrival_time, @student_count)`);
      
      for (let i = 0; i < stopList.length; i++) {
        const s = stopList[i];
        if (!s.stop_name) continue;
        stmt.run({
          route_id: id,
          stop_name: s.stop_name,
          stop_order: s.stop_order || (i + 1),
          address: s.address || null,
          morning_arrival_time: s.morning_arrival_time || null,
          evening_arrival_time: s.evening_arrival_time || null,
          student_count: s.student_count || 0
        });
      }
    });
    
    insertStops(stops);
    success(res, { count: stops.length }, '设置站点成功');
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
