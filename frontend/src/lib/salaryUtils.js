export function calculateSalaryDetails(baseSalary, joinDateStr, payDay) {
  if (!baseSalary || !joinDateStr) {
    return { dailyRate: 0, workingDays: 0, proRatedSalary: 0 };
  }

  const today = new Date();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  const joinDate = new Date(joinDateStr);

  // Determine target pay date
  let targetPayDate = new Date(currentYear, currentMonth, payDay);
  if (targetPayDate.getMonth() !== currentMonth) {
    // Fallback to last day of month if payDay exceeds month length
    targetPayDate = new Date(currentYear, currentMonth + 1, 0);
  }

  const monthStart = new Date(currentYear, currentMonth, 1);
  let startDate = new Date(joinDate);

  // If joined before this month, start calculating from the 1st
  if (joinDate < monthStart) {
    startDate = monthStart;
  }

  // Calculate up to today OR the pay date, whichever is earlier
  let endDate = today > targetPayDate ? targetPayDate : today;

  // Days in current month for daily rate calculation
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const dailyRate = parseFloat(baseSalary) / daysInMonth;

  let workingDays = 0;
  if (endDate >= startDate) {
    // Calculate difference in days (inclusive)
    const diffTime = Math.abs(endDate - startDate);
    workingDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }

  const proRatedSalary = dailyRate * workingDays;

  return {
    dailyRate,
    workingDays,
    proRatedSalary
  };
}