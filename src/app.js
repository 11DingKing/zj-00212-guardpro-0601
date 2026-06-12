const express = require("express");
const cors = require("cors");
const path = require("path");

require("./db/database");
require("./db/seed");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.json({
    code: 0,
    message: "护学专员管理系统 API 服务运行正常",
    data: {
      service: "GuardPro - 通学专车护学专员管理系统",
      version: "1.0.0",
      timestamp: new Date().toLocaleString("zh-CN"),
      endpoints: {
        specialists: "/api/specialists",
        schedules: "/api/schedules",
        trip_records: "/api/trip-records",
        incidents: "/api/incidents",
        statistics: "/api/statistics",
        routes: "/api/routes",
        students: "/api/students",
        attendance: "/api/attendance",
      },
    },
  });
});

app.use("/api/specialists", require("./routes/specialists"));
app.use("/api/schedules", require("./routes/schedules"));
app.use("/api/trip-records", require("./routes/trip_records"));
app.use("/api/incidents", require("./routes/incidents"));
app.use("/api/statistics", require("./routes/statistics"));
app.use("/api/routes", require("./routes/routes"));
app.use("/api/students", require("./routes/students"));
app.use("/api/attendance", require("./routes/attendance"));

app.get("/api/health", (req, res) => {
  res.json({
    code: 0,
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use((req, res) => {
  res.status(404).json({
    code: 404,
    message: "接口不存在",
    data: null,
  });
});

app.use((err, req, res, next) => {
  console.error("服务器错误:", err);
  res.status(500).json({
    code: 500,
    message: "服务器内部错误: " + err.message,
    data: null,
  });
});

app.listen(PORT, () => {
  console.log("\n" + "=".repeat(60));
  console.log("🚀  护学专员管理系统 API 服务已启动");
  console.log("📍  服务地址: http://localhost:" + PORT);
  console.log("📖  健康检查: http://localhost:" + PORT + "/api/health");
  console.log("🌐  根路径:     http://localhost:" + PORT + "/");
  console.log("=".repeat(60));
  console.log("\n📋 主要接口列表:");
  console.log("  ───────────────────────────────────────────────");
  console.log("  👤 专员管理     /api/specialists");
  console.log("  📅 排班管理     /api/schedules");
  console.log("  🚗 跟车记录     /api/trip-records");
  console.log("  🚨 事件上报     /api/incidents");
  console.log("  📊 统计分析     /api/statistics");
  console.log("  🛣️  线路站点     /api/routes");
  console.log("  👶 学生名册     /api/students");
  console.log("  ✅ 考勤点名     /api/attendance");
  console.log("  ───────────────────────────────────────────────\n");
});

module.exports = app;
