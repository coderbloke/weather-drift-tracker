import { inflateRawSync } from "node:zlib";

export const HUNGAROMET_USER_AGENT =
  process.env.MET_NORWAY_USER_AGENT ??
  "WeatherDriftTracker/0.1 (https://github.com/coderbloke/weather-drift-tracker)";

export const HUNGARY_TIMEZONE = "Europe/Budapest";

export function round2(n: number): number {
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return r * c;
}

export function toLocalHourIso(
  utcIso: string,
  timezone = HUNGARY_TIMEZONE
): string {
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return utcIso.slice(0, 13) + ":00";

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(dt);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "00";
    const hour = get("hour") === "24" ? "00" : get("hour");
    return `${get("year")}-${get("month")}-${get("day")}T${hour}:00`;
  } catch {
    return dt.toISOString().slice(0, 13) + ":00";
  }
}

const HUNGAROMET_TO_WMO: Record<number, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 3,
  6: 2,
  7: 45,
  9: 1,
  10: 2,
  11: 3,
  12: 3,
  101: 51,
  102: 61,
  103: 80,
  104: 95,
  105: 56,
  106: 66,
  107: 71,
  108: 71,
  109: 85,
  110: 68,
  112: 95,
  202: 65,
  203: 82,
  208: 75,
  209: 86,
  304: 95,
  310: 68,
  500: 75,
  600: 96,
  601: 95,
};

/**
 * Maps official HungaroMet weather phenomenon (`we`) or forecast icon codes (`1..601`)
 * to standard WMO weather interpretation codes.
 */
export function mapHungaroMetCodeToWmo(code: number | null): number | null {
  if (code === null || !Number.isFinite(code)) return null;
  return HUNGAROMET_TO_WMO[Math.trunc(code)] ?? null;
}

/**
 * Zero-dependency extractor for single-file ZIP archives (STORE or DEFLATE)
 * using Central Directory sizes so data-descriptor entries work reliably.
 */
export function extractSingleFileFromZip(buf: Buffer): {
  filename: string;
  content: string;
} {
  if (buf.length < 22) {
    throw new Error("ZIP buffer is too small.");
  }

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  const minOffset = Math.max(0, buf.length - 22 - 65535);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("ZIP End of Central Directory signature not found.");
  }

  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== 0x02014b50) {
    throw new Error("ZIP Central Directory header signature not found.");
  }

  const compressionMethod = buf.readUInt16LE(cdOffset + 10);
  const compressedSize = buf.readUInt32LE(cdOffset + 20);
  const cdFileNameLen = buf.readUInt16LE(cdOffset + 28);
  const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);

  if (cdOffset + 46 + cdFileNameLen > buf.length) {
    throw new Error("ZIP Central Directory entry is truncated.");
  }
  const filename = buf
    .subarray(cdOffset + 46, cdOffset + 46 + cdFileNameLen)
    .toString("utf8");

  if (
    localHeaderOffset + 30 > buf.length ||
    buf.readUInt32LE(localHeaderOffset) !== 0x04034b50
  ) {
    throw new Error("ZIP Local File Header signature not found.");
  }

  const localFileNameLen = buf.readUInt16LE(localHeaderOffset + 26);
  const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
  const dataStart = localHeaderOffset + 30 + localFileNameLen + localExtraLen;
  const dataEnd = dataStart + compressedSize;
  if (dataEnd > buf.length) {
    throw new Error("ZIP compressed payload is truncated.");
  }

  const compressed = buf.subarray(dataStart, dataEnd);
  let content: string;
  if (compressionMethod === 0) {
    content = compressed.toString("utf8");
  } else if (compressionMethod === 8) {
    content = inflateRawSync(compressed).toString("utf8");
  } else {
    throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
  }

  return { filename, content };
}
