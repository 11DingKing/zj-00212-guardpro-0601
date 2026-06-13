const db = require("./database");
const moment = require("moment");

function seedData() {
  const existingCount = db
    .prepare("SELECT COUNT(*) as cnt FROM specialists")
    .get().cnt;
  if (existingCount > 0) {
    console.log("数据库已有数据，跳过初始化");
    return;
  }

  const seedAll = db.transaction(() => {
    const specialistData = [
      {
        name: "王秀兰",
        gender: "女",
        phone: "13800138001",
        id_card: "330102198501011234",
        employee_no: "HX2024001",
        hire_date: "2023-03-15",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2026-08-15",
        first_aid_expiry_date: "2026-06-20",
        address: "杭州市西湖区文三路100号",
        remark: "有5年护学经验",
      },
      {
        name: "李桂花",
        gender: "女",
        phone: "13800138002",
        id_card: "330102198602022345",
        employee_no: "HX2024002",
        hire_date: "2023-05-20",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2026-10-10",
        first_aid_expiry_date: "2026-11-05",
        address: "杭州市拱墅区莫干山路200号",
      },
      {
        name: "张美华",
        gender: "女",
        phone: "13800138003",
        id_card: "330102198703033456",
        employee_no: "HX2024003",
        hire_date: "2023-07-01",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2026-07-30",
        first_aid_expiry_date: "2026-09-15",
        address: "杭州市上城区解放路50号",
      },
      {
        name: "刘淑芬",
        gender: "女",
        phone: "13800138004",
        id_card: "330102198804044567",
        employee_no: "HX2024004",
        hire_date: "2023-09-10",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2026-12-20",
        first_aid_expiry_date: "2027-01-10",
        address: "杭州市滨江区江南大道300号",
      },
      {
        name: "陈雅琴",
        gender: "女",
        phone: "13800138005",
        id_card: "330102198905055678",
        employee_no: "HX2024005",
        hire_date: "2023-11-25",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2026-05-25",
        first_aid_expiry_date: "2026-06-30",
        address: "杭州市江干区钱江路400号",
        remark: "即将到期需要复训",
      },
      {
        name: "赵雪梅",
        gender: "女",
        phone: "13800138006",
        id_card: "330102199006066789",
        employee_no: "HX2024006",
        hire_date: "2024-01-15",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2027-03-20",
        first_aid_expiry_date: "2027-04-15",
        address: "杭州市余杭区文一西路500号",
      },
      {
        name: "孙丽娟",
        gender: "女",
        phone: "13800138007",
        id_card: "330102199107077890",
        employee_no: "HX2024007",
        hire_date: "2024-02-20",
        training_certified: 1,
        first_aid_certified: 0,
        training_expiry_date: "2027-05-10",
        first_aid_expiry_date: null,
        address: "杭州市萧山区市心中路600号",
        remark: "缺急救资质，暂不可排班",
      },
      {
        name: "周翠英",
        gender: "女",
        phone: "13800138008",
        id_card: "330102199208088901",
        employee_no: "HX2024008",
        hire_date: "2024-03-25",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2027-07-01",
        first_aid_expiry_date: "2027-06-20",
        address: "杭州市西湖区古墩路700号",
      },
      {
        name: "吴爱华",
        gender: "女",
        phone: "13800138009",
        id_card: "330102199309099012",
        employee_no: "HX2024009",
        hire_date: "2024-04-30",
        training_certified: 0,
        first_aid_certified: 0,
        training_expiry_date: null,
        first_aid_expiry_date: null,
        address: "杭州市拱墅区湖墅南路800号",
        status: "active",
        remark: "新入职，待培训",
      },
      {
        name: "郑小英",
        gender: "女",
        phone: "13800138010",
        id_card: "330102199410100123",
        employee_no: "HX2024010",
        hire_date: "2024-05-15",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2026-11-30",
        first_aid_expiry_date: "2026-12-25",
        address: "杭州市上城区庆春路900号",
      },
      {
        name: "钱凤英",
        gender: "女",
        phone: "13800138011",
        id_card: "330102199511111234",
        employee_no: "HX2024011",
        hire_date: "2024-06-01",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2027-09-15",
        first_aid_expiry_date: "2027-08-30",
        address: "杭州市滨江区东信大道1000号",
      },
      {
        name: "冯桂英",
        gender: "女",
        phone: "13800138012",
        id_card: "330102199612122345",
        employee_no: "HX2024012",
        hire_date: "2024-06-15",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2027-11-01",
        first_aid_expiry_date: "2027-10-20",
        address: "杭州市江干区下沙路1100号",
      },
      {
        name: "陆秀珍",
        gender: "女",
        phone: "13800138013",
        id_card: "330102199703034567",
        employee_no: "HX2024013",
        hire_date: "2024-07-01",
        training_certified: 1,
        first_aid_certified: 1,
        training_expiry_date: "2027-08-20",
        first_aid_expiry_date: "2027-07-15",
        address: "杭州市西湖区学院路1200号",
      },
    ];

    const insertSpecialist = db.prepare(`INSERT INTO specialists 
      (name, gender, phone, id_card, address, employee_no, hire_date, status,
       training_certified, first_aid_certified, training_expiry_date, first_aid_expiry_date, remark)
      VALUES (@name, @gender, @phone, @id_card, @address, @employee_no, @hire_date, 'active',
              @training_certified, @first_aid_certified, @training_expiry_date, @first_aid_expiry_date, @remark)`);

    const specialistIds = [];
    for (const sp of specialistData) {
      const normalizedSp = {
        ...sp,
        remark: sp.remark || null,
        status: sp.status || "active",
      };
      const result = insertSpecialist.run(normalizedSp);
      specialistIds.push(result.lastInsertRowid);
    }
    console.log(`✅ 插入 ${specialistIds.length} 名专员档案`);

    const certData = [
      {
        specialist_idx: 0,
        cert_type: "training",
        cert_no: "PX202408001",
        issue_date: "2024-08-15",
        expiry_date: "2026-08-15",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 0,
        cert_type: "first_aid",
        cert_no: "JJ202406001",
        issue_date: "2024-06-20",
        expiry_date: "2026-06-20",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 1,
        cert_type: "training",
        cert_no: "PX202410002",
        issue_date: "2024-10-10",
        expiry_date: "2026-10-10",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 1,
        cert_type: "first_aid",
        cert_no: "JJ202411002",
        issue_date: "2024-11-05",
        expiry_date: "2026-11-05",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 2,
        cert_type: "training",
        cert_no: "PX202407003",
        issue_date: "2024-07-30",
        expiry_date: "2026-07-30",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 2,
        cert_type: "first_aid",
        cert_no: "JJ202409003",
        issue_date: "2024-09-15",
        expiry_date: "2026-09-15",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 3,
        cert_type: "training",
        cert_no: "PX202412004",
        issue_date: "2024-12-20",
        expiry_date: "2026-12-20",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 3,
        cert_type: "first_aid",
        cert_no: "JJ202501004",
        issue_date: "2025-01-10",
        expiry_date: "2027-01-10",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 4,
        cert_type: "training",
        cert_no: "PX202405005",
        issue_date: "2024-05-25",
        expiry_date: "2026-05-25",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 4,
        cert_type: "first_aid",
        cert_no: "JJ202406005",
        issue_date: "2024-06-30",
        expiry_date: "2026-06-30",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 5,
        cert_type: "training",
        cert_no: "PX202503006",
        issue_date: "2025-03-20",
        expiry_date: "2027-03-20",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 5,
        cert_type: "first_aid",
        cert_no: "JJ202504006",
        issue_date: "2025-04-15",
        expiry_date: "2027-04-15",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 6,
        cert_type: "training",
        cert_no: "PX202505007",
        issue_date: "2025-05-10",
        expiry_date: "2027-05-10",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 7,
        cert_type: "training",
        cert_no: "PX202507008",
        issue_date: "2025-07-01",
        expiry_date: "2027-07-01",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 7,
        cert_type: "first_aid",
        cert_no: "JJ202506008",
        issue_date: "2025-06-20",
        expiry_date: "2027-06-20",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 9,
        cert_type: "training",
        cert_no: "PX202411010",
        issue_date: "2024-11-30",
        expiry_date: "2026-11-30",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 9,
        cert_type: "first_aid",
        cert_no: "JJ202412010",
        issue_date: "2024-12-25",
        expiry_date: "2026-12-25",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 10,
        cert_type: "training",
        cert_no: "PX202509011",
        issue_date: "2025-09-15",
        expiry_date: "2027-09-15",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 10,
        cert_type: "first_aid",
        cert_no: "JJ202508011",
        issue_date: "2025-08-30",
        expiry_date: "2027-08-30",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 11,
        cert_type: "training",
        cert_no: "PX202511012",
        issue_date: "2025-11-01",
        expiry_date: "2027-11-01",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 11,
        cert_type: "first_aid",
        cert_no: "JJ202510012",
        issue_date: "2025-10-20",
        expiry_date: "2027-10-20",
        issuer: "杭州市红十字会",
      },
      {
        specialist_idx: 12,
        cert_type: "training",
        cert_no: "PX202508013",
        issue_date: "2025-08-20",
        expiry_date: "2027-08-20",
        issuer: "杭州市教育局护学培训中心",
      },
      {
        specialist_idx: 12,
        cert_type: "first_aid",
        cert_no: "JJ202507013",
        issue_date: "2025-07-15",
        expiry_date: "2027-07-15",
        issuer: "杭州市红十字会",
      },
    ];

    const insertCert = db.prepare(`INSERT INTO certifications 
      (specialist_id, cert_type, cert_no, issue_date, expiry_date, issuer)
      VALUES (@specialist_id, @cert_type, @cert_no, @issue_date, @expiry_date, @issuer)`);

    let certCount = 0;
    for (const c of certData) {
      insertCert.run({
        ...c,
        specialist_id: specialistIds[c.specialist_idx],
      });
      certCount++;
    }
    console.log(`✅ 插入 ${certCount} 条资质证书`);

    const routeData = [
      {
        route_name: "学军小学1号线",
        route_code: "XJ-001",
        start_point: "三坝地铁站B口",
        end_point: "学军小学紫金港校区",
        estimated_minutes: 45,
        remark: "覆盖三坝、紫金港区域",
      },
      {
        route_name: "学军小学2号线",
        route_code: "XJ-002",
        start_point: "蒋村公交中心站",
        end_point: "学军小学紫金港校区",
        estimated_minutes: 35,
        remark: "覆盖蒋村、西溪区域",
      },
      {
        route_name: "文一街小学1号线",
        route_code: "WY-001",
        start_point: "和睦地铁站",
        end_point: "文一街小学本部",
        estimated_minutes: 30,
        remark: "覆盖和睦、大关区域",
      },
      {
        route_name: "文一街小学2号线",
        route_code: "WY-002",
        start_point: "打铁关地铁站",
        end_point: "文一街小学文一校区",
        estimated_minutes: 40,
        remark: "覆盖打铁关、朝晖区域",
      },
      {
        route_name: "胜利小学1号线",
        route_code: "SL-001",
        start_point: "近江地铁站",
        end_point: "胜利小学新城校区",
        estimated_minutes: 25,
        remark: "覆盖近江、望江区域",
      },
    ];

    const insertRoute = db.prepare(`INSERT INTO routes 
      (route_name, route_code, start_point, end_point, estimated_minutes, status, remark)
      VALUES (@route_name, @route_code, @start_point, @end_point, @estimated_minutes, 'active', @remark)`);

    const routeIds = [];
    for (const r of routeData) {
      const result = insertRoute.run(r);
      routeIds.push(result.lastInsertRowid);
    }
    console.log(`✅ 插入 ${routeIds.length} 条线路`);

    const stopData = [
      {
        route_idx: 0,
        stops: [
          {
            stop_name: "三坝地铁站B口",
            morning_arrival_time: "06:50",
            evening_arrival_time: "16:40",
            student_count: 8,
            address: "古墩路与萍水西街交叉口",
          },
          {
            stop_name: "耀江文鼎苑南门",
            morning_arrival_time: "06:58",
            evening_arrival_time: "16:48",
            student_count: 6,
            address: "萍水西街199号",
          },
          {
            stop_name: "圣苑小区东门",
            morning_arrival_time: "07:05",
            evening_arrival_time: "16:55",
            student_count: 7,
            address: "古墩路599号",
          },
          {
            stop_name: "紫金港湾北区",
            morning_arrival_time: "07:12",
            evening_arrival_time: "17:02",
            student_count: 5,
            address: "紫金港路21号",
          },
          {
            stop_name: "学军小学紫金港校区",
            morning_arrival_time: "07:25",
            evening_arrival_time: "17:15",
            student_count: 4,
            address: "蓬桥街88号",
          },
        ],
      },
      {
        route_idx: 1,
        stops: [
          {
            stop_name: "蒋村公交中心站",
            morning_arrival_time: "06:55",
            evening_arrival_time: "16:45",
            student_count: 7,
            address: "文一西路550号",
          },
          {
            stop_name: "西溪蝶园北门",
            morning_arrival_time: "07:02",
            evening_arrival_time: "16:52",
            student_count: 6,
            address: "双龙街118号",
          },
          {
            stop_name: "西溪里南门",
            morning_arrival_time: "07:08",
            evening_arrival_time: "16:58",
            student_count: 5,
            address: "紫霞街333号",
          },
          {
            stop_name: "万科西庐东门",
            morning_arrival_time: "07:15",
            evening_arrival_time: "17:05",
            student_count: 6,
            address: "崇仁路99号",
          },
          {
            stop_name: "学军小学紫金港校区",
            morning_arrival_time: "07:28",
            evening_arrival_time: "17:18",
            student_count: 4,
            address: "蓬桥街88号",
          },
        ],
      },
      {
        route_idx: 2,
        stops: [
          {
            stop_name: "和睦地铁站C口",
            morning_arrival_time: "07:00",
            evening_arrival_time: "16:50",
            student_count: 8,
            address: "莫干山路766号",
          },
          {
            stop_name: "和睦新村南门",
            morning_arrival_time: "07:06",
            evening_arrival_time: "16:56",
            student_count: 5,
            address: "莫干山路633号",
          },
          {
            stop_name: "大关小区北",
            morning_arrival_time: "07:12",
            evening_arrival_time: "17:02",
            student_count: 6,
            address: "大关路276号",
          },
          {
            stop_name: "通信市场",
            morning_arrival_time: "07:18",
            evening_arrival_time: "17:08",
            student_count: 5,
            address: "上塘路388号",
          },
          {
            stop_name: "文一街小学本部",
            morning_arrival_time: "07:25",
            evening_arrival_time: "17:15",
            student_count: 3,
            address: "文一路40号",
          },
        ],
      },
      {
        route_idx: 3,
        stops: [
          {
            stop_name: "打铁关地铁站A口",
            morning_arrival_time: "06:55",
            evening_arrival_time: "16:45",
            student_count: 9,
            address: "绍兴路与东新路交叉口",
          },
          {
            stop_name: "和平小区",
            morning_arrival_time: "07:02",
            evening_arrival_time: "16:52",
            student_count: 6,
            address: "朝晖路169号",
          },
          {
            stop_name: "朝晖五区",
            morning_arrival_time: "07:09",
            evening_arrival_time: "16:59",
            student_count: 5,
            address: "河东街36号",
          },
          {
            stop_name: "朝晖九区",
            morning_arrival_time: "07:16",
            evening_arrival_time: "17:06",
            student_count: 4,
            address: "潮王路70号",
          },
          {
            stop_name: "文一街小学文一校区",
            morning_arrival_time: "07:28",
            evening_arrival_time: "17:18",
            student_count: 3,
            address: "文一路270号",
          },
        ],
      },
      {
        route_idx: 4,
        stops: [
          {
            stop_name: "近江地铁站C口",
            morning_arrival_time: "07:05",
            evening_arrival_time: "16:55",
            student_count: 7,
            address: "婺江路433号",
          },
          {
            stop_name: "近江九园",
            morning_arrival_time: "07:10",
            evening_arrival_time: "17:00",
            student_count: 5,
            address: "近江北路86号",
          },
          {
            stop_name: "望江新园",
            morning_arrival_time: "07:16",
            evening_arrival_time: "17:06",
            student_count: 6,
            address: "望江路30号",
          },
          {
            stop_name: "胜利小学新城校区",
            morning_arrival_time: "07:25",
            evening_arrival_time: "17:15",
            student_count: 4,
            address: "富春路199号",
          },
        ],
      },
    ];

    const insertStop = db.prepare(`INSERT INTO stops 
      (route_id, stop_name, stop_order, address, morning_arrival_time, evening_arrival_time, student_count)
      VALUES (@route_id, @stop_name, @stop_order, @address, @morning_arrival_time, @evening_arrival_time, @student_count)`);

    let stopCount = 0;
    for (const rd of stopData) {
      for (let i = 0; i < rd.stops.length; i++) {
        const s = rd.stops[i];
        insertStop.run({
          ...s,
          stop_order: i + 1,
          route_id: routeIds[rd.route_idx],
        });
        stopCount++;
      }
    }
    console.log(`✅ 插入 ${stopCount} 个站点`);

    const today = moment();
    const weekStart = today.clone().startOf("isoWeek");
    const qualifiedIndexes = [0, 1, 2, 3, 5, 7, 9, 10, 11, 12];
    const drivers = [
      { name: "陈师傅", phone: "13900139001", vehicle: "浙A·12345" },
      { name: "李师傅", phone: "13900139002", vehicle: "浙A·23456" },
      { name: "王师傅", phone: "13900139003", vehicle: "浙A·34567" },
      { name: "张师傅", phone: "13900139004", vehicle: "浙A·45678" },
      { name: "刘师傅", phone: "13900139005", vehicle: "浙A·56789" },
    ];

    const insertSchedule = db.prepare(`INSERT INTO schedules 
      (schedule_date, shift_type, route_id, specialist_id, vehicle_no, driver_name, driver_phone, status,
       actual_start_time, actual_end_time, remark)
      VALUES (@schedule_date, @shift_type, @route_id, @specialist_id, @vehicle_no, @driver_name, @driver_phone, @status,
              @actual_start_time, @actual_end_time, @remark)`);

    const scheduleIds = [];
    let scheduleCount = 0;

    const usedSpecialistPerDay = {};

    for (let day = 0; day < 7; day++) {
      const scheduleDate = weekStart.clone().add(day, "days");
      const dateStr = scheduleDate.format("YYYY-MM-DD");
      const isPast = scheduleDate.isBefore(today, "day");
      const isToday = scheduleDate.isSame(today, "day");

      if (!usedSpecialistPerDay[dateStr]) {
        usedSpecialistPerDay[dateStr] = new Set();
      }

      for (let routeIdx = 0; routeIdx < routeIds.length; routeIdx++) {
        const shifts = ["morning", "evening"];
        for (const shift of shifts) {
          let qIndex = -1;
          for (let attempt = 0; attempt < qualifiedIndexes.length; attempt++) {
            const candidate =
              (day * 10 +
                routeIdx * 2 +
                (shift === "morning" ? 0 : 1) +
                attempt) %
              qualifiedIndexes.length;
            const specialistId = specialistIds[qualifiedIndexes[candidate]];
            if (!usedSpecialistPerDay[dateStr].has(specialistId)) {
              qIndex = candidate;
              break;
            }
          }
          if (qIndex === -1) {
            qIndex =
              (day * 10 + routeIdx * 2 + (shift === "morning" ? 0 : 1)) %
              qualifiedIndexes.length;
          }

          const chosenSpecialistId = specialistIds[qualifiedIndexes[qIndex]];
          usedSpecialistPerDay[dateStr].add(chosenSpecialistId);

          const driver =
            drivers[
              (routeIdx + (shift === "morning" ? 0 : 2)) % drivers.length
            ];

          let status = "scheduled";
          let actualStart = null;
          let actualEnd = null;
          let remark = "";

          if (isPast) {
            status = "completed";
            if (shift === "morning") {
              actualStart = `${dateStr} 06:45:00`;
              actualEnd = `${dateStr} 07:40:00`;
            } else {
              actualStart = `${dateStr} 16:30:00`;
              actualEnd = `${dateStr} 17:25:00`;
            }
          } else if (isToday) {
            if (shift === "morning" && today.hour() >= 8) {
              status = "completed";
              actualStart = `${dateStr} 06:45:00`;
              actualEnd = `${dateStr} 07:40:00`;
            } else if (
              shift === "evening" &&
              today.hour() >= 17 &&
              today.minute() >= 30
            ) {
              status = "completed";
              actualStart = `${dateStr} 16:30:00`;
              actualEnd = `${dateStr} 17:25:00`;
            } else if (
              (shift === "morning" && today.hour() >= 6 && today.hour() < 8) ||
              (shift === "evening" && today.hour() >= 16 && today.hour() < 17)
            ) {
              status = "in_progress";
              if (shift === "morning") {
                actualStart = `${dateStr} 06:45:00`;
              } else {
                actualStart = `${dateStr} 16:30:00`;
              }
            }
          }

          const result = insertSchedule.run({
            schedule_date: dateStr,
            shift_type: shift,
            route_id: routeIds[routeIdx],
            specialist_id: chosenSpecialistId,
            vehicle_no: driver.vehicle,
            driver_name: driver.name,
            driver_phone: driver.phone,
            status,
            actual_start_time: actualStart,
            actual_end_time: actualEnd,
            remark,
          });

          scheduleIds.push({
            id: result.lastInsertRowid,
            date: dateStr,
            shift,
            routeIdx,
            status,
          });
          scheduleCount++;
        }
      }
    }
    console.log(`✅ 插入 ${scheduleCount} 条排班记录（一周）`);

    const completedSchedules = scheduleIds.filter(
      (s) => s.status === "completed" || s.status === "in_progress",
    );

    const insertTripRecord = db.prepare(`INSERT INTO trip_records 
      (schedule_id, stop_id, stop_name, stop_order, trip_direction, record_time,
       boarded_count, alighted_count, on_board_count, remark)
      VALUES (@schedule_id, @stop_id, @stop_name, @stop_order, @trip_direction, @record_time,
              @boarded_count, @alighted_count, @on_board_count, @remark)`);

    const insertIncident = db.prepare(`INSERT INTO incidents 
      (schedule_id, specialist_id, incident_type, incident_level, incident_time,
       location, student_name, description, handling_measures, status)
      VALUES (@schedule_id, @specialist_id, @incident_type, @incident_level, @incident_time,
              @location, @student_name, @description, @handling_measures, @status)`);

    let tripRecordCount = 0;
    let incidentCount = 0;

    const incidentTemplates = [
      {
        type: "seatbelt_violation",
        level: "normal",
        desc: "学生张三未系安全带，经提醒已系好",
        name: "张三",
        handling: "口头提醒，家长告知",
      },
      {
        type: "student_illness",
        level: "warning",
        desc: "学生李四在车上反映头晕，额头微烫",
        name: "李四",
        handling: "联系家长接回，登记在册",
      },
      {
        type: "student_missing",
        level: "urgent",
        desc: "站点未接到学生王五，电话联系家长后得知请假",
        name: "王五",
        handling: "联系家长确认，记录请假",
      },
      {
        type: "seatbelt_violation",
        level: "normal",
        desc: "行驶中发现学生赵六解开安全带",
        name: "赵六",
        handling: "即时制止，教育安全带重要性",
      },
      {
        type: "traffic_delay",
        level: "normal",
        desc: "莫干山路堵车，预计延误10分钟",
        name: null,
        handling: "通知学校和沿线家长",
      },
      {
        type: "student_illness",
        level: "normal",
        desc: "学生孙七轻微晕车呕吐",
        name: "孙七",
        handling: "提供垃圾袋，调整座位通风",
      },
    ];

    for (const sched of scheduleIds) {
      if (sched.status !== "completed") continue;

      const routeStops = db
        .prepare("SELECT * FROM stops WHERE route_id = ? ORDER BY stop_order")
        .all(routeIds[sched.routeIdx]);
      if (routeStops.length === 0) continue;

      const isMorning = sched.shift === "morning";
      const direction = isMorning ? "go" : "return";
      let onboardCount = 0;

      for (const stop of routeStops) {
        const isFirst = stop.stop_order === 1;
        const isLast = stop.stop_order === routeStops.length;

        let boarded = 0,
          alighted = 0;

        if (direction === "go") {
          boarded = isLast
            ? 0
            : Math.max(
                0,
                stop.student_count + Math.floor(Math.random() * 3) - 1,
              );
          alighted = 0;
          if (isLast) {
            alighted = onboardCount;
          }
        } else {
          if (isFirst) {
            boarded = stop.student_count;
            alighted = 0;
          } else if (isLast) {
            boarded = 0;
            alighted = onboardCount;
          } else {
            boarded = 0;
            const maxAlight = onboardCount;
            const desiredAlight = Math.floor(stop.student_count * 0.8);
            alighted = Math.min(desiredAlight, maxAlight);
          }
        }

        onboardCount = onboardCount + boarded - alighted;

        let recordTime;
        if (isMorning) {
          const baseTime = stop.morning_arrival_time || "07:00";
          const [h, m] = baseTime.split(":").map(Number);
          const randomOffset = Math.floor(Math.random() * 6) - 2;
          recordTime = `${sched.date} ${String(h).padStart(2, "0")}:${String(Math.max(0, m + randomOffset)).padStart(2, "0")}:00`;
        } else {
          const baseTime = stop.evening_arrival_time || "17:00";
          const [h, m] = baseTime.split(":").map(Number);
          const randomOffset = Math.floor(Math.random() * 6) - 2;
          recordTime = `${sched.date} ${String(h).padStart(2, "0")}:${String(Math.max(0, m + randomOffset)).padStart(2, "0")}:00`;
        }

        insertTripRecord.run({
          schedule_id: sched.id,
          stop_id: stop.id,
          stop_name: stop.stop_name,
          stop_order: stop.stop_order,
          trip_direction: direction,
          record_time: recordTime,
          boarded_count: boarded,
          alighted_count: alighted,
          on_board_count: Math.max(0, onboardCount),
          remark: null,
        });
        tripRecordCount++;
      }

      const shouldHaveIncident = Math.random() < 0.25;
      if (shouldHaveIncident && incidentTemplates.length > 0) {
        const template =
          incidentTemplates[
            Math.floor(Math.random() * incidentTemplates.length)
          ];
        const specialist = db
          .prepare("SELECT specialist_id FROM schedules WHERE id = ?")
          .get(sched.id);

        const incidentHour = isMorning ? 7 : 17;
        const incidentMin = 15 + Math.floor(Math.random() * 30);
        const incidentTime = `${sched.date} ${String(incidentHour).padStart(2, "0")}:${String(incidentMin).padStart(2, "0")}:00`;

        insertIncident.run({
          schedule_id: sched.id,
          specialist_id: specialist.specialist_id,
          incident_type: template.type,
          incident_level: template.level,
          incident_time: incidentTime,
          location:
            routeStops[Math.floor(Math.random() * routeStops.length)].stop_name,
          student_name: template.name,
          description: template.desc,
          handling_measures: template.handling,
          status: "resolved",
        });
        incidentCount++;
      }
    }

    console.log(`✅ 插入 ${tripRecordCount} 条跟车记录`);
    console.log(`✅ 插入 ${incidentCount} 条事件上报记录`);

    const firstNames = [
      "张",
      "李",
      "王",
      "刘",
      "陈",
      "杨",
      "黄",
      "赵",
      "周",
      "吴",
      "徐",
      "孙",
      "马",
      "朱",
      "胡",
      "林",
      "郭",
      "何",
      "高",
      "罗",
    ];
    const givenNames = [
      "明",
      "华",
      "芳",
      "静",
      "敏",
      "丽",
      "强",
      "磊",
      "军",
      "洋",
      "勇",
      "艳",
      "杰",
      "涛",
      "明",
      "超",
      "秀英",
      "霞",
      "平",
      "刚",
    ];
    const parents = ["爸爸", "妈妈", "爷爷", "奶奶", "外公", "外婆"];
    const schools = [
      "学军小学",
      "文一街小学",
      "胜利小学",
      "文三街小学",
      "西湖小学",
    ];

    const allStops = db
      .prepare(
        "SELECT id, route_id, stop_name, stop_order FROM stops ORDER BY route_id, stop_order",
      )
      .all();

    const insertStudent = db.prepare(`INSERT INTO students
      (name, gender, school, grade, class, student_no, route_id,
       morning_pickup_stop_id, evening_dropoff_stop_id,
       parent_name, parent_phone, emergency_contact, status, remark)
      VALUES (@name, @gender, @school, @grade, @class, @student_no, @route_id,
              @morning_pickup_stop_id, @evening_dropoff_stop_id,
              @parent_name, @parent_phone, @emergency_contact, 'active', @remark)`);

    let studentCount = 0;
    let phoneCounter = 13500000001;

    for (const routeIdx in routeIds) {
      const routeId = routeIds[routeIdx];
      const routeStops = allStops.filter((s) => s.route_id === routeId);
      if (routeStops.length < 2) continue;

      const school = schools[routeIdx % schools.length];

      for (let i = 0; i < 8 + Math.floor(Math.random() * 5); i++) {
        const firstName =
          firstNames[Math.floor(Math.random() * firstNames.length)];
        const givenName =
          givenNames[Math.floor(Math.random() * givenNames.length)];
        const name = firstName + givenName;
        const gender = Math.random() > 0.5 ? "男" : "女";
        const grade = Math.floor(Math.random() * 6) + 1;
        const className = Math.floor(Math.random() * 4) + 1;
        const studentNo = `X${routeId}${String(studentCount + 1).padStart(4, "0")}`;

        const pickupIdx = Math.floor(Math.random() * (routeStops.length - 1));
        const pickupStop = routeStops[pickupIdx];

        let dropoffIdx = pickupIdx;
        while (dropoffIdx === pickupIdx || dropoffIdx < pickupIdx) {
          dropoffIdx = Math.floor(Math.random() * routeStops.length);
        }
        const dropoffStop = routeStops[routeStops.length - 1];

        const parentRelation =
          parents[Math.floor(Math.random() * parents.length)];
        const parentName = firstName + parentRelation;
        const parentPhone = String(phoneCounter++);
        const emergencyContact =
          Math.random() > 0.5 ? String(phoneCounter++) : null;

        insertStudent.run({
          name,
          gender,
          school,
          grade: grade + "年级",
          class: className + "班",
          student_no: studentNo,
          route_id: routeId,
          morning_pickup_stop_id: pickupStop.id,
          evening_dropoff_stop_id: dropoffStop.id,
          parent_name: parentName,
          parent_phone: parentPhone,
          emergency_contact: emergencyContact,
          remark: null,
        });
        studentCount++;
      }
    }

    console.log(`✅ 插入 ${studentCount} 名学生档案`);

    const insertAttendance = db.prepare(`INSERT INTO attendance_records
      (schedule_id, student_id, trip_direction, stop_id, status, record_time, remark)
      VALUES (@schedule_id, @student_id, @trip_direction, @stop_id, @status, @record_time, @remark)`);

    let attendanceCount = 0;

    for (const sched of scheduleIds) {
      if (sched.status !== "completed") continue;

      const students = db
        .prepare(
          `
        SELECT s.id, s.morning_pickup_stop_id, s.evening_dropoff_stop_id
        FROM students s
        WHERE s.route_id = ? AND s.status = 'active'
      `,
        )
        .all(routeIds[sched.routeIdx]);

      if (students.length === 0) continue;

      const isMorning = sched.shift === "morning";
      const direction = isMorning ? "go" : "return";

      for (const student of students) {
        const random = Math.random();
        let status = "boarded";
        if (random < 0.05) {
          status = "absent";
        } else if (random < 0.1) {
          status = "missed";
        }

        const stopId =
          direction === "go"
            ? student.morning_pickup_stop_id
            : student.evening_dropoff_stop_id;
        const baseTime = isMorning ? "07:00" : "17:00";
        const [h, m] = baseTime.split(":").map(Number);
        const randomOffset = Math.floor(Math.random() * 20);
        const recordTime = `${sched.date} ${String(h).padStart(2, "0")}:${String(m + randomOffset).padStart(2, "0")}:00`;

        insertAttendance.run({
          schedule_id: sched.id,
          student_id: student.id,
          trip_direction: direction,
          stop_id: stopId,
          status:
            status === "boarded"
              ? direction === "go"
                ? "boarded"
                : "alighted"
              : status,
          record_time:
            status === "absent" || status === "missed" ? null : recordTime,
          remark: null,
        });
        attendanceCount++;
      }
    }

    console.log(`✅ 插入 ${attendanceCount} 条考勤记录`);
  });

  seedAll();
  const today = moment();
  const weekStartForLog = today.clone().startOf("isoWeek");
  console.log("\n🎉 数据初始化完成！");
  console.log(
    "📅 排班日期范围：",
    weekStartForLog.format("YYYY-MM-DD"),
    "至",
    weekStartForLog.clone().add(6, "days").format("YYYY-MM-DD"),
  );
}

seedData();

module.exports = { seedData };
