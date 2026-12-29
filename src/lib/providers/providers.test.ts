import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCATION } from "@/lib/domain/locations";
import { SqliteSnapshotStore } from "@/lib/storage/sqlite-store";
import { customDbSkeletonProvider } from "./custom-db-skeleton";
import { normalizeHungaroMetTableHtml } from "./hungaromet";
import { extractSingleFileFromZip } from "./hungaromet-common";
import {
  parseOdpStationNowCsv,
  parseOdpSynopLatestCsv,
} from "./hungaromet-odp";
import { normalizeMetNorwayResponse } from "./met-norway";
import { normalizeOpenMeteoHourlyRuns } from "./open-meteo";

function buildSingleFileDeflateZip(filename: string, text: string): Buffer {
  const nameBuf = Buffer.from(filename, "utf8");
  const rawBuf = Buffer.from(text, "utf8");
  const compressed = deflateRawSync(rawBuf);

  const lfh = Buffer.alloc(30 + nameBuf.length);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4); // version needed
  lfh.writeUInt16LE(0x08, 6); // data descriptor flag (tests CD-based size reading)
  lfh.writeUInt16LE(8, 8); // DEFLATE
  lfh.writeUInt32LE(0, 18); // intentionally zero in local header
  lfh.writeUInt32LE(0, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);
  lfh.writeUInt16LE(0, 28);
  nameBuf.copy(lfh, 30);

  const cdOffset = lfh.length + compressed.length;
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0x08, 8);
  cd.writeUInt16LE(8, 10); // DEFLATE
  cd.writeUInt32LE(compressed.length, 20);
  cd.writeUInt32LE(rawBuf.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(0, 42); // local header offset
  nameBuf.copy(cd, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([lfh, compressed, cd, eocd]);
}

describe("Open-Meteo normalization", () => {
  it("normalizes previous runs, converts visibility meters to km, and skips empty leads", () => {
    const batchA = {
      latitude: 47.5,
      longitude: 19.04,
      utc_offset_seconds: 3600,
      timezone: "Europe/Budapest",
      hourly: {
        time: ["2026-12-22T00:00", "2026-12-22T01:00"],
        temperature_2m: [4.2, 4.0],
        temperature_2m_previous_day1: [3.1, 3.0],
        temperature_2m_previous_day7: [null, null],
      },
    };
    const batchB = {
      latitude: 47.5,
      longitude: 19.04,
      utc_offset_seconds: 3600,
      timezone: "Europe/Budapest",
      hourly: {
        time: ["2026-12-22T00:00", "2026-12-22T01:00"],
        visibility: [12500, 8000],
        visibility_previous_day1: [10000, 9500],
        visibility_previous_day7: [null, null],
      },
    };

    const result = normalizeOpenMeteoHourlyRuns(
      "open_meteo_icon",
      batchA,
      batchB
    );
    expect(result.timezone).toBe("Europe/Budapest");
    // Only D-1 and D-0 have non-null values; empty D-7 is skipped
    expect(result.hourlyRuns.map((r) => r.leadDays)).toEqual([1, 0]);
    expect(result.hourlyRuns[1].points[0].values.visibility).toBe(12.5);
    expect(result.hourlyRuns[0].points[0].values.temperature_2m).toBe(3.1);
  });
});

describe("MET Norway normalization", () => {
  it("converts m/s wind speeds to km/h and aligns timestamps to local timezone", () => {
    const result = normalizeMetNorwayResponse(
      {
        properties: {
          meta: { updated_at: "2026-12-22T18:00:00Z" },
          timeseries: [
            {
              time: "2026-12-22T18:00:00Z",
              data: {
                instant: {
                  details: {
                    air_temperature: 5.2,
                    wind_speed: 10, // 36 km/h
                    air_pressure_at_sea_level: 1018.4,
                    relative_humidity: 76,
                  },
                },
                next_1_hours: {
                  details: {
                    precipitation_amount: 1.2,
                    probability_of_precipitation: 65,
                  },
                },
              },
            },
          ],
        },
      },
      "Europe/Budapest"
    );

    expect(result.issuedAt).toBe("2026-12-22T18:00:00Z");
    expect(result.hourlyPoints).toHaveLength(1);
    // 18:00 UTC in Europe/Budapest (CET, UTC+1 in December) = 19:00
    expect(result.hourlyPoints[0].time).toBe("2026-12-22T19:00");
    expect(result.hourlyPoints[0].values.wind_speed_10m).toBe(36);
    expect(result.hourlyPoints[0].values.precipitation).toBe(1.2);
    expect(result.dailyPoints).toHaveLength(1);
  });
});

describe("HungaroMet (met.hu) normalization", () => {
  const sampleHtml = `
    <!--lon=19.10 lat=47.50-->
    <table class='tbl-def1'>
      <tr><th class='ev'>2027</th><th>Óra</th></tr>
      <tr>
        <th class='naptar' rowspan=2><div>december</div><div>31</div><div>csütörtök</div></th>
        <td class='ora rbg'>07:00</td>
        <td class='T N rbg1'><P>-0</P></td>
        <td class='T rbg1'><P>6</P></td>
        <td class='idoikon rbg1' onmouseover="Tip('<div class=ktext>eső</div><div class=ktext>2&nbsp;mm</div>')"><img src='/images/idokepf24x/w102.png'></td>
        <td class='R rbg1'><P>2</P></td>
        <td class='idoikon rbg1' onmouseover="Tip('<div class=ktext>borult</div>')"><img src='/images/idokepf24x/w005.png'></td>
        <td class='C rbg1'><P>90</P></td>
        <td class='Wikon rbg1' onmouseover="Tip('déli<br>(186 fok)')"></td>
        <td class='Wd rbg1'>déli</td>
        <td class='Wf rbg1'><p>13</p></td>
        <td class='Wf rbg1'><p>36</p></td>
        <td class='P rbg1'><P>1009</P></td>
      </tr>
      <tr>
        <td class='ora rbg'>13:00</td>
        <td class='T X rbg0'><P>10</P></td>
        <td class='T rbg0'><P>10</P></td>
        <td class='idoikon rbg0'><img src='/images/spacer.png'></td>
        <td class='R rbg0'><P>0</P></td>
        <td class='idoikon rbg0'><img src='/images/idokepf24x/w003.png'></td>
        <td class='C rbg0'><P>50</P></td>
        <td class='Wikon rbg0' onmouseover="Tip('nyugati<br>(270 fok)')"></td>
        <td class='Wd rbg0'>nyugati</td>
        <td class='Wf rbg0'><p>8</p></td>
        <td class='Wf rbg0'><p>21</p></td>
        <td class='P rbg0'><P>1015</P></td>
      </tr>
      <tr>
        <th class='naptar' rowspan=1><div>január</div><div>01</div><div>péntek</div></th>
        <td class='ora rbg'>01:00</td>
        <td class='T N rbg0'><P>&nbsp;</P></td>
        <td class='T rbg0'><P>-1</P></td>
        <td class='idoikon rbg0' onmouseover="Tip('<div class=ktext>havazás</div><div class=ktext>3&nbsp;cm</div>')"><img src='/images/idokepf24x/w108e.png'></td>
        <td class='R rbg0'><P>3</P></td>
        <td class='idoikon rbg0'><img src='/images/idokepf24x/w005e.png'></td>
        <td class='C rbg0'><P>100</P></td>
        <td class='Wikon rbg0' onmouseover="Tip('északnyugati<br>(338 fok)')"></td>
        <td class='Wd rbg0'>északnyugati</td>
        <td class='Wf rbg0'><p>16</p></td>
        <td class='Wf rbg0'><p>33</p></td>
        <td class='P rbg0'><P>1006</P></td>
      </tr>
    </table>
    <span onmouseover="Tip('2026-12-29 10 10:46 UTC ')">HungaroMet: 2026. december 29. 11:46 (10:46 &nbsp;UTC) &nbsp;[cfsx]</span>
  `;

  it("handles Dec->Jan year rollover, rain vs snow cm, wind/pressure, and daily Min/Max", () => {
    const parsed = normalizeHungaroMetTableHtml(sampleHtml, 47.4979, 19.0402);
    expect(parsed.issuedAt).toBe("2026-12-29T10:46:00.000Z");
    expect(parsed.hourlyPoints).toHaveLength(3);

    expect(parsed.hourlyPoints[0].time).toBe("2026-12-31T07:00");
    expect(parsed.hourlyPoints[0].values.temperature_2m).toBe(6);
    expect(parsed.hourlyPoints[0].values.rain).toBe(2);
    expect(parsed.hourlyPoints[0].values.snowfall).toBe(0);
    expect(parsed.hourlyPoints[0].values.wind_speed_10m).toBe(13);
    expect(parsed.hourlyPoints[0].values.wind_gusts_10m).toBe(36);
    expect(parsed.hourlyPoints[0].values.wind_direction_10m).toBe(186);
    expect(parsed.hourlyPoints[0].values.surface_pressure).toBe(1009);
    expect(parsed.hourlyPoints[0].weatherCode).toBe(61);

    // Year rolled over from 2026 to 2027, and snowfall detected from cm/havazás
    expect(parsed.hourlyPoints[2].time).toBe("2027-01-01T01:00");
    expect(parsed.hourlyPoints[2].values.snowfall).toBe(3);
    expect(parsed.hourlyPoints[2].values.rain).toBe(0);
    expect(parsed.hourlyPoints[2].weatherCode).toBe(71);

    // Daily Min/Max preserves table's explicit N/X values (-0 normalized to 0)
    const dec31 = parsed.dailyPoints.find((d) => d.time === "2026-12-31");
    expect(dec31?.values.temperature_2m_min).toBe(0);
    expect(dec31?.values.temperature_2m_max).toBe(10);
  });

  it("rejects coordinates outside Hungary coverage (>45 km from snapped grid point)", () => {
    expect(() =>
      normalizeHungaroMetTableHtml(sampleHtml, 51.5072, -0.1276)
    ).toThrow(/outside HungaroMet Hungary coverage/i);
  });
});

describe("HungaroMet ODP ZIP and CSV parsing", () => {
  it("extracts deflated single-file ZIP archives using Central Directory sizes", () => {
    const payload = "Time;StationNumber;t\n202612291100;44527;8.6\n";
    const zip = buildSingleFileDeflateZip("HABP_1H_SYNOP_LATEST.csv", payload);
    const out = extractSingleFileFromZip(zip);
    expect(out.filename).toBe("HABP_1H_SYNOP_LATEST.csv");
    expect(out.content).toBe(payload);
  });

  it("parses LATEST station rows keeping the newest entry and treating -999 as null", () => {
    const csv = [
      "Time;StationNumber;StationName;Latitude;Longitude;Elevation;t;u;p0;fs;fx;v;sr;EOR",
      "202612291000;44527;Budapest Pestszentlőrinc;47.4292;19.1822;138.1;7.5;70;1020.1;2.0;4.0;-999;-999;EOR",
      "202612291100;44527;Budapest Pestszentlőrinc;47.4292;19.1822;138.1;8.6;67;1020.6;2.8;5.3;20000;46.4;EOR",
    ].join("\n");

    const stations = parseOdpSynopLatestCsv(csv);
    expect(stations).toHaveLength(1);
    expect(stations[0].timeRaw).toBe("202612291100");
    expect(stations[0].rowMap.t).toBe(8.6);
    expect(stations[0].rowMap.v).toBe(20000);
  });

  it("converts ODP units (m/s->km/h, m->km, J/cm²->W/m²) and UTC->Europe/Budapest time", () => {
    const csv = [
      "##Meta",
      "#StationNumber;StationName;EOR",
      "##Meta END",
      "StationNumber;Time;r;t;tn;tx;v;p;u;sr;fs;fsd;fx;we;p0;EOR",
      "44527;202612291100;0.4;8.6;8.0;9.2;20000;1003.5;67;36.0;5.0;271;10.0;4;1020.6;EOR",
      "44527;202612291200;0.0;-999;-999;-999;-999;1003.0;65;-999;2.5;280;-999;-999;1020.1;EOR",
    ].join("\n");

    const parsed = parseOdpStationNowCsv(csv, "Europe/Budapest");
    expect(parsed.issuedAt).toBe("2026-12-29T12:00:00.000Z");
    expect(parsed.hourlyPoints).toHaveLength(2);

    // 11:00 UTC in December = 12:00 CET
    const p0 = parsed.hourlyPoints[0];
    expect(p0.time).toBe("2026-12-29T12:00");
    expect(p0.values.wind_speed_10m).toBe(18);
    expect(p0.values.wind_gusts_10m).toBe(36);
    expect(p0.values.visibility).toBe(20);
    expect(p0.values.shortwave_radiation).toBe(100);
    expect(p0.weatherCode).toBe(3);

    // -999 mapped to null
    expect(parsed.hourlyPoints[1].values.temperature_2m).toBeNull();
    expect(parsed.hourlyPoints[1].values.visibility).toBeNull();
    expect(parsed.dailyPoints[0].values.temperature_2m_min).toBe(8);
    expect(parsed.dailyPoints[0].values.temperature_2m_max).toBe(9.2);
  });
});

describe("CustomDatabaseConnector skeleton", () => {
  it("provides deterministic synthetic evolution runs when no external DB is configured", async () => {
    const store = new SqliteSnapshotStore(":memory:");
    const bundle = await customDbSkeletonProvider.fetchTimeline({
      location: DEFAULT_LOCATION,
      granularity: "daily",
      pastDays: 4,
      forecastDays: 10,
      hourlyDayOffset: 0,
      nowLocalIso: "2026-12-22T23:00",
      snapshotStore: store,
    });

    expect(bundle.status).toBe("ok");
    expect(bundle.isSkeleton).toBe(true);
    expect(bundle.runs.length).toBeGreaterThanOrEqual(4);
    expect(bundle.runs[0].points.length).toBe(14);
    store.close();
  });
});
