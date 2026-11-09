export function calculateSalaryDetails(baseSalary, joinDateStr, payDay) {
  if (!baseSalary || !joinDateStr) {
    return { dailyRate: 0, workingDays: 0, proRatedSalary: 0 };
  }

  const today = new Date();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  // Parse join date, handling timezone offset issues by using local Y-M-D
  const [jYear, jMonth, jDay] = joinDateStr.split('-').map(Number);
  const joinDate = new Date(jYear, jMonth - 1, jDay);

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
    // Strip time components to avoid partial day calculations (e.g. 1.8 days rounding to 2)
    const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());

    const diffTime = Math.abs(end - start);
    // Use Math.round to get exact days, add 1 because it's inclusive
    workingDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }

  const proRatedSalary = dailyRate * workingDays;

  return {
    dailyRate,
    workingDays,
    proRatedSalary
  };
}