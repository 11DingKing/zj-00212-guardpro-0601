const express = require("express");
const router = express.Router();
const db = require("../db/database");
const { success, fail } = require("../utils/helpers");

router.get("/", (req, res) => {
  try {
    const { schedule_id, trip_direction } = req.query;

    let whereClauses = [];
    let params = {};

    if (schedule_id) {
      whereClauses.push("schedule_id = @schedule_id");
      params.schedule_id = schedule_id;
    }

    if (trip_direction) {
      whereClauses.push("trip_direction = @trip_direction");
      params.trip_direction = trip_direction;
    }

    const whereSql =
      whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

    const sql = `
      SELECT tr.*, 
             s.schedule_date, s.shift_type,
             sp.name as specialist_name
      FROM trip_records tr
      LEFT JOIN schedules s ON tr.schedule_id = s.id
      LEFT JOIN specialists sp ON s.specialist_id = sp.id
      ${whereSql}
      ORDER BY tr.id DESC
    `;

    const list = db.prepare(sql).all(params);
    success(res, list);
  } catch (err) {
    fail(res, err.message);
  }
});

router.get("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const record = db
      .prepare("SELECT * FROM trip_records WHERE id = ?")
      .get(id);

    if (!record) {
      return fail(res, "跟车记录不存在", 1, 404);
    }

    success(res, record);
  } catch (err) {
    fail(res, err.message);
  }
});

router.post("/", (req, res) => {
  try {
    const {
      schedule_id,
      stop_id,
      stop_name,
      stop_order,
      trip_direction,
      record_time,
      boarded_count = 0,
      alighted_count = 0,
      on_board_count = 0,
      remark,
    } = req.body;

    if (!schedule_id || !stop_name || !trip_direction || !record_time) {
      return fail(res, "排班ID、站点名、行驶方向、记录时间为必填项");
    }

    if (!["go", "return"].includes(trip_direction)) {
      return fail(res, "行驶方向只能是 go(去程) 或 return(返程)");
    }

    if (boarded_count < 0 || alighted_count < 0 || on_board_count < 0) {
      return fail(res, "上车人数、下车人数、在车人数不能为负数");
    }

    if (trip_direction === "return" && alighted_count > 0) {
      const prevRecords = db
        .prepare(
          `
        SELECT on_board_count FROM trip_records 
        WHERE schedule_id = ? AND trip_direction = 'return'
        ORDER BY stop_order DESC LIMIT 1
      `,
        )
        .all(schedule_id);
      const currentOnBoard =
        prevRecords.length > 0 ? prevRecords[0].on_board_count : 0;
      if (alighted_count > currentOnBoard + boarded_count) {
        return fail(res, "下车人数不能超过当前车上人数");
      }
    }

    const schedule = db
      .prepare(
        `
      SELECT s.*, r.route_name 
      FROM schedules s 
      LEFT JOIN routes r ON s.route_id = r.id 
      WHERE s.id = ?
    `,
      )
      .get(schedule_id);

    if (!schedule) {
      return fail(res, "排班不存在", 1, 404);
    }

    if (schedule.status === "scheduled") {
      return fail(res, "排班尚未开始执行，请先开始排班");
    }

    const sql = `INSERT INTO trip_records 
      (schedule_id, stop_id, stop_name, stop_order, trip_direction, 
       record_time, boarded_count, alighted_count, on_board_count, remark)
      VALUES (@schedule_id, @stop_id, @stop_name, @stop_order, @trip_direction,
              @record_time, @boarded_count, @alighted_count, @on_board_count, @remark)`;

    const result = db.prepare(sql).run({
      schedule_id,
      stop_id,
      stop_name,
      stop_order,
      trip_direction,
      record_time,
      boarded_count,
      alighted_count,
      on_board_count,
      remark,
    });

    success(res, { id: result.lastInsertRowid }, "创建跟车记录成功");
  } catch (err) {
    fail(res, err.message);
  }
});

