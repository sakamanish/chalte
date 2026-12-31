export interface TravelDateOption {
  iso: string;
  weekday: string;
  dayLabel: string;
  longLabel: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return null;
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function buildTravelDateOptions(count: number, today = new Date()): TravelDateOption[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index);
    return {
      iso: toIsoDate(date),
      weekday: index === 0 ? "Today" : index === 1 ? "Tomorrow" : WEEKDAYS[date.getDay()],
      dayLabel: `${date.getDate()} ${MONTHS[date.getMonth()]}`,
      longLabel: `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} ${MONTHS_LONG[date.getMonth()]}`,
    };
  });
}

export function describeTravelDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) {
    return iso;
  }
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function dateOptionFor(iso: string): TravelDateOption | null {
  const date = parseIsoDate(iso);
  if (!date) {
    return null;
  }
  return {
    iso,
    weekday: WEEKDAYS[date.getDay()],
    dayLabel: `${date.getDate()} ${MONTHS[date.getMonth()]}`,
    longLabel: `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} ${MONTHS_LONG[date.getMonth()]}`,
  };
}
