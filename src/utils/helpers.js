const moment = require("moment");

function success(res, data = null, message = "操作成功") {
  res.json({
    code: 0,
    message,
    data,
  });
}

function fail(res, message = "操作失败", code = 1, status = 400) {
  res.status(status).json({
    code,
    message,
    data: null,
  });
}

function validatePhone(phone) {
  return /^1[3-9]\d{9}$/.test(phone);
}

function validateIdCard(idCard) {
  return /(^\d{15}$)|(^\d{18}$)|(^\d{17}(\d|X|x)$)/.test(idCard);
}

function isValidDate(dateStr, format = "YYYY-MM-DD") {
  return moment(dateStr, format, true).isValid();
}

function isCertValid(expiryDate) {
  if (!expiryDate) return true;
  return moment(expiryDate).isAfter(moment());
}

function isCertExpiringSoon(expiryDate, days = 30) {
  if (!expiryDate) return false;
  const expiry = moment(expiryDate);
  const now = moment();
  return expiry.isAfter(now) && expiry.diff(now, "days") <= days;
}

function checkSpecialistQualified(specialist) {
  const issues = [];

  if (specialist.status !== "active") {
    issues.push("专员状态非在职");
  }

  if (!specialist.training_certified) {
    issues.push("未取得培训合格证");
  } else if (!isCertValid(specialist.training_expiry_date)) {
    issues.push("培训合格证已过期");
  }

  if (!specialist.first_aid_certified) {
    issues.push("未取得急救资质证");
  } else if (!isCertValid(specialist.first_aid_expiry_date)) {
    issues.push("急救资质证已过期");
  }

  return {
    qualified: issues.length === 0,
    issues,
  };
}

function paginate(query, page = 1, pageSize = 10) {
  const offset = (page - 1) * pageSize;
  return {
    ...query,
    limit: pageSize,
    offset,
  };
}

function getMonthDateRange(month) {
  const now = moment();
  const targetMonth = month || now.format("YYYY-MM");
  const [year, m] = targetMonth.split("-").map(Number);
  const startDate = moment([year, m - 1])
    .startOf("month")
    .format("YYYY-MM-DD");
  const endDate = moment([year, m - 1])
    .endOf("month")
    .format("YYYY-MM-DD");
  return {
    month: targetMonth,
    start_date: startDate,
    end_date: endDate,
  };
}

module.exports = {
  success,
  fail,
  validatePhone,
  validateIdCard,
  isValidDate,
  isCertValid,
  isCertExpiringSoon,
  checkSpecialistQualified,
  paginate,
  getMonthDateRange,
};