router.post("/batch", (req, res) => {
  try {
    const { schedule_id, trip_direction, records } = req.body;

    if (
      !schedule_id ||
      !trip_direction ||
      !Array.isArray(records) ||
      records.length === 0
    ) {
      return fail(res, "参数不完整，需要排班ID、行驶方向和记录数组");
    }

    if (!["go", "return"].includes(trip_direction)) {
      return fail(res, "行驶方向只能是 go(去程) 或 return(返程)");
    }

    for (const rec of records) {
      if (
        (rec.boarded_count || 0) < 0 ||
        (rec.alighted_count || 0) < 0 ||
        (rec.on_board_count || 0) < 0
      ) {
        return fail(res, "上车人数、下车人数、在车人数不能为负数");
      }
    }

    const schedule = db
      .prepare("SELECT * FROM schedules WHERE id = ?")
      .get(schedule_id);
    if (!schedule) {
      return fail(res, "排班不存在", 1, 404);
    }

    const insertMany = db.transaction((recs) => {
      const stmt = db.prepare(`INSERT INTO trip_records 
        (schedule_id, stop_id, stop_name, stop_order, trip_direction, 
         record_time, boarded_count, alighted_count, on_board_count, remark)
        VALUES (@schedule_id, @stop_id, @stop_name, @stop_order, @trip_direction,
                @record_time, @boarded_count, @alighted_count, @on_board_count, @remark)`);

      const ids = [];
      for (const rec of recs) {
        if (!rec.stop_name || !rec.record_time) continue;
        const result = stmt.run({
          schedule_id,
          trip_direction,
          stop_id: rec.stop_id || null,
          stop_name: rec.stop_name,
          stop_order: rec.stop_order || null,
          record_time: rec.record_time,
          boarded_count: rec.boarded_count || 0,
          alighted_count: rec.alighted_count || 0,
          on_board_count: rec.on_board_count || 0,
          remark: rec.remark || null,
        });
        ids.push(result.lastInsertRowid);
      }
      return ids;
    });

    const ids = insertMany(records);

    success(
      res,
      { ids, count: ids.length },
      `批量创建${ids.length}条跟车记录成功`,
    );
  } catch (err) {
    fail(res, err.message);
  }
});

router.put("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db
      .prepare("SELECT id FROM trip_records WHERE id = ?")
      .get(id);

    if (!existing) {
      return fail(res, "跟车记录不存在", 1, 404);
    }

    if (
      (req.body.boarded_count !== undefined && req.body.boarded_count < 0) ||
      (req.body.alighted_count !== undefined && req.body.alighted_count < 0) ||
      (req.body.on_board_count !== undefined && req.body.on_board_count < 0)
    ) {
      return fail(res, "上车人数、下车人数、在车人数不能为负数");
    }

    const updateFields = [];
    const params = { id };

    const fields = [
      "stop_id",
      "stop_name",
      "stop_order",
      "trip_direction",
      "record_time",
      "boarded_count",
      "alighted_count",
      "on_board_count",
      "remark",
    ];

    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = @${field}`);
        params[field] = req.body[field];
      }
    });

    if (updateFields.length === 0) {
      return fail(res, "没有需要更新的字段");
    }

    const sql = `UPDATE trip_records SET ${updateFields.join(", ")} WHERE id = @id`;
    db.prepare(sql).run(params);

    success(res, null, "更新跟车记录成功");
  } catch (err) {
    fail(res, err.message);
  }
});

router.delete("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db
      .prepare("SELECT id FROM trip_records WHERE id = ?")
      .get(id);

    if (!existing) {
      return fail(res, "跟车记录不存在", 1, 404);
    }

    db.prepare("DELETE FROM trip_records WHERE id = ?").run(id);
    success(res, null, "删除跟车记录成功");
  } catch (err) {
    fail(res, err.message);
  }
});

module.exports = router;
