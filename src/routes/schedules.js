const express = require("express");
const router = express.Router();
const db = require("../db/database");
const {
  success,
  fail,
  isValidDate,
  checkSpecialistQualified,
} = require("../utils/helpers");

router.get("/", (req, res) => {
  try {
    const {
      page = 1,
      pageSize = 10,
      start_date,
      end_date,
      schedule_date,
      specialist_id,
      route_id,
      shift_type,
      status,
    } = req.query;

    const offset = (page - 1) * pageSize;

    let whereClauses = [];
    let params = {};

    if (schedule_date) {
      whereClauses.push("s.schedule_date = @schedule_date");
      params.schedule_date = schedule_date;
    }

    if (start_date && end_date) {
      whereClauses.push("s.schedule_date BETWEEN @start_date AND @end_date");
      params.start_date = start_date;
      params.end_date = end_date;
    } else if (start_date) {
      whereClauses.push("s.schedule_date >= @start_date");
      params.start_date = start_date;
    } else if (end_date) {
      whereClauses.push("s.schedule_date <= @end_date");
      params.end_date = end_date;
    }

    if (specialist_id) {
      whereClauses.push("s.specialist_id = @specialist_id");
      params.specialist_id = specialist_id;
    }

    if (route_id) {
      whereClauses.push("s.route_id = @route_id");
      params.route_id = route_id;
    }

    if (shift_type) {
      whereClauses.push("s.shift_type = @shift_type");
      params.shift_type = shift_type;
    }

    if (status) {
      whereClauses.push("s.status = @status");
      params.status = status;
    }

    const whereSql =
      whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

    const countSql = `SELECT COUNT(*) as total FROM schedules s ${whereSql}`;
    const total = db.prepare(countSql).get(params).total;

    const sql = `
      SELECT s.*, 
             sp.name as specialist_name, sp.phone as specialist_phone,
             r.route_name, r.route_code, r.start_point, r.end_point
      FROM schedules s
      LEFT JOIN specialists sp ON s.specialist_id = sp.id
      LEFT JOIN routes r ON s.route_id = r.id
      ${whereSql}
      ORDER BY s.schedule_date DESC, s.id DESC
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
        total,
      },
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/:id", (req, res) => {
  try {
    const { id } = req.params;

    const schedule = db
      .prepare(
        `
      SELECT s.*, 
             sp.name as specialist_name, sp.phone as specialist_phone,
             r.route_name, r.route_code, r.start_point, r.end_point
      FROM schedules s
      LEFT JOIN specialists sp ON s.specialist_id = sp.id
      LEFT JOIN routes r ON s.route_id = r.id
      WHERE s.id = ?
    `,
      )
      .get(id);

    if (!schedule) {
      return fail(res, "排班不存在", 1, 404);
    }

    const stops = db
      .prepare(
        `
      SELECT * FROM stops WHERE route_id = ? ORDER BY stop_order
    `,
      )
      .all(schedule.route_id);

    const tripRecords = db
      .prepare(
        `
      SELECT * FROM trip_records WHERE schedule_id = ? ORDER BY id
    `,
      )
      .all(id);

    const incidents = db
      .prepare(
        `
      SELECT * FROM incidents WHERE schedule_id = ? ORDER BY id
    `,
      )
      .all(id);

    success(res, {
      ...schedule,
      stops,
      trip_records: tripRecords,
      incidents,
    });
  } catch (err) {
    fail(res, err.message);
  }
});

router.post("/", (req, res) => {
  try {
    const {
      schedule_date,
      shift_type,
      route_id,
      specialist_id,
      vehicle_no,
      driver_name,
      driver_phone,
      status = "scheduled",
      remark,
    } = req.body;

    if (!schedule_date || !shift_type || !route_id || !specialist_id) {
      return fail(res, "排班日期、班次类型、线路、专员为必填项");
    }

    if (!isValidDate(schedule_date)) {
      return fail(res, "排班日期格式不正确，应为 YYYY-MM-DD");
    }

    if (!["morning", "evening", "both"].includes(shift_type)) {
      return fail(
        res,
        "班次类型只能是 morning(早班)、evening(晚班)、both(全天)",
      );
    }

    const route = db
      .prepare("SELECT id, status FROM routes WHERE id = ?")
      .get(route_id);
    if (!route) {
      return fail(res, "线路不存在", 1, 404);
    }
    if (route.status !== "active") {
      return fail(res, "线路已停用，无法排班");
    }

    const specialist = db
      .prepare("SELECT * FROM specialists WHERE id = ?")
      .get(specialist_id);
    if (!specialist) {
      return fail(res, "专员不存在", 1, 404);
    }

    const qualification = checkSpecialistQualified(specialist);
    if (!qualification.qualified) {
      return fail(
        res,
        `专员资质不符合上岗要求：${qualification.issues.join("；")}`,
        2,
        400,
      );
    }

    const existingShift = db
      .prepare(
        `
      SELECT id FROM schedules 
      WHERE schedule_date = ? AND specialist_id = ?
      LIMIT 1
    `,
      )
      .get(schedule_date, specialist_id);

    if (existingShift) {
      return fail(res, "该专员当天已有排班，不能重复派活", 3, 400);
    }

    const routeOccupied = db
      .prepare(
        `
      SELECT id FROM schedules 
      WHERE schedule_date = ? AND route_id = ?
        AND (shift_type = ? OR shift_type = 'both' OR ? = 'both')
      LIMIT 1
    `,
      )
      .get(schedule_date, route_id, shift_type, shift_type);

    if (routeOccupied) {
      return fail(res, "该线路该班次当天已有排班");
    }

    const sql = `INSERT INTO schedules 
      (schedule_date, shift_type, route_id, specialist_id, 
       vehicle_no, driver_name, driver_phone, status, remark)
      VALUES (@schedule_date, @shift_type, @route_id, @specialist_id,
              @vehicle_no, @driver_name, @driver_phone, @status, @remark)`;

    const result = db.prepare(sql).run({
      schedule_date,
      shift_type,
      route_id,
      specialist_id,
      vehicle_no,
      driver_name,
      driver_phone,
      status,
      remark,
    });

    success(res, { id: result.lastInsertRowid }, "创建排班成功");
  } catch (err) {
    fail(res, err.message);
  }
});

router.put("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare("SELECT * FROM schedules WHERE id = ?").get(id);

    if (!existing) {
      return fail(res, "排班不存在", 1, 404);
    }

    const {
      schedule_date,
      shift_type,
      route_id,
      specialist_id,
      vehicle_no,
      driver_name,
      driver_phone,
      status,
      actual_start_time,
      actual_end_time,
      remark,
    } = req.body;

    if (schedule_date && !isValidDate(schedule_date)) {
      return fail(res, "排班日期格式不正确");
    }

    if (shift_type && !["morning", "evening", "both"].includes(shift_type)) {
      return fail(res, "班次类型只能是 morning、evening、both");
    }

    if (specialist_id) {
      const specialist = db
        .prepare("SELECT * FROM specialists WHERE id = ?")
        .get(specialist_id);
      if (!specialist) {
        return fail(res, "专员不存在", 1, 404);
      }

      const checkDate = schedule_date || existing.schedule_date;
      const qualification = checkSpecialistQualified(specialist);
      if (!qualification.qualified) {
        return fail(
          res,
          `专员资质不符合上岗要求：${qualification.issues.join("；")}`,
        );
      }

      const conflict = db
        .prepare(
          `
        SELECT id FROM schedules 
        WHERE schedule_date = ? AND specialist_id = ? AND id != ?
        LIMIT 1
      `,
        )
        .get(checkDate, specialist_id, id);

      if (conflict) {
        return fail(res, "该专员当天已有其他排班");
      }
    }

    if (route_id) {
      const route = db
        .prepare("SELECT id, status FROM routes WHERE id = ?")
        .get(route_id);
      if (!route || route.status !== "active") {
        return fail(res, "线路不存在或已停用");
      }
    }

    const updateFields = [];
    const params = { id };

    const fields = [
      "schedule_date",
      "shift_type",
      "route_id",
      "specialist_id",
      "vehicle_no",
      "driver_name",
      "driver_phone",
      "status",
      "actual_start_time",
      "actual_end_time",
      "remark",
    ];

    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = @${field}`);
        params[field] = req.body[field];
      }
    });

    updateFields.push("updated_at = datetime('now', 'localtime')");

    const sql = `UPDATE schedules SET ${updateFields.join(", ")} WHERE id = @id`;
    db.prepare(sql).run(params);

    success(res, null, "更新排班成功");
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db
      .prepare("SELECT id, status FROM schedules WHERE id = ?")
      .get(id);

    if (!existing) {
      return fail(res, "排班不存在", 1, 404);
    }

    if (["in_progress", "completed"].includes(existing.status)) {
      return fail(res, "进行中或已完成的排班不能删除");
    }

    db.prepare("DELETE FROM schedules WHERE id = ?").run(id);
    success(res, null, "删除排班成功");
  } catch (err) {
    fail(res, err.message);
  }
});

router.post("/:id/start", (req, res) => {
  try {
    const { id } = req.params;
    const schedule = db.prepare("SELECT * FROM schedules WHERE id = ?").get(id);

    if (!schedule) {
      return fail(res, "排班不存在", 1, 404);
    }

    if (schedule.status !== "scheduled") {
      return fail(res, "只有待执行的排班可以开始");
    }

    db.prepare(
      `
      UPDATE schedules SET status = 'in_progress', 
      actual_start_time = datetime('now', 'localtime'),
      updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `,
    ).run(id);

    success(res, null, "开始执行排班");
  } catch (err) {
    fail(res, err.message);
  }
});

router.post("/:id/complete", (req, res) => {
  try {
    const { id } = req.params;
    const schedule = db.prepare("SELECT * FROM schedules WHERE id = ?").get(id);

    if (!schedule) {
      return fail(res, "排班不存在", 1, 404);
    }

    if (schedule.status !== "in_progress") {
      return fail(res, "只有进行中的排班可以完成");
    }

    db.prepare(
      `
      UPDATE schedules SET status = 'completed', 
      actual_end_time = datetime('now', 'localtime'),
      updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `,
    ).run(id);

    success(res, null, "完成排班");
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
