import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppRelease } from '../types';
import {
  buildDownloadChartSeries,
  mergeDailyStats,
  recordDownloadInBuckets,
  sanitizeDailyDownloadRecords,
  shiftUtcDateKey,
  summarizeDownloadStats,
} from './downloadStatsHelpers.ts';

function makeApp(id: string, downloads: number): AppRelease {
  return {
    id,
    name: id,
    slug: id,
    packageId: `com.zenthionix.${id}`,
    version: 'v1.0.0',
    fileSizeBytes: 1024,
    fileSizeLabel: '1 KB',
    category: 'Utilities & Security',
    releaseDate: '2026-12-01',
    minAndroid: 'Android 9.0+',
    description: 'Test app release',
    releaseNotes: 'Initial build',
    iconUrl: '',
    accentColor: 'cyan',
    apkFileName: `${id}.apk`,
    downloadFileName: `${id}.apk`,
    sha256: 'a'.repeat(64),
    downloads,
    featured: false,
    published: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

test('shiftUtcDateKey handles month boundaries deterministically', () => {
  assert.equal(shiftUtcDateKey('2026-12-01', -2), '2026-11-29');
  assert.equal(shiftUtcDateKey('2026-12-09', 0), '2026-12-09');
});

test('recordDownloadInBuckets creates and increments daily app totals', () => {
  let records = recordDownloadInBuckets([], 'app-1', '2026-12-08');
  records = recordDownloadInBuckets(records, 'app-1', '2026-12-08');
  records = recordDownloadInBuckets(records, 'app-2', '2026-12-08');
  records = recordDownloadInBuckets(records, 'app-1', '2026-12-09');

  assert.equal(records.length, 2);
  assert.equal(records[0].date, '2026-12-08');
  assert.equal(records[0].total, 3);
  assert.deepEqual(records[0].byApp, { 'app-1': 2, 'app-2': 1 });
  assert.equal(records[1].date, '2026-12-09');
  assert.equal(records[1].total, 1);
});

test('mergeDailyStats preserves maximum per-app counts across disk and cloud', () => {
  const srv = sanitizeDailyDownloadRecords([
    { date: '2026-12-07', total: 5, byApp: { a: 5 } },
    { date: '2026-12-08', total: 2, byApp: { a: 2 } },
  ]);
  const cloud = sanitizeDailyDownloadRecords([
    { date: '2026-12-07', total: 3, byApp: { a: 3, b: 1 } },
    { date: '2026-12-06', total: 4, byApp: { b: 4 } },
  ]);

  const merged = mergeDailyStats(srv, cloud);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].date, '2026-12-06');
  assert.equal(merged[0].total, 4);
  assert.equal(merged[1].date, '2026-12-07');
  assert.equal(merged[1].byApp.a, 5);
  assert.equal(merged[1].byApp.b, 1);
  assert.equal(merged[1].total, 6);
});

test('buildDownloadChartSeries fills contiguous date window for daily & cumulative modes', () => {
  const records = sanitizeDailyDownloadRecords([
    { date: '2026-12-05', total: 4, byApp: { a: 3, b: 1 } },
    { date: '2026-12-09', total: 6, byApp: { a: 2, b: 4 } },
  ]);

  const dailyAll = buildDownloadChartSeries({
    records,
    rangeDays: 7,
    appId: 'all',
    mode: 'daily',
    endDateKey: '2026-12-09',
  });
  assert.equal(dailyAll.length, 7);
  assert.equal(dailyAll[0].date, '2026-12-03');
  assert.equal(dailyAll[0].downloads, 0);
  assert.equal(dailyAll[2].date, '2026-12-05');
  assert.equal(dailyAll[2].downloads, 4);
  assert.equal(dailyAll[6].downloads, 6);

  const cumAppA = buildDownloadChartSeries({
    records,
    rangeDays: 7,
    appId: 'a',
    mode: 'cumulative',
    endDateKey: '2026-12-09',
  });
  assert.equal(cumAppA[2].downloads, 3);
  assert.equal(cumAppA[5].downloads, 3);
  assert.equal(cumAppA[6].downloads, 5);
  assert.equal(cumAppA[6].dailyDownloads, 2);

  const summary = summarizeDownloadStats({
    series: cumAppA,
    apps: [makeApp('a', 120), makeApp('b', 80)],
    selectedAppId: 'a',
  });
  assert.equal(summary.periodTotal, 5);
  assert.equal(summary.peakDayCount, 3);
  assert.equal(summary.peakDayLabel, 'Dec 5');
  assert.equal(summary.allTimeCatalog, 120);
});
