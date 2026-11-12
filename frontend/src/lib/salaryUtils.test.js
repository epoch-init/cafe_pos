import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { calculateSalaryDetails } from './salaryUtils';

describe('calculateSalaryDetails', () => {
  beforeEach(() => {
    // Mock the system date to Nov 11, 2026, 12:00 PM for consistent testing
    const mockDate = new Date(2026, 10, 11, 12, 0, 0); // Month is 0-indexed (10 = November)
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles missing data gracefully', () => {
    const result = calculateSalaryDetails(null, null, 30);
    expect(result).toEqual({ dailyRate: 0, workingDays: 0, proRatedSalary: 0 });
  });

  it('calculates full month salary correctly for old employees', () => {
    // Employee joined in January 2026. Pay day is 30. Today is Nov 11.
    // They should be paid for exactly 11 days (Nov 1 to Nov 11).
    // November has 30 days. Base salary 3000 -> Daily rate 100.
    const result = calculateSalaryDetails(3000, '2026-01-15', 30);

    expect(result.dailyRate).toBe(100);
    expect(result.workingDays).toBe(11);
    expect(result.proRatedSalary).toBe(1100);
  });

  it('calculates pro-rated salary for a mid-month new hire', () => {
    // Employee joined Nov 5, 2026. Today is Nov 11.
    // Worked Nov 5, 6, 7, 8, 9, 10, 11 = 7 days.
    const result = calculateSalaryDetails(3000, '2026-11-05', 30);

    expect(result.dailyRate).toBe(100);
    expect(result.workingDays).toBe(7);
    expect(result.proRatedSalary).toBe(700);
  });
});