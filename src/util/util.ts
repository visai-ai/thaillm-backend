import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

export function removeTrailingSlash(path: string): string {
  return path.replace(/\/+$/, "");
}

export function getCurrentTime(tz: string = "Asia/Bangkok"): string {
  return dayjs().tz(tz).format("HH:mm:ss");
}

export function getCurrentDate(tz: string = "Asia/Bangkok"): string {
  return dayjs().tz(tz).format("YYYY-MM-DD");
}
