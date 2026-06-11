const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { success, fail, validatePhone, validateIdCard, isValidDate, checkSpecialistQualified } = require('../utils/helpers');

router.get('/', (req, res) => {
  try {
    const { page = 1, pageSize = 10, name, phone, status, qualified } = req.query;
    const offset = (page - 1) * pageSize;
    
    let whereClauses = [];
    let params = {};
    
    if (name) {
      whereClauses.push('name LIKE @name');
      params.name = `%${name}%`;
    }
    if (phone) {
      whereClauses.push('phone LIKE @phone');
      params.phone = `%${phone}%`;
    }
    if (status) {
      whereClauses.push('status = @status');
      params.status = status;
    }
    
    const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
    
    const countSql = `SELECT COUNT(*) as total FROM specialists ${whereSql}`;
    const total = db.prepare(countSql).get(params).total;
    
    let sql = `SELECT * FROM specialists ${whereSql} ORDER BY id DESC LIMIT @limit OFFSET @offset`;
    params.limit = parseInt(pageSize);
    params.offset = parseInt(offset);
    
    let list = db.prepare(sql).all(params);
    
    if (qualified !== undefined) {
      list = list.filter(s => {
        const { qualified: q } = checkSpecialistQualified(s);
        return qualified === 'true' ? q : !q;
      });
    }
    
    list = list.map(s => ({
      ...s,
      qualification: checkSpecialistQualified(s)
    }));
    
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

router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const specialist = db.prepare('SELECT * FROM specialists WHERE id = ?').get(id);
    
    if (!specialist) {
      return fail(res, '专员不存在', 1, 404);
    }
    
    const certifications = db.prepare('SELECT * FROM certifications WHERE specialist_id = ? ORDER BY id DESC').all(id);
    const qualification = checkSpecialistQualified(specialist);
    
    success(res, {
      ...specialist,
      certifications,
      qualification
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/', (req, res) => {
  try {
    const { 
      name, gender, phone, id_card, address, employee_no, 
      hire_date, status = 'active', training_certified = 0, 
      first_aid_certified = 0, training_expiry_date, first_aid_expiry_date,
      photo_url, remark 
    } = req.body;
    
    if (!name || !gender || !phone || !id_card || !hire_date) {
      return fail(res, '姓名、性别、手机号、身份证号、入职日期为必填项');
    }
    
    if (!validatePhone(phone)) {
      return fail(res, '手机号格式不正确');
    }
    
    if (!validateIdCard(id_card)) {
      return fail(res, '身份证号格式不正确');
    }
    
    if (!isValidDate(hire_date)) {
      return fail(res, '入职日期格式不正确，应为 YYYY-MM-DD');
    }
    
    if (training_expiry_date && !isValidDate(training_expiry_date)) {
      return fail(res, '培训合格证到期日期格式不正确');
    }
    
    if (first_aid_expiry_date && !isValidDate(first_aid_expiry_date)) {
      return fail(res, '急救资质证到期日期格式不正确');
    }
    
    const existing = db.prepare('SELECT id FROM specialists WHERE phone = ? OR id_card = ? OR employee_no = ?').get(phone, id_card, employee_no);
    if (existing) {
      return fail(res, '手机号、身份证号或工号已存在');
    }
    
    const sql = `INSERT INTO specialists 
      (name, gender, phone, id_card, address, employee_no, hire_date, status, 
       training_certified, first_aid_certified, training_expiry_date, first_aid_expiry_date,
       photo_url, remark)
      VALUES (@name, @gender, @phone, @id_card, @address, @employee_no, @hire_date, @status,
              @training_certified, @first_aid_certified, @training_expiry_date, @first_aid_expiry_date,
              @photo_url, @remark)`;
    
    const stmt = db.prepare(sql);
    const result = stmt.run({
      name, gender, phone, id_card, address, employee_no, hire_date, status,
      training_certified, first_aid_certified, training_expiry_date, first_aid_expiry_date,
      photo_url, remark
    });
    
    success(res, { id: result.lastInsertRowid }, '创建专员档案成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.put('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM specialists WHERE id = ?').get(id);
    
    if (!existing) {
      return fail(res, '专员不存在', 1, 404);
    }
    
    const { 
      name, gender, phone, id_card, address, employee_no, 
      hire_date, status, training_certified, 
      first_aid_certified, training_expiry_date, first_aid_expiry_date,
      photo_url, remark 
    } = req.body;
    
    if (phone && !validatePhone(phone)) {
      return fail(res, '手机号格式不正确');
    }
    
    if (id_card && !validateIdCard(id_card)) {
      return fail(res, '身份证号格式不正确');
    }
    
    if (hire_date && !isValidDate(hire_date)) {
      return fail(res, '入职日期格式不正确');
    }
    
    const conflict = db.prepare(
      'SELECT id FROM specialists WHERE (phone = ? OR id_card = ? OR employee_no = ?) AND id != ?'
    ).get(phone, id_card, employee_no, id);
    
    if (conflict) {
      return fail(res, '手机号、身份证号或工号已被其他专员使用');
    }
    
    const updateFields = [];
    const params = { id };
    
    const fields = [
      'name', 'gender', 'phone', 'id_card', 'address', 'employee_no',
      'hire_date', 'status', 'training_certified', 'first_aid_certified',
      'training_expiry_date', 'first_aid_expiry_date', 'photo_url', 'remark'
    ];
    
    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = @${field}`);
        params[field] = req.body[field];
      }
    });
    
    updateFields.push("updated_at = datetime('now', 'localtime')");
    
    const sql = `UPDATE specialists SET ${updateFields.join(', ')} WHERE id = @id`;
    db.prepare(sql).run(params);
    
    success(res, null, '更新专员档案成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM specialists WHERE id = ?').get(id);
    
    if (!existing) {
      return fail(res, '专员不存在', 1, 404);
    }
    
    db.prepare('DELETE FROM specialists WHERE id = ?').run(id);
    success(res, null, '删除专员档案成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/:id/certifications', (req, res) => {
  try {
    const { id } = req.params;
    const { cert_type } = req.query;
    
    let sql = 'SELECT * FROM certifications WHERE specialist_id = @specialist_id';
    const params = { specialist_id: id };
    
    if (cert_type) {
      sql += ' AND cert_type = @cert_type';
      params.cert_type = cert_type;
    }
    
    sql += ' ORDER BY id DESC';
    const list = db.prepare(sql).all(params);
    success(res, list);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post('/:id/certifications', (req, res) => {
  try {
    const { id } = req.params;
    const specialist = db.prepare('SELECT id FROM specialists WHERE id = ?').get(id);
    
    if (!specialist) {
      return fail(res, '专员不存在', 1, 404);
    }
    
    const { cert_type, cert_no, issue_date, expiry_date, issuer, file_url, remark } = req.body;
    
    if (!cert_type || !issue_date) {
      return fail(res, '证书类型和颁发日期为必填项');
    }
    
    if (!isValidDate(issue_date)) {
      return fail(res, '颁发日期格式不正确');
    }
    
    if (expiry_date && !isValidDate(expiry_date)) {
      return fail(res, '到期日期格式不正确');
    }
    
    const sql = `INSERT INTO certifications 
      (specialist_id, cert_type, cert_no, issue_date, expiry_date, issuer, file_url, remark)
      VALUES (@specialist_id, @cert_type, @cert_no, @issue_date, @expiry_date, @issuer, @file_url, @remark)`;
    
    const result = db.prepare(sql).run({
      specialist_id: id, cert_type, cert_no, issue_date, expiry_date, issuer, file_url, remark
    });
    
    const updateFields = [];
    if (cert_type === 'training') {
      updateFields.push('training_certified = 1');
      updateFields.push('training_expiry_date = @expiry_date');
    } else if (cert_type === 'first_aid') {
      updateFields.push('first_aid_certified = 1');
      updateFields.push('first_aid_expiry_date = @expiry_date');
    }
    
    if (updateFields.length > 0) {
      updateFields.push("updated_at = datetime('now', 'localtime')");
      db.prepare(`UPDATE specialists SET ${updateFields.join(', ')} WHERE id = @id`).run({
        id, expiry_date
      });
    }
    
    success(res, { id: result.lastInsertRowid }, '添加证书成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete('/:id/certifications/:certId', (req, res) => {
  try {
    const { id, certId } = req.params;
    const cert = db.prepare('SELECT * FROM certifications WHERE id = ? AND specialist_id = ?').get(certId, id);
    
    if (!cert) {
      return fail(res, '证书不存在', 1, 404);
    }
    
    db.prepare('DELETE FROM certifications WHERE id = ?').run(certId);
    
    const remainingCerts = db.prepare(
      'SELECT COUNT(*) as cnt FROM certifications WHERE specialist_id = ? AND cert_type = ?'
    ).get(id, cert.cert_type);
    
    if (remainingCerts.cnt === 0) {
      const updateFields = [];
      if (cert.cert_type === 'training') {
        updateFields.push('training_certified = 0');
        updateFields.push('training_expiry_date = NULL');
      } else if (cert.cert_type === 'first_aid') {
        updateFields.push('first_aid_certified = 0');
        updateFields.push('first_aid_expiry_date = NULL');
      }
      
      if (updateFields.length > 0) {
        updateFields.push("updated_at = datetime('now', 'localtime')");
        db.prepare(`UPDATE specialists SET ${updateFields.join(', ')} WHERE id = ?`).run(id);
      }
    }
    
    success(res, null, '删除证书成功');
  } catch (err) {
    fail(res, err.message);
  }
});

router.get('/:id/qualification', (req, res) => {
  try {
    const { id } = req.params;
    const specialist = db.prepare('SELECT * FROM specialists WHERE id = ?').get(id);
    
    if (!specialist) {
      return fail(res, '专员不存在', 1, 404);
    }
    
    success(res, checkSpecialistQualified(specialist));
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
